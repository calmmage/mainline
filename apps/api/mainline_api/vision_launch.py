"""Launch a builder-agent chat for a vision, then discover its chat id on disk.

"Start work in ai chat" opens an interactive terminal running
``/builder-agent <vision-path>`` whose FIRST message carries a metadata header:

    ---
    mainline_vision_id: <id>
    mainline_vision_path: <abs vault path>
    ---
    /builder-agent <abs vault path>

We do NOT inline the vision content — builder-agent reads the file from disk and
owns project/data-model coordination. The ``mainline_vision_id`` line is the
discovery key: after launch we scan claude's transcripts
(``~/.claude/projects/**/*.jsonl``) for that marker in a session's first user
message and record the session id, exactly like the ``claude`` alias discovers
sessions on disk. The mapping is persisted via ``vision_sessions`` so the UI can
offer a "Continue" (``claude --resume <id>``) action.
"""

from __future__ import annotations

import json
import os
import shlex
import shutil
import stat
import subprocess
import sys
import tempfile
from datetime import UTC, datetime, timedelta
from pathlib import Path
from urllib.parse import quote

from mainline_api import vision_sessions
from mainline_api.settings import get_settings
from mainline_api.vision_sessions import Runner, VisionSession
from mainline_api.visions import Vision

# Only transcripts touched within this window of a launch are considered a match.
_MATCH_WINDOW = timedelta(hours=12)


def _marker(vision_id: str) -> str:
    return f"mainline_vision_id: {vision_id}"


def build_first_message(vision: Vision) -> str:
    return (
        "---\n"
        f"{_marker(vision.id)}\n"
        f"mainline_vision_path: {vision.path}\n"
        "---\n"
        f"/builder-agent {vision.path}\n"
    )


def _interactive_cmd(runner: Runner) -> str:
    settings = get_settings()
    return settings.codex_interactive_cmd if runner == "codex" else settings.claude_interactive_cmd


def _resume_command(runner: Runner, session_id: str) -> str:
    """How each runner resumes a recorded chat by id.

    claude: ``claude --resume <id>``; codex: ``codex resume <id>`` (positional).
    """
    base = _interactive_cmd(runner)
    flag = "resume" if runner == "codex" else "--resume"
    return f"{base} {flag} {shlex.quote(session_id)}"


def _write_launch_script(cwd: str, command: str) -> Path:
    """Write an executable script that runs `command` in `cwd`."""
    script = f"#!/bin/bash\ncd {shlex.quote(cwd)} || exit 1\nexec {command}\n"
    fd, name = tempfile.mkstemp(prefix="mainline-vision-", suffix=".sh")
    with os.fdopen(fd, "w") as handle:
        handle.write(script)
    path = Path(name)
    path.chmod(path.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
    return path


# Linux terminal emulators to try, in order, each invoked as `<term> <flag> bash <script>`.
_LINUX_TERMINALS: tuple[tuple[str, str], ...] = (
    ("x-terminal-emulator", "-e"),  # Debian/Ubuntu alternatives symlink
    ("gnome-terminal", "--"),
    ("konsole", "-e"),
    ("xfce4-terminal", "-x"),
    ("alacritty", "-e"),
    ("kitty", ""),
    ("xterm", "-e"),
)


def _open_terminal(script: Path) -> None:
    """Open an interactive terminal window running `script`."""
    if sys.platform == "darwin":
        subprocess.run(
            [
                "osascript",
                "-e",
                'tell application "Terminal" to activate',
                "-e",
                f'tell application "Terminal" to do script "bash {shlex.quote(str(script))}"',
            ],
            check=True,
        )
        return
    if sys.platform.startswith("linux"):
        for term, flag in _LINUX_TERMINALS:
            if shutil.which(term) is None:
                continue
            args = [term, *([flag] if flag else []), "bash", str(script)]
            subprocess.Popen(args)  # noqa: S603
            return
        # No terminal emulator found — fall through to the detached launch below.
    # Last-resort fallback (no interactive window): run the script detached.
    subprocess.Popen(["bash", str(script)])  # noqa: S603


def _resolve_cwd(vision: Vision, cwd: str | None) -> str:
    """Where to launch the chat: explicit override → vision's `repo` → $HOME.

    The vision's optional frontmatter `repo:` points at the repo it concerns, so the
    builder-agent chat opens there (like `claude` started from that dir) instead of $HOME.
    """
    for candidate in (cwd, vision.repo):
        if candidate:
            resolved = Path(candidate).expanduser()
            if resolved.is_dir():
                return str(resolved)
    return str(Path.home())


def start_work(vision: Vision, *, runner: Runner = "claude", cwd: str | None = None) -> VisionSession:
    """Open a builder-agent chat for the vision and record a pending session."""
    cwd = _resolve_cwd(vision, cwd)
    prompt = build_first_message(vision)
    command = f"{_interactive_cmd(runner)} {shlex.quote(prompt)}"
    script = _write_launch_script(cwd, command)
    _open_terminal(script)
    return vision_sessions.record_launch(
        vision_id=vision.id,
        vision_path=vision.path,
        vision_title=vision.title,
        runner=runner,
        cwd=cwd,
    )


def obsidian_uri(vision: Vision) -> str:
    """A deep link Obsidian opens natively.

    Prefer the documented `vault`+`file` form (resolved by walking up to the enclosing
    `.obsidian` vault), falling back to the absolute `path` form.
    """
    path = Path(vision.path)
    for parent in path.parents:
        if (parent / ".obsidian").is_dir():
            vault = quote(parent.name)
            file = quote(str(path.relative_to(parent)))
            return f"obsidian://open?vault={vault}&file={file}"
    return f"obsidian://open?path={quote(vision.path)}"


def open_in_obsidian(vision: Vision) -> None:
    """Hand the vision's obsidian:// URI to the OS protocol handler."""
    uri = obsidian_uri(vision)
    if sys.platform == "darwin":
        subprocess.run(["open", uri], check=True)
    elif sys.platform.startswith("linux"):
        subprocess.run(["xdg-open", uri], check=True)  # noqa: S607
    else:  # windows
        subprocess.run(["cmd", "/c", "start", "", uri], check=True)  # noqa: S607


def continue_work(session: VisionSession) -> None:
    """Re-open a terminal resuming the recorded chat."""
    if not session.session_id:
        raise ValueError("session has no chat id to resume")
    command = _resume_command(session.runner, session.session_id)
    script = _write_launch_script(session.cwd, command)
    _open_terminal(script)


# --- on-disk discovery -------------------------------------------------------


# Codex prepends AGENTS.md + an environment_context block before the real first user
# prompt, so the marker is not in the very first message — scan the opening N records.
_CODEX_SCAN_LINES = 200


def _recent_candidates(root: Path, pattern: str, *, since: datetime) -> list[Path]:
    """Transcript files under `root` touched within the match window of a launch."""
    if not root.is_dir():
        return []
    cutoff = (since - timedelta(seconds=30)).timestamp()
    candidates: list[tuple[float, Path]] = []
    for path in root.rglob(pattern):
        try:
            mtime = path.stat().st_mtime
        except OSError:
            continue
        if mtime < cutoff or datetime.fromtimestamp(mtime, tz=UTC) - since > _MATCH_WINDOW:
            continue
        candidates.append((mtime, path))
    return [path for _, path in sorted(candidates, reverse=True)]


def _claude_first_user_text(jsonl_path: Path) -> str | None:
    """The first real user message text in a claude transcript, or None."""
    try:
        with jsonl_path.open(errors="replace") as handle:
            for line in handle:
                line = line.strip()
                if not line:
                    continue
                try:
                    record = json.loads(line)
                except json.JSONDecodeError:
                    continue
                if record.get("type") != "user":
                    continue
                content = record.get("message", {}).get("content")
                if isinstance(content, str):
                    return content
                if isinstance(content, list):
                    parts = [
                        block.get("text", "")
                        for block in content
                        if isinstance(block, dict) and block.get("type") == "text"
                    ]
                    return "\n".join(parts)
                return None
    except OSError:
        return None
    return None


def _find_claude_session_id(marker: str, *, since: datetime) -> str | None:
    """Newest claude transcript whose first user message contains `marker`.

    The session id is the transcript filename stem (a uuid).
    """
    projects_dir = get_settings().claude_projects_dir.expanduser()
    for path in _recent_candidates(projects_dir, "*.jsonl", since=since):
        text = _claude_first_user_text(path)
        if text and marker in text:
            return path.stem
    return None


def _codex_session_id_if_marked(jsonl_path: Path, marker: str) -> str | None:
    """A codex rollout's session id if one of its opening user messages has `marker`.

    Codex stores `{timestamp, type, payload}` records; `session_meta.payload.id` is the
    resumable session uuid, and user prompts are `message` payloads with `role == user`
    and a list of `{type, text}` content blocks.
    """
    session_id: str | None = None
    try:
        with jsonl_path.open(errors="replace") as handle:
            for index, line in enumerate(handle):
                if index >= _CODEX_SCAN_LINES:
                    break
                line = line.strip()
                if not line:
                    continue
                try:
                    record = json.loads(line)
                except json.JSONDecodeError:
                    continue
                payload = record.get("payload", {})
                if record.get("type") == "session_meta":
                    session_id = payload.get("id") or session_id
                    continue
                if payload.get("type") == "message" and payload.get("role") == "user":
                    content = payload.get("content")
                    if isinstance(content, list):
                        text = "\n".join(
                            block.get("text", "")
                            for block in content
                            if isinstance(block, dict)
                        )
                        if marker in text:
                            return session_id
    except OSError:
        return None
    return None


def _find_codex_session_id(marker: str, *, since: datetime) -> str | None:
    """Newest codex rollout whose opening prompt contains `marker`."""
    sessions_dir = get_settings().codex_sessions_dir.expanduser()
    for path in _recent_candidates(sessions_dir, "rollout-*.jsonl", since=since):
        session_id = _codex_session_id_if_marked(path, marker)
        if session_id:
            return session_id
    return None


def _find_session_id(runner: Runner, marker: str, *, since: datetime) -> str | None:
    """Discover the on-disk chat id for a launched session, per runner."""
    if runner == "codex":
        return _find_codex_session_id(marker, since=since)
    return _find_claude_session_id(marker, since=since)


def reconcile_sessions() -> int:
    """Link any pending vision sessions to a chat id found on disk. Returns count."""
    linked = 0
    for session in vision_sessions.list_sessions():
        if session.status != "pending":
            continue
        session_id = _find_session_id(
            session.runner, _marker(session.vision_id), since=session.started_at
        )
        if not session_id:
            continue
        vision_sessions.update_session(
            session.id,
            status="linked",
            session_id=session_id,
            resume_command=_resume_command(session.runner, session_id),
            linked_at=datetime.now(UTC),
        )
        linked += 1
    return linked

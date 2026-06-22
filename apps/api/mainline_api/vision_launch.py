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
import stat
import subprocess
import sys
import tempfile
from datetime import UTC, datetime, timedelta
from pathlib import Path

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


def _write_launch_script(cwd: str, command: str) -> Path:
    """Write an executable script that runs `command` in `cwd`."""
    script = f"#!/bin/bash\ncd {shlex.quote(cwd)} || exit 1\nexec {command}\n"
    fd, name = tempfile.mkstemp(prefix="mainline-vision-", suffix=".sh")
    with os.fdopen(fd, "w") as handle:
        handle.write(script)
    path = Path(name)
    path.chmod(path.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
    return path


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
    # Non-macOS fallback: best-effort detached launch (no interactive window).
    subprocess.Popen(["bash", str(script)])  # noqa: S603


def start_work(vision: Vision, *, runner: Runner = "claude") -> VisionSession:
    """Open a builder-agent chat for the vision and record a pending session."""
    cwd = str(Path.home())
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


def continue_work(session: VisionSession) -> None:
    """Re-open a terminal resuming the recorded chat."""
    if not session.session_id:
        raise ValueError("session has no chat id to resume")
    command = f"{_interactive_cmd(session.runner)} --resume {shlex.quote(session.session_id)}"
    script = _write_launch_script(session.cwd, command)
    _open_terminal(script)


# --- on-disk discovery -------------------------------------------------------


def _first_user_text(jsonl_path: Path) -> str | None:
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


def _find_session_id(marker: str, *, since: datetime) -> str | None:
    """Newest transcript whose first user message contains `marker`."""
    projects_dir = get_settings().claude_projects_dir.expanduser()
    if not projects_dir.is_dir():
        return None
    cutoff = (since - timedelta(seconds=30)).timestamp()
    candidates = []
    for path in projects_dir.rglob("*.jsonl"):
        try:
            mtime = path.stat().st_mtime
        except OSError:
            continue
        if mtime < cutoff or datetime.fromtimestamp(mtime, tz=UTC) - since > _MATCH_WINDOW:
            continue
        candidates.append((mtime, path))
    for _, path in sorted(candidates, reverse=True):
        text = _first_user_text(path)
        if text and marker in text:
            return path.stem
    return None


def reconcile_sessions() -> int:
    """Link any pending vision sessions to a chat id found on disk. Returns count."""
    linked = 0
    for session in vision_sessions.list_sessions():
        if session.status != "pending":
            continue
        session_id = _find_session_id(_marker(session.vision_id), since=session.started_at)
        if not session_id:
            continue
        vision_sessions.update_session(
            session.id,
            status="linked",
            session_id=session_id,
            resume_command=f"{get_settings().claude_interactive_cmd} --resume {session_id}",
            linked_at=datetime.now(UTC),
        )
        linked += 1
    return linked

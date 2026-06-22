"""Read-only scan of the obsidian vault for vision notes.

The Visions tab surfaces hand-written obsidian notes whose frontmatter declares
``type: vision``. The vault is human-owned; this module only ever READS it.

A vision's ``id`` is derived deterministically from its vault-relative path
(the vault is read-only, so we cannot stamp an id into the file). The same id is
embedded into the launched chat's first message so the session can be discovered
on disk later — see ``vision_launch``.
"""

from __future__ import annotations

import hashlib
from datetime import UTC, datetime
from pathlib import Path

from pydantic import BaseModel

from mainline_api.settings import get_settings
from mainline_api.vision_sessions import VisionSession, latest_for

EXCERPT_LEN = 240


class Vision(BaseModel):
    id: str
    path: str
    rel_path: str
    title: str
    type: str | None = None
    season: str | None = None
    project: str | None = None
    # Optional frontmatter `repo:` — the repo/dir this vision concerns. When set (and it
    # exists on disk) the builder-agent chat is launched there instead of $HOME.
    repo: str | None = None
    excerpt: str = ""
    body: str | None = None  # populated only in the single-vision view
    mtime: datetime
    session: VisionSession | None = None  # latest launched chat, if any


def _vault() -> Path:
    return get_settings().obsidian_vault_path.expanduser()


def _parse_frontmatter(text: str) -> tuple[dict[str, str], str]:
    """Return (frontmatter dict, body). Minimal `key: value` parse, no deps."""
    lines = text.splitlines()
    if not lines or lines[0].strip() != "---":
        return {}, text
    meta: dict[str, str] = {}
    for index in range(1, len(lines)):
        if lines[index].strip() == "---":
            return meta, "\n".join(lines[index + 1 :])
        if ":" in lines[index]:
            key, _, value = lines[index].partition(":")
            meta[key.strip()] = value.strip()
    return {}, text  # no closing fence — treat as bodyless


def _vision_id(rel_path: str) -> str:
    return hashlib.sha1(rel_path.encode("utf-8")).hexdigest()[:12]


def _build(path: Path, *, include_body: bool) -> Vision | None:
    try:
        text = path.read_text(errors="replace")
    except OSError:
        return None
    meta, body = _parse_frontmatter(text)
    if meta.get("type") != "vision":
        return None
    rel = str(path.relative_to(_vault()))
    vid = _vision_id(rel)
    body_stripped = body.strip()
    return Vision(
        id=vid,
        path=str(path),
        rel_path=rel,
        title=path.stem,
        type=meta.get("type"),
        season=meta.get("season"),
        project=meta.get("project"),
        repo=meta.get("repo"),
        excerpt=body_stripped[:EXCERPT_LEN],
        body=body_stripped if include_body else None,
        mtime=datetime.fromtimestamp(path.stat().st_mtime, tz=UTC),
        session=latest_for(vid),
    )


def scan_visions(*, include_body: bool = False) -> list[Vision]:
    """All `type: vision` notes in the vault, newest first."""
    vault = _vault()
    if not vault.is_dir():
        return []
    visions: list[Vision] = []
    for path in vault.rglob("*.md"):
        if not path.is_file():
            continue
        vision = _build(path, include_body=include_body)
        if vision is not None:
            visions.append(vision)
    visions.sort(key=lambda v: v.mtime, reverse=True)
    return visions


def get_vision(vision_id: str, *, include_body: bool = True) -> Vision:
    for vision in scan_visions(include_body=include_body):
        if vision.id == vision_id:
            return vision
    raise KeyError(vision_id)


def _frontmatter_block(text: str) -> str:
    """The raw leading `---\\n…\\n---\\n` header, or '' if the note has none.

    Returned verbatim so a body edit never rewrites the human's frontmatter.
    """
    lines = text.splitlines(keepends=True)
    if not lines or lines[0].strip() != "---":
        return ""
    for index in range(1, len(lines)):
        if lines[index].strip() == "---":
            header = "".join(lines[: index + 1])
            return header if header.endswith("\n") else header + "\n"
    return ""


def save_vision_body(vision_id: str, body: str) -> Vision:
    """Overwrite a vision note's body, preserving its frontmatter verbatim.

    This is the human editing their own note through the app (the editor's
    auto-save) — NOT an agent writing the vault. Only the body below the
    frontmatter fence is replaced.
    """
    vision = get_vision(vision_id, include_body=True)
    path = Path(vision.path)
    header = _frontmatter_block(path.read_text(errors="replace"))
    path.write_text(f"{header}{body.rstrip()}\n")
    return get_vision(vision_id, include_body=True)

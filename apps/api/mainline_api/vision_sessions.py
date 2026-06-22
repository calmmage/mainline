"""Local JSON store mapping a vision note to its launched AI chat.

This is the "save chat id to easily continue" data model. When the Visions tab
launches a builder-agent chat for a vision, we record a ``pending`` row here;
once the resulting claude ``session_id`` is discovered on disk (see
``vision_launch.reconcile_sessions``) the row flips to ``linked`` and carries a
``resume_command`` the UI uses for its "Continue" button.

File-backed (not a DB table) to mirror ``desired_features.py``: single-user,
load -> mutate -> save, and works even when Postgres is not running.
"""

from __future__ import annotations

import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Literal
from uuid import uuid4

from pydantic import BaseModel, Field

from mainline_api.settings import get_settings

Runner = Literal["claude", "codex"]
SessionStatus = Literal["pending", "linked", "failed"]


def _now() -> datetime:
    return datetime.now(UTC)


def _new_id() -> str:
    return str(uuid4())


class VisionSession(BaseModel):
    """One launched (or resumable) AI chat tied to a vision note."""

    id: str = Field(default_factory=_new_id)
    vision_id: str
    vision_path: str
    vision_title: str
    runner: Runner = "claude"
    cwd: str
    status: SessionStatus = "pending"
    # The resumable agent chat id, discovered on disk after launch (None until then).
    session_id: str | None = None
    resume_command: str | None = None
    started_at: datetime = Field(default_factory=_now)
    linked_at: datetime | None = None


def _path() -> Path:
    return get_settings().vision_sessions_path


def _load_raw() -> list[VisionSession]:
    path = _path()
    if not path.exists():
        return []
    data = json.loads(path.read_text() or "{}")
    return [VisionSession.model_validate(item) for item in data.get("sessions", [])]


def _save_raw(sessions: list[VisionSession]) -> None:
    path = _path()
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = {"sessions": [json.loads(s.model_dump_json()) for s in sessions]}
    path.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n")


def list_sessions() -> list[VisionSession]:
    return _load_raw()


def latest_for(vision_id: str) -> VisionSession | None:
    """The most recently started session for a vision, if any."""
    matches = list_for(vision_id)
    return matches[0] if matches else None


def list_for(vision_id: str) -> list[VisionSession]:
    """All sessions ever launched for a vision, newest first."""
    matches = [s for s in _load_raw() if s.vision_id == vision_id]
    matches.sort(key=lambda s: s.started_at, reverse=True)
    return matches


def record_launch(
    *, vision_id: str, vision_path: str, vision_title: str, runner: Runner, cwd: str
) -> VisionSession:
    sessions = _load_raw()
    session = VisionSession(
        vision_id=vision_id,
        vision_path=vision_path,
        vision_title=vision_title,
        runner=runner,
        cwd=cwd,
    )
    sessions.append(session)
    _save_raw(sessions)
    return session


def update_session(pk: str, **updates: object) -> VisionSession | None:
    sessions = _load_raw()
    for session in sessions:
        if session.id != pk:
            continue
        for key, value in updates.items():
            setattr(session, key, value)
        _save_raw(sessions)
        return session
    return None

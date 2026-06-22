"""Local JSON store for "Desired System Features".

A single JSON file is the source of truth. AI agents append features to it
mid-session (from anywhere), and the dashboard reads it for review. The file
lives at ``settings.desired_features_path`` and has the shape::

    {"features": [ {<DesiredFeature>}, ... ]}

Concurrency model is deliberately simple: load -> mutate -> save. Good enough
for a single-user local tool; agents that append should re-read first.
"""

from __future__ import annotations

import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Literal
from uuid import uuid4

from pydantic import BaseModel, Field

from mainline_api.settings import get_settings

CheckStatus = Literal["pass", "fail", "unknown"]


def _now() -> datetime:
    return datetime.now(UTC)


def _new_id() -> str:
    return str(uuid4())


class DesiredFeature(BaseModel):
    """One desired behaviour of a system/tool, recorded for later review."""

    id: str = Field(default_factory=_new_id)
    project: str  # "project / tool"
    title: str  # "feature / title"

    deprecated: bool = False
    # Manual-only trust flag. AI must NEVER set this true. The auto-check may
    # only ever clear it (set false) on failure.
    stable: bool = False

    how_to_check_human: str | None = None  # link / raycast shortcut / "open app X -> Y"
    how_to_check_ai: str | None = None  # script or command to run

    last_auto_checked_at: datetime | None = None
    last_check_status: CheckStatus = "unknown"

    notes_md: str | None = None

    created_at: datetime = Field(default_factory=_now)
    updated_at: datetime = Field(default_factory=_now)


class DesiredFeatureCreate(BaseModel):
    project: str
    title: str
    how_to_check_human: str | None = None
    how_to_check_ai: str | None = None
    notes_md: str | None = None
    deprecated: bool = False


class DesiredFeaturePatch(BaseModel):
    project: str | None = None
    title: str | None = None
    deprecated: bool | None = None
    stable: bool | None = None
    how_to_check_human: str | None = None
    how_to_check_ai: str | None = None
    notes_md: str | None = None
    # Auto-check results (set by a checker, not the dashboard).
    last_auto_checked_at: datetime | None = None
    last_check_status: CheckStatus | None = None


def _path() -> Path:
    return get_settings().desired_features_path


def _load_raw() -> list[DesiredFeature]:
    path = _path()
    if not path.exists():
        return []
    data = json.loads(path.read_text() or "{}")
    return [DesiredFeature.model_validate(item) for item in data.get("features", [])]


def _save_raw(features: list[DesiredFeature]) -> None:
    path = _path()
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = {"features": [json.loads(f.model_dump_json()) for f in features]}
    path.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n")


def list_features() -> list[DesiredFeature]:
    return _load_raw()


def create_feature(payload: DesiredFeatureCreate) -> DesiredFeature:
    features = _load_raw()
    feature = DesiredFeature(**payload.model_dump())
    features.append(feature)
    _save_raw(features)
    return feature


def patch_feature(feature_id: str, payload: DesiredFeaturePatch) -> DesiredFeature:
    features = _load_raw()
    for feature in features:
        if feature.id != feature_id:
            continue
        updates = payload.model_dump(exclude_unset=True)

        # Enforce the invariant: a failing auto-check can only ever clear
        # `stable`, never set it. (Manual edits via the dashboard may set it.)
        if updates.get("last_check_status") == "fail":
            updates["stable"] = False

        for key, value in updates.items():
            setattr(feature, key, value)
        feature.updated_at = _now()
        _save_raw(features)
        return feature
    raise KeyError(feature_id)

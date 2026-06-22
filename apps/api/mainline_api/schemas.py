from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

NodeType = Literal["project", "direction", "task", "objective", "note", "decision", "artifact_ref"]
NodeStatus = Literal["available", "active", "in_progress", "waiting", "blocked", "done", "failed", "abandoned"]
Visibility = Literal["hidden", "collapsed", "foregrounded", "archived"]
Runner = Literal["manual", "codex", "claude"]


class WorldCreate(BaseModel):
    name: str
    repo_path: str
    description_md: str | None = None
    status: str = "active"


class WorldRead(WorldCreate):
    model_config = ConfigDict(from_attributes=True)

    id: str
    created_at: datetime
    updated_at: datetime


class NodeCreate(BaseModel):
    type: NodeType
    parent_id: str | None = None
    title: str
    why_md: str | None = None
    body_md: str | None = None
    done_definition_md: str | None = None
    next_action: str | None = None
    status: NodeStatus = "available"
    visibility: Visibility = "collapsed"
    sort_order: int = 0
    mainline_rank: int | None = None
    metadata_json: dict[str, Any] = Field(default_factory=dict)


class NodePatch(BaseModel):
    parent_id: str | None = None
    title: str | None = None
    why_md: str | None = None
    body_md: str | None = None
    done_definition_md: str | None = None
    next_action: str | None = None
    status: NodeStatus | None = None
    visibility: Visibility | None = None
    sort_order: int | None = None
    mainline_rank: int | None = None
    metadata_json: dict[str, Any] | None = None


class NodeRead(NodeCreate):
    model_config = ConfigDict(from_attributes=True)

    id: str
    world_id: str
    created_at: datetime
    updated_at: datetime


class RunCreate(BaseModel):
    world_id: str
    node_id: str | None = None
    runner: Runner
    prompt: str | None = None
    mode: str = "auto"
    agent_template_id: str | None = None
    proposed_changes: dict[str, Any] = Field(default_factory=dict)


class RunEventRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    run_id: str
    sequence: int
    ts: datetime
    event_type: str
    title: str
    body_md: str | None = None
    metadata_json: dict[str, Any]


class ArtifactRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    world_id: str
    node_id: str | None = None
    run_id: str | None = None
    artifact_type: str
    title: str
    content_md: str | None = None
    file_path: str | None = None
    metadata_json: dict[str, Any]
    created_at: datetime


class RunRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    world_id: str
    node_id: str | None = None
    source_type: str
    runner: str
    agent_template_id: str | None = None
    status: str
    mode: str
    prompt: str | None = None
    context_snapshot_json: dict[str, Any]
    final_output_md: str | None = None
    final_output_json: dict[str, Any]
    proposed_changes_json: dict[str, Any]
    started_at: datetime | None = None
    finished_at: datetime | None = None
    created_at: datetime


class RunDetail(RunRead):
    events: list[RunEventRead]
    artifacts: list[ArtifactRead]


class ApplyRunResult(BaseModel):
    applied: bool
    updated_node_id: str | None = None


class AutomationCreate(BaseModel):
    world_id: str
    name: str
    kind: Literal["daily_digest", "stale_work_sweep"]
    schedule: str = "manual"
    prompt: str | None = None
    enabled: bool = True


class AutomationRead(AutomationCreate):
    model_config = ConfigDict(from_attributes=True)

    id: str
    created_at: datetime
    updated_at: datetime


class ChronologyRead(BaseModel):
    events: list[dict[str, Any]]

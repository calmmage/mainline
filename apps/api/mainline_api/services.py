from __future__ import annotations

from pathlib import Path
from typing import Any

from sqlalchemy import Select, select
from sqlalchemy.orm import Session, selectinload

from mainline_api.models import Artifact, Automation, Node, Run, RunEvent, World, now
from mainline_api.schemas import AutomationCreate, NodeCreate, NodePatch, RunCreate, WorldCreate

TERMINAL_RUN_STATUSES = {"completed", "failed", "cancelled"}


def create_world(session: Session, payload: WorldCreate) -> World:
    world = World(**payload.model_dump())
    session.add(world)
    session.commit()
    session.refresh(world)
    return world


def list_worlds(session: Session) -> list[World]:
    return list(session.scalars(select(World).order_by(World.created_at.desc())))


def get_world(session: Session, world_id: str) -> World:
    world = session.get(World, world_id)
    if world is None:
        raise KeyError("world not found")
    return world


def create_node(session: Session, world_id: str, payload: NodeCreate) -> Node:
    get_world(session, world_id)
    node = Node(world_id=world_id, **payload.model_dump())
    session.add(node)
    session.commit()
    session.refresh(node)
    return node


def list_nodes(session: Session, world_id: str, mainline: bool = False) -> list[Node]:
    statement: Select[tuple[Node]] = select(Node).where(Node.world_id == world_id)
    if mainline:
        statement = statement.where(
            Node.visibility == "foregrounded",
            Node.status.in_(["active", "in_progress", "waiting", "blocked"]),
        )
    statement = statement.order_by(Node.mainline_rank.asc().nullslast(), Node.sort_order.asc(), Node.created_at)
    return list(session.scalars(statement))


def get_node(session: Session, node_id: str) -> Node:
    node = session.get(Node, node_id)
    if node is None:
        raise KeyError("node not found")
    return node


def patch_node(session: Session, node_id: str, payload: NodePatch) -> Node:
    node = get_node(session, node_id)
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(node, key, value)
    node.updated_at = now()
    session.add(node)
    session.commit()
    session.refresh(node)
    return node


def add_run_event(
    session: Session,
    run: Run,
    event_type: str,
    title: str,
    body_md: str | None = None,
    metadata_json: dict[str, Any] | None = None,
) -> RunEvent:
    sequence = len(run.events) + 1
    event = RunEvent(
        run_id=run.id,
        sequence=sequence,
        event_type=event_type,
        title=title,
        body_md=body_md,
        metadata_json=metadata_json or {},
    )
    session.add(event)
    session.flush()
    run.events.append(event)
    return event


def create_artifact(
    session: Session,
    run: Run,
    title: str,
    content_md: str,
    artifact_type: str = "markdown",
    file_path: str | None = None,
    metadata_json: dict[str, Any] | None = None,
) -> Artifact:
    artifact = Artifact(
        run_id=run.id,
        world_id=run.world_id,
        node_id=run.node_id,
        artifact_type=artifact_type,
        title=title,
        content_md=content_md,
        file_path=file_path,
        metadata_json=metadata_json or {},
    )
    session.add(artifact)
    session.flush()
    return artifact


def create_manual_run(session: Session, payload: RunCreate) -> Run:
    run = Run(
        world_id=payload.world_id,
        node_id=payload.node_id,
        source_type="human",
        runner=payload.runner,
        agent_template_id=payload.agent_template_id,
        status="completed",
        mode=payload.mode,
        prompt=payload.prompt,
        proposed_changes_json=payload.proposed_changes,
        started_at=now(),
        finished_at=now(),
    )
    session.add(run)
    session.flush()
    add_run_event(session, run, "run.started", "Manual run started", payload.prompt)
    content = payload.prompt or "Manual run completed."
    create_artifact(session, run, "Manual run result", content)
    add_run_event(session, run, "artifact.created", "Manual run artifact created")
    add_run_event(session, run, "run.completed", "Manual run completed")
    session.commit()
    return get_run_detail(session, run.id)


def create_agent_run(session: Session, payload: RunCreate) -> Run:
    run = Run(
        world_id=payload.world_id,
        node_id=payload.node_id,
        source_type="agent",
        runner=payload.runner,
        agent_template_id=payload.agent_template_id,
        status="queued",
        mode=payload.mode,
        prompt=payload.prompt,
        proposed_changes_json=payload.proposed_changes,
        started_at=now(),
    )
    session.add(run)
    session.flush()
    add_run_event(session, run, "run.started", f"{payload.runner} run queued", payload.prompt)
    session.commit()
    return get_run_detail(session, run.id)


def get_run_detail(session: Session, run_id: str) -> Run:
    run = session.scalar(
        select(Run)
        .where(Run.id == run_id)
        .options(selectinload(Run.events), selectinload(Run.artifacts))
    )
    if run is None:
        raise KeyError("run not found")
    return run


def apply_run(session: Session, run_id: str) -> tuple[bool, str | None]:
    run = get_run_detail(session, run_id)
    node_changes = run.proposed_changes_json.get("node") if run.proposed_changes_json else None
    if not node_changes or run.node_id is None:
        add_run_event(session, run, "run.apply_skipped", "No proposed node changes to apply")
        session.commit()
        return False, None

    node = get_node(session, run.node_id)
    allowed = {
        "title",
        "why_md",
        "body_md",
        "done_definition_md",
        "next_action",
        "status",
        "visibility",
        "sort_order",
        "mainline_rank",
        "metadata_json",
    }
    for key, value in node_changes.items():
        if key in allowed:
            setattr(node, key, value)
    node.updated_at = now()
    add_run_event(session, run, "run.applied", "Run changes applied", metadata_json={"node": node.id})
    session.add(node)
    session.commit()
    return True, node.id


def create_automation(session: Session, payload: AutomationCreate) -> Automation:
    get_world(session, payload.world_id)
    automation = Automation(**payload.model_dump())
    session.add(automation)
    session.commit()
    session.refresh(automation)
    return automation


def list_automations(session: Session) -> list[Automation]:
    return list(session.scalars(select(Automation).order_by(Automation.created_at.desc())))


def get_automation(session: Session, automation_id: str) -> Automation:
    automation = session.get(Automation, automation_id)
    if automation is None:
        raise KeyError("automation not found")
    return automation


def run_automation_now(session: Session, automation_id: str) -> Run:
    automation = get_automation(session, automation_id)
    nodes = list_nodes(session, automation.world_id, mainline=True)
    title = "Daily digest" if automation.kind == "daily_digest" else "Stale work sweep"
    active_lines = "\n".join(f"- {node.title}: {node.next_action or 'No next action'}" for node in nodes)
    content = f"# {title}\n\n{active_lines or 'No active work found.'}\n"

    run = Run(
        world_id=automation.world_id,
        source_type="automation",
        runner=automation.kind,
        status="completed",
        mode="auto",
        prompt=automation.prompt,
        started_at=now(),
        finished_at=now(),
        final_output_md=content,
    )
    session.add(run)
    session.flush()
    add_run_event(session, run, "run.started", f"{automation.name} started")
    create_artifact(session, run, title, content)
    add_run_event(session, run, "artifact.created", f"{title} artifact created")
    add_run_event(session, run, "run.completed", f"{automation.name} completed")
    session.commit()
    return get_run_detail(session, run.id)


def chronology(session: Session) -> list[dict[str, Any]]:
    events = session.scalars(
        select(RunEvent)
        .join(Run)
        .options(selectinload(RunEvent.run))
        .order_by(RunEvent.ts.desc(), RunEvent.sequence.desc())
        .limit(200)
    )
    return [
        {
            "id": event.id,
            "run_id": event.run_id,
            "world_id": event.run.world_id,
            "node_id": event.run.node_id,
            "source_type": event.run.source_type,
            "runner": event.run.runner,
            "event_type": event.event_type,
            "title": event.title,
            "body_md": event.body_md,
            "ts": event.ts,
            "metadata_json": event.metadata_json,
        }
        for event in events
    ]


def ensure_repo_path(world: World) -> Path:
    path = Path(world.repo_path).expanduser()
    if not path.exists():
        raise FileNotFoundError(f"world repo path does not exist: {path}")
    if not path.is_dir():
        raise NotADirectoryError(f"world repo path is not a directory: {path}")
    return path

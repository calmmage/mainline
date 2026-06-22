from __future__ import annotations

import asyncio
import json
from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import BackgroundTasks, Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from mainline_api.agent_runner import execute_agent_run
from mainline_api.database import get_session, init_database
from mainline_api.desired_features import (
    DesiredFeature,
    DesiredFeatureCreate,
    DesiredFeaturePatch,
    create_feature,
    list_features,
    patch_feature,
)
from mainline_api.schemas import (
    ApplyRunResult,
    AutomationCreate,
    AutomationRead,
    ChronologyRead,
    NodeCreate,
    NodePatch,
    NodeRead,
    RunCreate,
    RunDetail,
    RunRead,
    WorldCreate,
    WorldRead,
)
from mainline_api.services import (
    apply_run,
    chronology,
    create_agent_run,
    create_automation,
    create_manual_run,
    create_node,
    create_world,
    get_run_detail,
    list_automations,
    list_nodes,
    list_worlds,
    patch_node,
    run_automation_now,
)
from mainline_api.settings import get_settings
from mainline_api.vision_launch import (
    continue_work,
    open_in_obsidian,
    reconcile_sessions,
    start_work,
)
from mainline_api.vision_sessions import VisionSession, latest_for, list_for
from mainline_api.visions import Vision, get_vision, save_vision_body, scan_visions

SessionDep = Annotated[Session, Depends(get_session)]


class StartVisionWork(BaseModel):
    runner: str = "claude"
    # Optional override for where the chat launches; falls back to the vision's `repo`
    # frontmatter, then $HOME (see vision_launch._resolve_cwd).
    cwd: str | None = None


class SaveVisionBody(BaseModel):
    body: str


def create_app() -> FastAPI:
    @asynccontextmanager
    async def lifespan(_: FastAPI):
        init_database()
        yield

    app = FastAPI(title="Mainline Alpha API", version="0.1.0", lifespan=lifespan)
    settings = get_settings()
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.post("/worlds", response_model=WorldRead, status_code=status.HTTP_201_CREATED)
    def post_world(payload: WorldCreate, session: SessionDep):
        return create_world(session, payload)

    @app.get("/worlds", response_model=list[WorldRead])
    def get_worlds(session: SessionDep):
        return list_worlds(session)

    @app.post(
        "/worlds/{world_id}/nodes", response_model=NodeRead, status_code=status.HTTP_201_CREATED
    )
    def post_node(world_id: str, payload: NodeCreate, session: SessionDep):
        try:
            return create_node(session, world_id, payload)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @app.get("/worlds/{world_id}/nodes", response_model=list[NodeRead])
    def get_nodes(world_id: str, session: SessionDep, mainline: bool = False):
        return list_nodes(session, world_id, mainline=mainline)

    @app.patch("/nodes/{node_id}", response_model=NodeRead)
    def patch_node_endpoint(node_id: str, payload: NodePatch, session: SessionDep):
        try:
            return patch_node(session, node_id, payload)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @app.post("/runs", response_model=RunRead, status_code=status.HTTP_201_CREATED)
    def post_run(
        payload: RunCreate,
        background_tasks: BackgroundTasks,
        session: SessionDep,
    ):
        if payload.runner == "manual":
            return create_manual_run(session, payload)
        run = create_agent_run(session, payload)
        background_tasks.add_task(_schedule_agent_run, run.id)
        return run

    @app.get("/runs/{run_id}", response_model=RunDetail)
    def get_run(run_id: str, session: SessionDep):
        try:
            return get_run_detail(session, run_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @app.get("/runs/{run_id}/events/stream")
    def stream_run_events(run_id: str) -> StreamingResponse:
        return StreamingResponse(_event_stream(run_id), media_type="text/event-stream")

    @app.post("/runs/{run_id}/apply", response_model=ApplyRunResult)
    def apply_run_endpoint(run_id: str, session: SessionDep):
        try:
            applied, node_id = apply_run(session, run_id)
            return ApplyRunResult(applied=applied, updated_node_id=node_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @app.get("/chronology", response_model=ChronologyRead)
    def get_chronology(session: SessionDep):
        return ChronologyRead(events=chronology(session))

    @app.post("/automations", response_model=AutomationRead, status_code=status.HTTP_201_CREATED)
    def post_automation(payload: AutomationCreate, session: SessionDep):
        try:
            return create_automation(session, payload)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @app.get("/automations", response_model=list[AutomationRead])
    def get_automations(session: SessionDep):
        return list_automations(session)

    @app.post("/automations/{automation_id}/run-now", response_model=RunRead, status_code=201)
    def automation_run_now(automation_id: str, session: SessionDep):
        try:
            return run_automation_now(session, automation_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @app.get("/desired-features", response_model=list[DesiredFeature])
    def get_desired_features():
        return list_features()

    @app.post("/desired-features", response_model=DesiredFeature, status_code=201)
    def post_desired_feature(payload: DesiredFeatureCreate):
        return create_feature(payload)

    @app.patch("/desired-features/{feature_id}", response_model=DesiredFeature)
    def patch_desired_feature(feature_id: str, payload: DesiredFeaturePatch):
        try:
            return patch_feature(feature_id, payload)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @app.get("/visions", response_model=list[Vision])
    def get_visions():
        # Link any pending chats to a session id discovered on disk, then list.
        reconcile_sessions()
        return scan_visions()

    @app.get("/visions/{vision_id}", response_model=Vision)
    def get_single_vision(vision_id: str):
        reconcile_sessions()
        try:
            return get_vision(vision_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @app.get("/visions/{vision_id}/sessions", response_model=list[VisionSession])
    def get_vision_sessions(vision_id: str):
        # Full launch history for a vision (newest first), for the detail pane.
        reconcile_sessions()
        return list_for(vision_id)

    @app.put("/visions/{vision_id}", response_model=Vision)
    def put_vision_body(vision_id: str, payload: SaveVisionBody):
        # The human's editor auto-save: overwrite the body, keep frontmatter verbatim.
        try:
            return save_vision_body(vision_id, payload.body)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @app.post("/visions/{vision_id}/open-in-obsidian", status_code=204)
    def post_open_in_obsidian(vision_id: str):
        try:
            vision = get_vision(vision_id, include_body=False)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        open_in_obsidian(vision)

    @app.post("/visions/{vision_id}/start-work", response_model=VisionSession, status_code=201)
    def post_start_vision_work(vision_id: str, payload: StartVisionWork):
        try:
            vision = get_vision(vision_id, include_body=False)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        runner = "codex" if payload.runner == "codex" else "claude"
        return start_work(vision, runner=runner, cwd=payload.cwd)

    @app.post("/visions/{vision_id}/continue", response_model=VisionSession)
    def post_continue_vision_work(vision_id: str):
        reconcile_sessions()
        session = latest_for(vision_id)
        if session is None or not session.session_id:
            raise HTTPException(status_code=404, detail="no linked chat to continue")
        continue_work(session)
        return session

    return app


async def _schedule_agent_run(run_id: str) -> None:
    await execute_agent_run(run_id)


async def _event_stream(run_id: str):
    seen: set[str] = set()
    while True:
        with next(get_session()) as session:
            run = get_run_detail(session, run_id)
            for event in run.events:
                if event.id in seen:
                    continue
                seen.add(event.id)
                payload = {
                    "id": event.id,
                    "sequence": event.sequence,
                    "event_type": event.event_type,
                    "title": event.title,
                    "body_md": event.body_md,
                    "ts": event.ts.isoformat(),
                }
                yield f"data: {json.dumps(payload)}\n\n"
            if run.status in {"completed", "failed", "cancelled"}:
                break
        await asyncio.sleep(0.5)


app = create_app()

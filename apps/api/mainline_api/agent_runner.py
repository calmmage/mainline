from __future__ import annotations

import asyncio
import shlex

from sqlalchemy.orm import Session

from mainline_api.database import SessionLocal
from mainline_api.models import Run, now
from mainline_api.services import (
    add_run_event,
    create_artifact,
    ensure_repo_path,
    get_run_detail,
    get_world,
)
from mainline_api.settings import get_settings


def command_for_runner(runner: str) -> str:
    settings = get_settings()
    if runner == "codex":
        return settings.codex_cmd
    if runner == "claude":
        return settings.claude_cmd
    raise ValueError(f"unsupported runner: {runner}")


async def execute_agent_run(run_id: str) -> None:
    with SessionLocal() as session:
        run = get_run_detail(session, run_id)
        world = get_world(session, run.world_id)
        try:
            cwd = ensure_repo_path(world)
            command = shlex.split(command_for_runner(run.runner))
            prompt = run.prompt or "Inspect this task and propose the next action."
            run.status = "running"
            run.started_at = now()
            add_run_event(session, run, "process.started", f"{run.runner} process started")
            session.commit()
        except Exception as exc:  # noqa: BLE001 - captured as run history
            _fail_run(session, run, exc)
            return

    output_lines: list[str] = []
    try:
        process = await asyncio.create_subprocess_exec(
            *command,
            prompt,
            cwd=str(cwd),
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.STDOUT,
        )
        assert process.stdout is not None
        async for raw_line in process.stdout:
            line = raw_line.decode(errors="replace").rstrip()
            output_lines.append(line)
            with SessionLocal() as event_session:
                event_run = get_run_detail(event_session, run_id)
                add_run_event(event_session, event_run, "process.output", line)
                event_session.commit()

        return_code = await process.wait()
        with SessionLocal() as done_session:
            done_run = get_run_detail(done_session, run_id)
            content = "\n".join(output_lines).strip() or f"{done_run.runner} completed with no output."
            create_artifact(done_session, done_run, f"{done_run.runner} output", content)
            add_run_event(done_session, done_run, "artifact.created", "Agent output captured")
            done_run.final_output_md = content
            done_run.finished_at = now()
            if return_code == 0:
                done_run.status = "completed"
                add_run_event(done_session, done_run, "run.completed", f"{done_run.runner} completed")
            else:
                done_run.status = "failed"
                add_run_event(
                    done_session,
                    done_run,
                    "run.failed",
                    f"{done_run.runner} exited with {return_code}",
                )
            done_session.commit()
    except Exception as exc:  # noqa: BLE001 - captured as run history
        with SessionLocal() as fail_session:
            _fail_run(fail_session, get_run_detail(fail_session, run_id), exc)


def _fail_run(session: Session, run: Run, exc: Exception) -> None:
    run.status = "failed"
    run.finished_at = now()
    add_run_event(session, run, "run.failed", type(exc).__name__, str(exc))
    session.commit()

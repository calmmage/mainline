from __future__ import annotations

import os
import sys

import pytest
from fastapi.testclient import TestClient
from mainline_api.database import reset_database_for_tests
from mainline_api.main import create_app
from mainline_api.settings import get_settings

pytestmark = pytest.mark.skipif(
    not os.getenv("MAINLINE_TEST_DATABASE_URL") and not os.getenv("MAINLINE_DATABASE_URL"),
    reason="Postgres test database is required; set MAINLINE_TEST_DATABASE_URL.",
)


@pytest.fixture()
def client() -> TestClient:
    reset_database_for_tests()
    return TestClient(create_app())


def test_world_node_and_mainline_flow(client: TestClient) -> None:
    world_response = client.post(
        "/worlds",
        json={
            "name": "Mainline Alpha",
            "repo_path": "/tmp/mainline-alpha-world",
            "description_md": "A local command center world.",
        },
    )
    assert world_response.status_code == 201
    world = world_response.json()

    project_response = client.post(
        f"/worlds/{world['id']}/nodes",
        json={
            "type": "project",
            "title": "Core App",
            "why_md": "Make project work navigable.",
            "status": "active",
            "visibility": "foregrounded",
            "mainline_rank": 1,
        },
    )
    assert project_response.status_code == 201
    project = project_response.json()

    task_response = client.post(
        f"/worlds/{world['id']}/nodes",
        json={
            "type": "task",
            "parent_id": project["id"],
            "title": "Create run history",
            "why_md": "Agent work must not disappear into chat history.",
            "done_definition_md": "Runs stream events and persist artifacts.",
            "next_action": "Define run contract.",
            "status": "active",
            "visibility": "foregrounded",
            "mainline_rank": 2,
        },
    )
    assert task_response.status_code == 201
    task = task_response.json()

    mainline_response = client.get(f"/worlds/{world['id']}/nodes", params={"mainline": "true"})
    assert mainline_response.status_code == 200
    titles = [node["title"] for node in mainline_response.json()]
    assert titles == ["Core App", "Create run history"]

    patch_response = client.patch(
        f"/nodes/{task['id']}",
        json={"status": "in_progress", "next_action": "Implement run table."},
    )
    assert patch_response.status_code == 200
    assert patch_response.json()["status"] == "in_progress"
    assert patch_response.json()["next_action"] == "Implement run table."


def test_manual_run_events_artifact_apply_and_chronology(client: TestClient) -> None:
    world = client.post(
        "/worlds",
        json={"name": "Agent World", "repo_path": "/tmp/agent-world"},
    ).json()
    task = client.post(
        f"/worlds/{world['id']}/nodes",
        json={
            "type": "task",
            "title": "Plan alpha",
            "why_md": "The alpha needs a visible active path.",
            "status": "active",
            "visibility": "foregrounded",
        },
    ).json()

    run_response = client.post(
        "/runs",
        json={
            "world_id": world["id"],
            "node_id": task["id"],
            "runner": "manual",
            "prompt": "Summarize and update next action.",
            "proposed_changes": {"node": {"next_action": "Review agent timeline."}},
        },
    )
    assert run_response.status_code == 201
    run = run_response.json()
    assert run["status"] == "completed"

    run_detail = client.get(f"/runs/{run['id']}").json()
    event_types = [event["event_type"] for event in run_detail["events"]]
    assert event_types == ["run.started", "artifact.created", "run.completed"]
    assert run_detail["artifacts"][0]["title"] == "Manual run result"

    apply_response = client.post(f"/runs/{run['id']}/apply")
    assert apply_response.status_code == 200
    assert apply_response.json()["applied"] is True

    updated_task = client.patch(f"/nodes/{task['id']}", json={}).json()
    assert updated_task["next_action"] == "Review agent timeline."

    chronology = client.get("/chronology").json()
    chronology_types = [event["event_type"] for event in chronology["events"]]
    assert "run.completed" in chronology_types
    assert "run.applied" in chronology_types


def test_automation_run_now_creates_visible_run(client: TestClient) -> None:
    world = client.post(
        "/worlds",
        json={"name": "Automation World", "repo_path": "/tmp/automation-world"},
    ).json()
    task = client.post(
        f"/worlds/{world['id']}/nodes",
        json={
            "type": "task",
            "title": "Stale active task",
            "why_md": "It should appear in the digest.",
            "status": "active",
            "visibility": "foregrounded",
        },
    ).json()

    automation_response = client.post(
        "/automations",
        json={
            "world_id": world["id"],
            "name": "Daily Digest",
            "kind": "daily_digest",
            "schedule": "manual",
            "prompt": "Summarize active work.",
        },
    )
    assert automation_response.status_code == 201
    automation = automation_response.json()

    run_response = client.post(f"/automations/{automation['id']}/run-now")
    assert run_response.status_code == 201
    run = run_response.json()
    assert run["source_type"] == "automation"
    assert run["status"] == "completed"

    detail = client.get(f"/runs/{run['id']}").json()
    assert task["title"] in detail["artifacts"][0]["content_md"]


def test_codex_adapter_records_process_output(
    client: TestClient, tmp_path, monkeypatch: pytest.MonkeyPatch
) -> None:
    fake_agent = tmp_path / "fake_agent.py"
    fake_agent.write_text(
        "import sys\n"
        "print('agent prompt:' + sys.argv[-1])\n"
        "print('agent artifact line')\n",
        encoding="utf-8",
    )
    monkeypatch.setenv("MAINLINE_CODEX_CMD", f"{sys.executable} {fake_agent}")
    get_settings.cache_clear()

    world_dir = tmp_path / "repo"
    world_dir.mkdir()
    world = client.post(
        "/worlds",
        json={"name": "Adapter World", "repo_path": str(world_dir)},
    ).json()
    task = client.post(
        f"/worlds/{world['id']}/nodes",
        json={
            "type": "task",
            "title": "Run adapter",
            "why_md": "Agent output must become history.",
            "status": "active",
            "visibility": "foregrounded",
        },
    ).json()

    run_response = client.post(
        "/runs",
        json={
            "world_id": world["id"],
            "node_id": task["id"],
            "runner": "codex",
            "prompt": "Inspect the task.",
        },
    )
    assert run_response.status_code == 201
    detail = client.get(f"/runs/{run_response.json()['id']}").json()

    assert detail["status"] == "completed"
    assert "agent artifact line" in detail["artifacts"][0]["content_md"]
    assert "process.output" in [event["event_type"] for event in detail["events"]]

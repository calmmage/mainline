"""Visions tab backend — vault scan + on-disk chat discovery (no DB required)."""

from __future__ import annotations

import json
from collections.abc import Iterator
from pathlib import Path

import pytest
from mainline_api.settings import get_settings


@pytest.fixture()
def vault(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[Path]:
    vault_dir = tmp_path / "obsidian"
    sessions_file = tmp_path / "vision_sessions.json"
    claude_dir = tmp_path / "claude_projects"
    codex_dir = tmp_path / "codex_sessions"
    vault_dir.mkdir()
    claude_dir.mkdir()
    codex_dir.mkdir()
    monkeypatch.setenv("MAINLINE_OBSIDIAN_VAULT_PATH", str(vault_dir))
    monkeypatch.setenv("MAINLINE_VISION_SESSIONS_PATH", str(sessions_file))
    monkeypatch.setenv("MAINLINE_CLAUDE_PROJECTS_DIR", str(claude_dir))
    monkeypatch.setenv("MAINLINE_CODEX_SESSIONS_DIR", str(codex_dir))
    get_settings.cache_clear()
    yield vault_dir
    get_settings.cache_clear()


def test_scan_filters_by_type_and_parses_frontmatter(vault: Path) -> None:
    (vault / "inbox").mkdir()
    (vault / "inbox" / "A Vision.md").write_text(
        "---\ntype: vision\nseason: 2026-06-22\nproject: '[[p.Mainline]]'\n---\n"
        "Idea: surface vision pages.\n- bullet one\n"
    )
    (vault / "inbox" / "Not A Vision.md").write_text("---\ntype: note\n---\njust a note\n")
    (vault / "plain.md").write_text("no frontmatter here\n")

    from mainline_api.visions import scan_visions

    visions = scan_visions()
    assert [v.title for v in visions] == ["A Vision"]
    vision = visions[0]
    assert vision.type == "vision"
    assert vision.season == "2026-06-22"
    assert vision.project == "'[[p.Mainline]]'"
    assert vision.rel_path == "inbox/A Vision.md"
    assert "surface vision pages" in vision.excerpt
    assert vision.session is None


def test_vision_id_is_stable_for_path(vault: Path) -> None:
    (vault / "one.md").write_text("---\ntype: vision\n---\nhello\n")
    from mainline_api.visions import scan_visions

    first = scan_visions()[0].id
    second = scan_visions()[0].id
    assert first == second and len(first) == 12


def test_start_work_records_pending_and_reconcile_links_session(
    vault: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    (vault / "v.md").write_text("---\ntype: vision\n---\nbuild the thing\n")

    from mainline_api import vision_launch
    from mainline_api.visions import scan_visions

    # Don't actually open a Terminal during the test.
    monkeypatch.setattr(vision_launch, "_open_terminal", lambda script: None)

    vision = scan_visions()[0]
    session = vision_launch.start_work(vision, runner="claude")
    assert session.status == "pending"
    assert session.session_id is None

    # Simulate claude having written a transcript whose first message carries the marker.
    claude_dir = get_settings().claude_projects_dir
    transcript = claude_dir / "proj-slug" / "the-chat-id-1234.jsonl"
    transcript.parent.mkdir(parents=True)
    transcript.write_text(
        json.dumps(
            {
                "type": "user",
                "message": {"role": "user", "content": vision_launch.build_first_message(vision)},
            }
        )
        + "\n"
    )

    linked = vision_launch.reconcile_sessions()
    assert linked == 1

    from mainline_api.vision_sessions import latest_for

    refreshed = latest_for(vision.id)
    assert refreshed is not None
    assert refreshed.status == "linked"
    assert refreshed.session_id == "the-chat-id-1234"
    assert refreshed.resume_command == "claude --resume the-chat-id-1234"


def test_reconcile_links_codex_session_from_rollout(
    vault: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    (vault / "v.md").write_text("---\ntype: vision\n---\nbuild the thing\n")

    from mainline_api import vision_launch
    from mainline_api.vision_sessions import latest_for
    from mainline_api.visions import scan_visions

    monkeypatch.setattr(vision_launch, "_open_terminal", lambda script: None)

    vision = scan_visions()[0]
    session = vision_launch.start_work(vision, runner="codex")
    assert session.status == "pending"

    # Codex rollout: session_meta carries the id; the marker lives in a later user
    # message (codex prepends AGENTS.md + environment_context first).
    codex_dir = get_settings().codex_sessions_dir
    rollout = codex_dir / "2026" / "06" / "22" / "rollout-2026-06-22T20-00-00-cdx-id.jsonl"
    rollout.parent.mkdir(parents=True)
    rollout.write_text(
        json.dumps({"type": "session_meta", "payload": {"id": "codex-uuid-9999"}})
        + "\n"
        + json.dumps(
            {
                "type": "response_item",
                "payload": {
                    "type": "message",
                    "role": "user",
                    "content": [{"type": "text", "text": "# AGENTS.md instructions\n"}],
                },
            }
        )
        + "\n"
        + json.dumps(
            {
                "type": "response_item",
                "payload": {
                    "type": "message",
                    "role": "user",
                    "content": [
                        {"type": "text", "text": vision_launch.build_first_message(vision)}
                    ],
                },
            }
        )
        + "\n"
    )

    assert vision_launch.reconcile_sessions() == 1
    refreshed = latest_for(vision.id)
    assert refreshed is not None
    assert refreshed.status == "linked"
    assert refreshed.session_id == "codex-uuid-9999"
    assert refreshed.resume_command == "codex resume codex-uuid-9999"


def test_start_work_launches_in_vision_repo(vault: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    repo = vault.parent / "some-repo"
    repo.mkdir()
    (vault / "v.md").write_text(f"---\ntype: vision\nrepo: {repo}\n---\nwork here\n")

    from mainline_api import vision_launch
    from mainline_api.visions import scan_visions

    captured: dict[str, str] = {}

    def fake_script(cwd: str, command: str) -> Path:
        captured["cwd"] = cwd
        return Path("/tmp/noop.sh")

    monkeypatch.setattr(vision_launch, "_write_launch_script", fake_script)
    monkeypatch.setattr(vision_launch, "_open_terminal", lambda script: None)

    vision = scan_visions()[0]
    assert vision.repo == str(repo)
    session = vision_launch.start_work(vision, runner="claude")
    assert captured["cwd"] == str(repo)
    assert session.cwd == str(repo)


def test_save_vision_body_preserves_frontmatter(vault: Path) -> None:
    note = vault / "v.md"
    note.write_text("---\ntype: vision\nseason: 2026-06-22\n---\nold body line\n")

    from mainline_api.visions import save_vision_body, scan_visions

    vision = scan_visions()[0]
    updated = save_vision_body(vision.id, "new body\nsecond line")

    on_disk = note.read_text()
    assert on_disk.startswith("---\ntype: vision\nseason: 2026-06-22\n---\n")
    assert "new body\nsecond line" in on_disk
    assert "old body line" not in on_disk
    assert updated.body == "new body\nsecond line"
    # Id is path-derived, so it is unchanged by a body edit.
    assert updated.id == vision.id


def test_obsidian_uri_uses_enclosing_vault(vault: Path) -> None:
    # Put a `.obsidian` marker at the vault parent so the note resolves to that vault.
    (vault.parent / ".obsidian").mkdir()
    (vault / "v.md").write_text("---\ntype: vision\n---\nhi\n")

    from mainline_api.vision_launch import obsidian_uri
    from mainline_api.visions import scan_visions

    uri = obsidian_uri(scan_visions()[0])
    assert uri.startswith(f"obsidian://open?vault={vault.parent.name}&file=")
    assert uri.endswith("obsidian/v.md")


def test_list_for_returns_history_newest_first(vault: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    (vault / "v.md").write_text("---\ntype: vision\n---\nbuild\n")

    from mainline_api import vision_launch
    from mainline_api.vision_sessions import list_for
    from mainline_api.visions import scan_visions

    monkeypatch.setattr(vision_launch, "_open_terminal", lambda script: None)

    vision = scan_visions()[0]
    first = vision_launch.start_work(vision, runner="claude")
    second = vision_launch.start_work(vision, runner="claude")

    history = list_for(vision.id)
    assert [s.id for s in history] == [second.id, first.id]

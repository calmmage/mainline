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
    vault_dir.mkdir()
    claude_dir.mkdir()
    monkeypatch.setenv("MAINLINE_OBSIDIAN_VAULT_PATH", str(vault_dir))
    monkeypatch.setenv("MAINLINE_VISION_SESSIONS_PATH", str(sessions_file))
    monkeypatch.setenv("MAINLINE_CLAUDE_PROJECTS_DIR", str(claude_dir))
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

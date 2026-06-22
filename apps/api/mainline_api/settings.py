from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime settings for the local alpha API."""

    model_config = SettingsConfigDict(env_prefix="MAINLINE_", env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://mainline:mainline@localhost:54329/mainline"
    workspace_root: Path = Path.home() / "Mainline"
    # JSON store for "Desired System Features" — AI agents append here mid-session.
    desired_features_path: Path = Path.home() / "calmmage" / "tools" / "data" / "desired_features.json"
    codex_cmd: str = "codex exec --full-auto"
    claude_cmd: str = "claude --dangerously-skip-permissions -p"
    # --- Visions tab: read obsidian vision notes + launch/resume builder-agent chats ---
    # Whole obsidian vault is scanned for notes with frontmatter `type: vision`.
    obsidian_vault_path: Path = Path.home() / "work" / "mainline" / "obsidian"
    # JSON store mapping a vision to its launched AI chat (the "save chat id" data model).
    vision_sessions_path: Path = (
        Path.home() / "calmmage" / "tools" / "data" / "mainline_vision_sessions.json"
    )
    # Where claude/codex write session transcripts, scanned to discover the chat id on
    # disk. claude: ~/.claude/projects/**/<uuid>.jsonl; codex: rollout-*.jsonl files
    # under ~/.codex/sessions/YYYY/MM/DD/ whose session_meta payload carries the id.
    claude_projects_dir: Path = Path.home() / ".claude" / "projects"
    codex_sessions_dir: Path = Path.home() / ".codex" / "sessions"
    # Interactive (NOT headless `-p`) launch commands for "start work in ai chat".
    claude_interactive_cmd: str = "claude"
    codex_interactive_cmd: str = "codex"
    # Dev origins (vite) + packaged Tauri webview origins (tauri://localhost on macOS,
    # https://tauri.localhost on Windows/Linux) + the Obsidian desktop renderer origin
    # (app://obsidian.md) so the Calmmage plugin's Visions tab can call this API.
    # (The plugin uses Obsidian's requestUrl, which bypasses CORS, but allow it anyway.)
    allowed_origins: str = (
        "http://localhost:1420,http://127.0.0.1:1420,http://localhost:5173,"
        "tauri://localhost,https://tauri.localhost,app://obsidian.md"
    )

    @property
    def allowed_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()

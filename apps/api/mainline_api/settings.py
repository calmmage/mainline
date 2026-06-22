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
    allowed_origins: str = "http://localhost:1420,http://127.0.0.1:1420,http://localhost:5173"

    @property
    def allowed_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()

# Mainline

Mainline is a local project command center for keeping complex work on the active path.

## Alpha Stack

- Desktop: Tauri + Vite + React + TypeScript
- API: FastAPI + SQLAlchemy + Pydantic
- Storage: Postgres with pgvector, shipped through Docker Compose
- Runs: human, automation, Codex, and Claude Code process adapters

## Local Setup

```shell
docker compose -f infra/docker-compose.yml up -d
uv run uvicorn mainline_api.main:app --app-dir apps/api --reload --port 8765
```

The desktop app expects the API at `http://127.0.0.1:8765` by default. The alpha `.app` bundle does not start the backend as a sidecar yet, so start Postgres and FastAPI before launching the desktop shell.

If the app opens to an API offline screen, leave the desktop app open, start the two services above from the repository root, then click **Retry connection**.

For local desktop development:

```shell
cd apps/desktop
npm run tauri -- dev
```

For private access from another device, see [Local Access](docs/local-access.md).

## Tests

Create the test database once:

```shell
docker exec mainline-postgres createdb -U mainline mainline_test
```

Then run:

```shell
MAINLINE_TEST_DATABASE_URL=postgresql+psycopg://mainline:mainline@localhost:54329/mainline_test uv run pytest
```

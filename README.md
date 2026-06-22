# Mainline

Mainline is a local project command center for keeping complex work on the active path.

## Alpha Stack

- Desktop: Tauri + Vite + React + TypeScript
- API: FastAPI + SQLAlchemy + Pydantic
- Storage: Postgres with pgvector, shipped through Docker Compose
- Runs: human, automation, Codex, and Claude Code process adapters

## Local Setup

The installed `.app` **starts its own backend** on launch: it runs `docker compose up` for
Postgres and spawns the FastAPI server (`apps/api`) on `http://127.0.0.1:8770`, then stops the
server when the app quits. Docker Desktop must be installed and running. Backend logs go to
`/tmp/mainline-backend.log`. The app finds the repo at `~/work/projects/mainline-app` (override
with `MAINLINE_REPO_DIR`).

To run the backend manually (e.g. for development):

```shell
docker compose -f infra/docker-compose.yml up -d
uv run uvicorn mainline_api.main:app --app-dir apps/api --reload --port 8770
```

The desktop app expects the API at `http://127.0.0.1:8770` by default (override with
`VITE_MAINLINE_API_URL`). If the app opens to an API offline screen it retries automatically;
ensure Docker is running.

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

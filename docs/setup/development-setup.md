# Development setup

## Prerequisites

- Node.js 20.9 or newer and pnpm 10.
- Python 3.12 or newer and uv.
- Prisma Postgres credentials only for database connectivity or migration validation.
- An OpenAI-compatible provider URL, model, and API key only for real assistant responses.

## Install

From the monorepo root:

```sh
corepack enable
pnpm install
cd apps/api
uv sync
cd ../..
```

## Environment

Copy the examples into app-local ignored files:

```sh
cp -n apps/web/.env.example apps/web/.env.local
cp -n apps/api/.env.example apps/api/.env
```

Set `SERVER_API_KEY=http://localhost:8000` (server-only FastAPI base URL for Next.js `/api/proxy/*` route handlers) and `NEXT_PUBLIC_WS_URL=ws://localhost:8000` (for browser WebSocket connections) in `apps/web/.env.local` for local development. Never prefix `SERVER_API_KEY` with `NEXT_PUBLIC_`, and never place credentials in `NEXT_PUBLIC_` variables.

FastAPI requires PostgreSQL in both local and deployed environments; it does not create or fall back to a local database file. Set `LETSPEAK_DATABASE_URL` to the pooled Prisma Postgres TCP URL for API traffic, and `LETSPEAK_DIRECT_DATABASE_URL` to the direct URL for Alembic and administrative work. Both URLs must point to the verified `letspeak` database. For production, set `APP_ENV=production`, `DEBUG=false`, `LETSPEAK_COOKIE_SECURE=1`, and explicit `LETSPEAK_CORS_ORIGINS`. Wildcard origins are rejected.

Prisma's [current connection guidance](https://www.prisma.io/docs/postgres/database/connecting-to-your-database) uses `pooled.db.prisma.io` for application traffic and `db.prisma.io` for migrations and admin tools. Both URLs share credentials and require `sslmode=require`; SQLAlchemy normalizes the PostgreSQL scheme to psycopg. Never paste credentials in source, terminal transcripts, frontend variables, or documentation. The API loads `apps/api/.env` through its dev script. Next.js loads `apps/web/.env.local`; `SERVER_API_KEY` stays server-only inside Next.js Route Handlers, while `NEXT_PUBLIC_WS_URL` is public for browser WebSockets.

The one-time `app.migrate_legacy_sqlite` utility creates a private archive beside the legacy local SQLite file, validates and imports from that immutable snapshot in foreign-key order, and verifies row counts in the same PostgreSQL transaction. It preserves both the original SQLite file and the private snapshot after import. The snapshot is created with owner-only permissions (`0600`); restore by stopping the API and copying the snapshot back over the source path. The importer refuses to merge into populated PostgreSQL application tables. Apply the Alembic revision first and confirm the exact database before invoking the importer.

To enable live AI responses, set `AI_PROVIDER=openrouter`, `AI_API_KEY`, `AI_BASE_URL=https://openrouter.ai/api/v1`, and `AI_MODEL=openrouter/free` in `apps/api/.env`. The provider URL must use HTTPS, except localhost HTTP for local development. `AI_TIMEOUT_SECONDS` defaults to 60 (allowed 1–120); `AI_MAX_TOKENS` defaults to 1000 (allowed 1–4000). The API dev script loads this file at startup; restart FastAPI after changing it. When configuration is missing, `/api/v1/assistant/status` reports `configured: false` and chat returns HTTP 503.

The login system uses opaque HTTP-only cookies; session hashes are stored in PostgreSQL. JWT and refresh-token environment variables are not applicable.

## Run

Start both apps through Turborepo:

```sh
pnpm dev
```

Or start one app:

```sh
pnpm --filter @letspeak/web dev
pnpm --filter @letspeak/api dev
```

Open the web app at `http://localhost:3000`, FastAPI at `http://localhost:8000`, OpenAPI at `http://localhost:8000/docs`, and health at `http://localhost:8000/api/v1/health`.

## Database operations

Product routes share the SQLAlchemy session infrastructure in `app.postgres` and `app.db`. Alembic owns the PostgreSQL schema. Check local migration state with:

```sh
cd apps/api
uv run --env-file .env alembic heads
uv run --env-file .env alembic current
```

Run `alembic upgrade head` using the direct URL before starting the API. The API fails startup when PostgreSQL or its migrated application schema is missing. Runtime requests use the pooled URL. Keep local values in `apps/api/.env` and deployed values in the API host's secret settings; verify each target separately. This repository has no configured deployment manifest or connected Prisma Compute app, so deployed values still need verification at the chosen API host. Do not place either database URL in Next.js settings.

## Validation

```sh
pnpm build
pnpm lint
pnpm typecheck
cd apps/api
uv run ruff check .
uv run mypy app
uv run python -m unittest discover -s tests -v
uv run python -m compileall -q app alembic
```

The API end-to-end suite binds a temporary localhost port. If the sandbox blocks loopback, run it in an environment that allows local test sockets.

## Troubleshooting

- API connection unavailable: ensure the API dev process is running and `SERVER_API_KEY` points to its origin.
- CORS blocked: include the exact scheme/host/port in `LETSPEAK_CORS_ORIGINS`; do not use `*` with cookie credentials.
- Database cannot connect: verify the selected Prisma workspace first, then check the URL host, port 5432, URL escaping, and `sslmode=require`. Use a direct URL for migrations. Do not print the URL while debugging.
- Assistant unavailable: `/api/v1/assistant/status` reports whether required variables are present. Confirm backend environment and provider-compatible base URL; secrets are not returned.
- Assistant times out: check provider reachability and tune `AI_TIMEOUT_SECONDS` within the documented limit. Frontend chat requests allow up to 70 seconds.

# Let'sSpeak integration architecture

Status (2026-12-10): PostgreSQL-only cutover is IN PROGRESS. Prisma MCP verified the `Personal workspace` (`wksp_cmo5eehk407c3zycnlasx6npd`), `letspeak` project (`proj_ucqzft8zz6pyeeap0cbxf840`), and ready `letspeak` database (`db_p5fqzyk9b8bawclgto0fm2qy`). Read-only catalog inspection and migration still require workspace approval. Local source inspection found 3 users, 2 sessions, 1 queued match, and 1 solo-session record in the legacy SQLite file. SQLAlchemy models, a guarded Alembic revision, and a transactional one-time importer are implemented, but neither the remote schema nor local data has been migrated. PostgreSQL is now the only runtime backend in code; startup fails if PostgreSQL or the migrated schema is unavailable. OpenRouter was verified live with `openrouter/free`. No deployed Prisma Compute app or repository deployment manifest exists, so hosted environment configuration is not yet verified.

## Frontend to backend

The Next.js App Router application calls FastAPI through [`apps/web/src/lib/api/client.ts`](../../apps/web/src/lib/api/client.ts), which targets the same-origin Next.js proxy [`/api/proxy/*`](../../apps/web/src/app/api/proxy/[...path]/route.ts). On the server, the proxy reads `SERVER_API_KEY` (development default `http://localhost:8000`) and forwards HTTP requests and `letspeak_session` cookies to FastAPI without exposing the backend URL or credentials to the browser. Direct browser WebSocket connections (`/ws/matching`, `/ws/matches/*`, `/ws/rooms/*`) derive from `NEXT_PUBLIC_WS_URL` (development default `ws://localhost:8000`). The client parses FastAPI errors, supports standard fetch methods, and applies request timeouts.

Existing application API paths remain at their root locations for compatibility. New foundation endpoints use `/api/v1`: `GET /api/v1/health`, `GET /api/v1/assistant/status`, and authenticated `POST /api/v1/assistant/chat`. Legacy `GET /health` remains. The dashboard displays the result of the versioned health request and reports connection failures.

FastAPI keeps explicit allowed origins and credentials-based CORS. Development defaults allow localhost ports 3000 and 127.0.0.1:3000. Production requires explicit origins and secure session cookies; wildcard CORS is rejected.

## Backend to database

Feature services use a shared synchronous SQLAlchemy 2.0 session factory and psycopg 3 through `apps/api/app/db.py` and `apps/api/app/postgres.py`. `apps/api/app/models.py` maps all 13 persisted tables. Alembic owns schema changes; the initial revision refuses to collide with pre-existing application tables and refuses to downgrade populated tables. The one-time importer reads only the legacy SQLite source, checks foreign keys, preserves IDs and ordered selections, copies rows inside one PostgreSQL transaction, verifies counts, and keeps both the original source and a private archive. It uses the direct migration URL and is not used at runtime.

Set `LETSPEAK_DATABASE_URL` to the `pooled.db.prisma.io` host for application traffic. Runtime rejects direct-host URLs and requires `sslmode=require`. Set `LETSPEAK_DIRECT_DATABASE_URL` to `db.prisma.io` for Alembic and administrative work; migrations do not fall back to the pooled URL. Keep credentials only in ignored local environment files or a secret manager. Never place database URLs in `NEXT_PUBLIC_` variables. The API dev script loads `apps/api/.env`; its current URL uses the direct host and its direct migration variable is unset. Correct these local values after confirming URL identity and before running the API or Alembic.

The initial Alembic revision is `8f7c2f5a9e31`. It has only been rendered offline; it has not been applied to Prisma Postgres. The legacy SQLite source and data remain untouched until target catalog inspection is approved.

## Backend to AI provider

`apps/api/app/modules/assistant` separates the authenticated HTTP route, Pydantic contracts, service, prompt, and provider transport. The provider supports the OpenRouter provider name and its OpenAI-compatible chat completion protocol using `httpx`. The backend reads `AI_PROVIDER`, `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`, `AI_TIMEOUT_SECONDS`, and `AI_MAX_TOKENS`. Only HTTPS provider URLs are accepted, except localhost HTTP for development. Keys travel only in the backend's Authorization header and are not logged or returned. A real request through FastAPI returned a nonempty response using the local `openrouter/free` configuration; the response content and credentials were not logged.

The assistant requires the existing authenticated cookie. It accepts a bounded message and up to 20 user/assistant history entries, limits submitted history before provider calls, and returns an ephemeral conversation UUID; history is not persisted. Missing or invalid provider configuration produces a non-sensitive HTTP 503. Provider timeouts, HTTP failures, and malformed replies also produce HTTP 503. No scripted response is substituted. Text chat does not evaluate pronunciation, accent, or audio fluency.

## Messages

The Messages UI and API client exist, but the API client returns an explicit unavailable result and FastAPI has no messages router. A `direct_messages` table is represented in the schema; that does not make messaging functional. The capability flag remains false. There is no messages WebSocket or polling implementation in the current tree.

## Environment and development workflow

Root `.env.example` is a reference inventory; it is not automatically loaded by both apps. Copy `apps/web/.env.example` to `apps/web/.env.local` and `apps/api/.env.example` to `apps/api/.env`. Next.js loads its app-local environment file; the API `dev` script loads `apps/api/.env` using `uv run --env-file`. Examples contain placeholders only. Verify local pooled/direct URLs against the selected database separately from the chosen hosted API environment, which is not configured in this repository or Prisma Compute project.

Run both apps from the repository root with `pnpm dev`. Frontend is on port 3000; API is on port 8000 by default. Full prerequisites, environment setup, database checks, migrations, AI configuration, and test commands are in `docs/setup/development-setup.md`.

## Security and remaining constraints

- Auth is the existing PBKDF2 + opaque HTTP-only cookie session system, not JWT. JWT signing keys and access/refresh-token settings are not used.
- Do not trust a frontend-supplied user id; assistant identity comes from the cookie.
- CORS is allow-listed and credentials are enabled only for configured origins.
- SQL parameters are hidden from SQLAlchemy engine logging; SQL echo is disabled.
- API startup checks PostgreSQL connectivity and the migrated schema. Health does not perform a fresh database query on every request.
- Prisma workspace and target identity are verified; read-only catalog inspection still requires workspace approval. No remote query or migration has run. Do not import legacy data until the target catalog and runtime/direct URL identity have been checked.
- Rate limiting, durable assistant conversations, and provider-specific non-OpenAI-compatible protocols are outside this foundation slice.

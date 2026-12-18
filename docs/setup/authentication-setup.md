# Authentication & Production Setup Guide

## 1. Required Environment Variables

Configure frontend secrets in `apps/web/.env.local` (or Vercel frontend project settings) and backend secrets in `apps/api/.env` (or backend host secret manager). Never commit `.env` files or put private secrets in `NEXT_PUBLIC_*` variables.

### Shared Between `apps/web` and `apps/api`
- `BACKEND_TOKEN_SIGNING_KEY`: High-entropy random secret (at least 32 characters, e.g., `openssl rand -base64 48`). Must match identically between Next.js and FastAPI.
- `BACKEND_TOKEN_ISSUER`: `letspeak`
- `BACKEND_TOKEN_AUDIENCE`: `letspeak-api`
- `BACKEND_TOKEN_EXPIRE_SECONDS`: `300`

### Next.js (`apps/web`)
- `AUTH_SECRET`: Random secret used by Auth.js v5 (`openssl rand -base64 32`).
- `AUTH_URL`: Canonical app URL (e.g., `http://localhost:3000` locally, `https://your-domain.com` in production).
- `AUTH_GOOGLE_ID`: Google OAuth 2.0 Client ID.
- `AUTH_GOOGLE_SECRET`: Google OAuth 2.0 Client Secret.
- `SERVER_API_KEY`: Private FastAPI base URL (e.g., `http://localhost:8000` locally).
- `NEXT_PUBLIC_SITE_URL`: Canonical public URL used for `sitemap.xml`, `robots.txt`, and metadata.
- `NEXT_PUBLIC_WS_URL`: Public WebSocket origin for FastAPI (`ws://localhost:8000` locally, `wss://api.your-domain.com` in production).
- `TRUST_PROXY_HEADERS`: `true` on Vercel / reverse proxy deployments; `false` locally.

### FastAPI (`apps/api`)
- `SMTP_USER`: Gmail address used to authenticate with `smtp.gmail.com:465`.
- `SMTP_PASSWORD`: Gmail App Password for `SMTP_USER`.
- `AUTH_EMAIL_FROM`: Sender identity (e.g., `letspeak <your-address@gmail.com>`).
- `APP_ENV`: `development` or `production`.
- `DEBUG`: `false` in production.
- `LETSPEAK_COOKIE_SECURE`: `1` in production (HTTPS), `0` locally.
- `LETSPEAK_CORS_ORIGINS`: Comma-separated allowed browser origins (no `*`).
- `LETSPEAK_DATABASE_URL`: Prisma Postgres pooled connection string (`pooled.db.prisma.io`, `?sslmode=require`).
- `LETSPEAK_DIRECT_DATABASE_URL`: Prisma Postgres direct connection string (`db.prisma.io`, `?sslmode=require`) for Alembic.
- `RATE_LIMIT_BACKEND`: `postgres` (required in production).
- `AI_PROVIDER`, `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`, `AI_MAX_TOKENS`, `AI_TIMEOUT_SECONDS`, `AI_DAILY_REQUEST_LIMIT`, `AI_DAILY_TOKEN_LIMIT`, `AI_MAX_CONCURRENT_REQUESTS`.

## 2. Gmail SMTP Setup (Passwordless Email)

1. Enable 2-Step Verification on the Google/Gmail sender account.
2. Generate a **Gmail App Password** under Google Account Security settings.
3. Configure `SMTP_USER`, `SMTP_PASSWORD`, and `AUTH_EMAIL_FROM` in `apps/api/.env` (and your backend deployment environment).
4. Ensure `BACKEND_TOKEN_SIGNING_KEY` and `SERVER_API_KEY` match between `apps/web` and `apps/api` so Next.js Auth.js can call `POST /internal/send-magic-link`.

## 3. Google OAuth Setup

1. Open Google Cloud Console -> **APIs & Services -> OAuth consent screen** and configure the app name (`letspeak`), support email, and scopes (`openid`, `email`, `profile`).
2. Go to **Credentials -> Create Credentials -> OAuth client ID -> Web application**.
3. Add **Authorized JavaScript origins**:
   - Local: `http://localhost:3000`
   - Production: `https://your-domain.com`
4. Add **Authorized redirect URIs**:
   - Local: `http://localhost:3000/api/auth/callback/google`
   - Production: `https://your-domain.com/api/auth/callback/google`
5. Copy the Client ID and Client Secret into `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`.

## 4. Database Migrations & Local Verification

1. Apply database migrations from `apps/api`:
   ```bash
   cd apps/api
   uv run --env-file .env alembic upgrade head
   ```
2. Start FastAPI and Next.js locally from the repo root:
   ```bash
   pnpm dev
   ```
3. Run backend tests (unit + isolated PostgreSQL schema E2E):
   ```bash
   cd apps/api
   uv run --env-file .env python -m unittest discover -s tests -v
   LETSPEAK_RUN_DB_TESTS=1 uv run --env-file .env python -m unittest discover -s tests -v
   ```
4. Run frontend checks:
   ```bash
   pnpm --filter @letspeak/web typecheck
   pnpm --filter @letspeak/web lint
   pnpm --filter @letspeak/web build
   ```

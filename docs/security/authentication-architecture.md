# Authentication & Session Architecture

## 1. Overview

`letspeak` uses **Auth.js v5 (`next-auth@5.0.0-beta.32`)** in the Next.js App Router for passwordless authentication (SMTP magic links delegated through FastAPI and Google OAuth) paired with **short-lived, HMAC-SHA256 signed service JWTs** for independent verification by the FastAPI backend.

No passwords are collected, transmitted, or stored for user accounts (`users.password_hash` is nullable for historical compatibility and no password signup/login endpoints remain active).

## 2. Authentication Methods

### A. Passwordless Email via FastAPI SMTP (`POST /internal/send-magic-link`)
- Configured in [`apps/web/src/auth.ts`](../../apps/web/src/auth.ts) using an Edge-compatible custom HTTP `email` provider (`type: "email"`, no `nodemailer` dependency in Next.js) that delegates email delivery to [`apps/api/app/routers/internal_email.py`](../../apps/api/app/routers/internal_email.py).
- **Internal dispatch security**: `sendVerificationRequest` POSTs `{ to, url }` to `${SERVER_API_KEY}/internal/send-magic-link` with header `x-internal-secret: BACKEND_TOKEN_SIGNING_KEY`; FastAPI validates it in constant time (`hmac.compare_digest`) and dispatches plain-text + HTML emails over `smtplib.SMTP_SSL("smtp.gmail.com", 465)` inside `asyncio.to_thread`.
- **Token lifecycle**:
  - `maxAge` is set to **15 minutes** (`15 * 60` seconds).
  - Auth.js hashes the verification token before passing it to the adapter; FastAPI hashes it again with SHA-256 (`verification_tokens.token_hash`) before storage in PostgreSQL.
  - Consumption uses an atomic `DELETE ... RETURNING` transaction (`POST /internal/auth/verification-tokens/use`) so every magic link is strictly **single-use** and immune to replay attacks.
  - Requests are rate-limited in PostgreSQL (`5 / 15m` per IP and `3 / 15m` per normalized email) before dispatching the magic link.
  - If FastAPI returns a non-2xx status (e.g., `503` unconfigured SMTP or `502` delivery error), `sendVerificationRequest` throws an explicit error so Auth.js aborts without showing a false confirmation.

### B. Google OAuth
- Configured in [`apps/web/src/auth.ts`](../../apps/web/src/auth.ts) using `next-auth/providers/google` with OAuth state and PKCE validation handled by Auth.js.
- Only enabled when both `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` are configured.
- In `callbacks.signIn`, Google logins require `profile.email_verified === true`.
- Identity resolution calls FastAPI `POST /internal/auth/oauth/resolve`, which:
  1. Looks up `(provider, provider_account_id)` in `oauth_accounts`.
  2. If unlinked, checks `users` by normalized `email`; because Google verified the email, safely links the Google account to the existing user row without creating duplicate users.
  3. Otherwise creates a single new row in `users` (`onboarding_completed = false`) and links `oauth_accounts`.

## 3. Unified PostgreSQL User Identity (No Duplicate Systems)

PostgreSQL owned by FastAPI (`apps/api/app/models.py`, Alembic revision `a4c9e2d1b708`) remains the single source of truth:
- `users`: canonical integer `id`, `full_name`, `email` (unique), `email_verified_at`, `avatar_url`, `onboarding_completed`, `created_at`, `updated_at`.
- `oauth_accounts`: links external OAuth `(provider, provider_account_id)` to `users.id`.
- `verification_tokens`: single-use hashed magic-link tokens.

[`apps/web/src/lib/server/auth-adapter.ts`](../../apps/web/src/lib/server/auth-adapter.ts) implements the Auth.js `Adapter` interface by calling FastAPI `/internal/auth/*` endpoints authenticated with a 60-second internal HS256 JWT (`aud="letspeak-internal-auth"`, `scope="internal_auth"`). Next.js `/api/proxy/[...path]` does not permit `"internal"` in `ALLOWED_PROXY_ROOTS`, so internal adapter routes cannot be reached from browsers.

## 4. Next.js <-> FastAPI Session & Token Integration

1. **Browser Session**: Auth.js stores an encrypted HTTP-only session cookie (`strategy: "jwt"`, 7-day `maxAge`, signed/encrypted with `AUTH_SECRET`) containing `userId`, `name`, `email`, and `onboardingCompleted`.
2. **HTTP API Proxy (`apps/web/src/app/api/proxy/[...path]/route.ts`)**:
   - Reads the server-side Auth.js session via `await auth()`.
   - When authenticated, mints a short-lived (`BACKEND_TOKEN_EXPIRE_SECONDS=300`) HS256 JWT in [`apps/web/src/lib/server/backend-token.ts`](../../apps/web/src/lib/server/backend-token.ts) with `sub=String(userId)`, `iss=BACKEND_TOKEN_ISSUER`, `aud=BACKEND_TOKEN_AUDIENCE`, `iat`, `exp` signed by `BACKEND_TOKEN_SIGNING_KEY`.
   - Attaches `Authorization: Bearer <token>` on the server-to-server request to FastAPI (`SERVER_API_KEY`). Signing keys never reach browser JavaScript.
3. **WebSocket Authentication (`apps/web/src/app/api/auth/ws-token/route.ts`)**:
   - Authenticated browsers fetch a 90-second short-lived token from `/api/auth/ws-token` immediately before opening `/ws/matching`, `/ws/matches/{match_id}`, or `/ws/rooms/{public_id}` so cross-origin WebSockets authenticate cleanly without relying on cross-origin cookies.
4. **FastAPI Verification (`apps/api/app/core/security.py`)**:
   - `verify_backend_token()` checks the 3-part JWT format, enforces `alg == "HS256"`, validates the HMAC-SHA256 signature with `hmac.compare_digest`, verifies `exp`, `iat`, `iss`, and `aud`, and loads the user from PostgreSQL `users` once per request (cached on `request.state`).

## 5. Route Protection & Onboarding

- [`apps/web/src/middleware.ts`](../../apps/web/src/middleware.ts) uses the Edge-safe [`auth.config.ts`](../../apps/web/src/auth.config.ts) to:
  - Redirect unauthenticated visitors on `/dashboard/*` and `/onboarding/*` to `/login?next=...`.
  - Redirect authenticated users with `onboardingCompleted === false` from `/dashboard/*` to `/onboarding`.
  - Redirect authenticated users with `onboardingCompleted === true` away from `/onboarding`, `/login`, and `/signup` to `/dashboard` (unless `/login?error=...` is displaying an auth error).
- `DashboardLayout` (`apps/web/src/app/dashboard/layout.tsx`) and `OnboardingPage` (`apps/web/src/app/onboarding/page.tsx`) re-verify `await auth()` on the server.
- FastAPI independently enforces `Depends(get_current_user)` on every protected endpoint and WebSocket channel.
- Open redirects are prevented in both `LoginForm`/`PasswordlessAuthForm` (`safeNextPath`) and Auth.js `callbacks.redirect`.

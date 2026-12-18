# Rate Limiting and AI Usage Protection

## 1. Distributed Storage Strategy

Rate-limit counters, AI concurrency leases, and daily AI token/request quotas are stored in the shared **PostgreSQL** database (`rate_limit_buckets`, `ai_concurrency_leases`, and `ai_usage_daily` tables created in Alembic revision `a4c9e2d1b708`).

- **Production / multi-worker default (`RATE_LIMIT_BACKEND=postgres`)**: Uses atomic PostgreSQL `INSERT ... ON CONFLICT (bucket_key) DO UPDATE ... RETURNING count, expires_at` queries. All FastAPI workers and serverless instances share the same counters without requiring a separate Redis instance.
- **Local development / unit test fallback (`RATE_LIMIT_BACKEND=memory`)**: Thread-safe in-memory counters for offline unit tests only. Startup explicitly rejects `RATE_LIMIT_BACKEND=memory` when `APP_ENV=production`.
- **Optional Redis (`REDIS_URL`)**: Reserved in `.env.example` for future dedicated cache/rate-limit offloading if traffic outgrows PostgreSQL bucket upserts.

## 2. Endpoint Rate-Limit Policies

Configured in [`apps/api/app/core/rate_limit.py`](../../apps/api/app/core/rate_limit.py):

| Policy | Endpoints | Limit | Window | Identity Key | Rationale |
|---|---|---:|---:|---|---|
| `general_read` | `GET /auth/me`, `GET /users/me/profile`, `GET /topics`, `GET /rooms`, `GET /rooms/{id}`, `GET /matching/status`, `GET /matching/matches/{id}`, `GET /sessions/progress`, `GET /api/v1/assistant/status` | 120 | 60s | Authenticated `user_id` (or client IP if unauthenticated) | Supports normal UI navigation and polling without permitting scraping bursts. |
| `general_write` | `PATCH /users/me/profile`, `POST /topics/random`, `POST /sessions/solo`, `POST /auth/logout`, room enter/start/spin/leave/end, match cancel/end/block | 30 | 60s | Authenticated `user_id` | Prevents rapid mutation spam while keeping interactive sessions responsive. |
| `auth_email_ip` | `POST /internal/auth/email/rate-check` (invoked before magic-link dispatch) | 5 | 900s (15m) | Client IP | Prevents automated email-bombing from a single IP. |
| `auth_email_addr` | `POST /internal/auth/email/rate-check` | 3 | 900s (15m) | Normalized email address | Protects individual recipient inboxes from repeated link requests. |
| `auth_verify_ip` | `POST /internal/auth/verification-tokens/use` | 15 | 900s (15m) | Client IP | Mitigates token verification brute-force attempts. |
| `account_create_ip` | `POST /internal/auth/users`, `POST /internal/auth/oauth/resolve` (new users only) | 5 | 3600s (1h) | Client IP | Slows automated account creation spam. |
| `ai_minute` | `POST /api/v1/assistant/chat` | 10 | 60s | Authenticated `user_id` | Prevents rapid burst abuse of upstream AI models. |
| `ai_hour` | `POST /api/v1/assistant/chat` | 60 | 3600s (1h) | Authenticated `user_id` | Caps sustained hourly assistant usage per user. |
| `matching_start` | `POST /matching/start` | 6 | 60s | Authenticated `user_id` | Prevents repeated queue creation/churn. |
| `room_create_short` | `POST /rooms` | 5 | 600s (10m) | Authenticated `user_id` | Prevents room creation floods. |
| `room_create_daily` | `POST /rooms` | 20 | 86400s (24h) | Authenticated `user_id` | Caps daily room creation per user. |
| `invite_validate` | `GET /rooms/invite/{token}`, `POST /rooms/invite/{token}/join` | 20 | 300s (5m) | Client IP / identity | Prevents brute-force invite token enumeration. |

## 3. Identity & Trusted Proxy Handling

- Authenticated endpoints always key rate limits by the verified server-resolved `user_id` (`sub` claim in the signed HS256 backend JWT or validated session). Client-supplied headers such as `X-User-Id` are never trusted.
- Unauthenticated and IP-scoped limits use `get_client_ip()` in `apps/api/app/core/rate_limit.py`.
- `X-Forwarded-For`, `X-Real-IP`, and `x-vercel-forwarded-for` are **ignored** unless `TRUST_PROXY_HEADERS=true` and (when `TRUSTED_PROXY_CIDRS` is set) the direct TCP peer IP belongs to a configured trusted proxy CIDR.

## 4. AI Provider Usage Protection

Implemented in [`apps/api/app/modules/assistant/usage.py`](../../apps/api/app/modules/assistant/usage.py), [`provider.py`](../../apps/api/app/modules/assistant/provider.py), and [`service.py`](../../apps/api/app/modules/assistant/service.py):

- **Per-user request limits**: `10 / min` and `60 / hour` via `rate_limit_dependency`.
- **Daily request quota**: `AI_DAILY_REQUEST_LIMIT` (default `150` requests/day UTC per user).
- **Daily token quota**: `AI_DAILY_TOKEN_LIMIT` (default `50,000` tokens/day UTC per user), pre-checked before calling the provider using `ceil(chars / 4)` and updated atomically after completion from the provider's `usage` payload (or conservative character estimate if `usage` is omitted).
- **Concurrency protection**: `AI_MAX_CONCURRENT_REQUESTS` (default `2` simultaneous requests per user) enforced via `ai_concurrency_leases` with a 90-second auto-expiry TTL and guaranteed release in `finally`.
- **Input & output caps**: `message` max `4,000` chars; `history` max `20` messages and `12,000` chars total; server-enforced `max_tokens = AI_MAX_TOKENS` (default `1000`, clamped `1..4000`) and `timeout = AI_TIMEOUT_SECONDS` (default `60`, clamped `1..120`).
- **Key isolation & error sanitization**: `AI_API_KEY` stays strictly in FastAPI environment variables (`field(repr=False)`), is never exposed via `NEXT_PUBLIC_*`, and upstream errors map to sanitized HTTP 503 messages.

## 5. HTTP 429 Response Format

All rate-limit rejections return HTTP `429 Too Many Requests` with:
- Headers: `Retry-After`, `X-RateLimit-Limit`, `X-RateLimit-Remaining: 0`, `X-RateLimit-Reset`
- Body:
  ```json
  {
    "detail": "Too many requests. Please wait before trying again.",
    "code": "rate_limit_exceeded",
    "retry_after": 42
  }
  ```

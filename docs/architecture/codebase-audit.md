# Codebase audit

Date: 2026-12-08. Status: analysis only. No application behavior was changed.

This audit is based on source inspection plus a Graphify code graph (`graphifyy` 0.9.128, `graphify extract . --code-only`, then `graphify cluster-only . --no-label`). Graph output lives in `graphify-out/` (769 nodes, 2032 edges, 27 communities, commit `ba36813`). The graph is an aid. Conclusions below were checked against the files named.

## Monorepo

| Path | Role |
|---|---|
| `apps/web` | Next.js 15.5 App Router, React 19, TypeScript, plain CSS. Package `@letspeak/web`. |
| `apps/api` | FastAPI app, package `letspeak-api`. Python `>=3.12`. Run with `uv`. |
| `packages/` | Declared in `pnpm-workspace.yaml`. The directory does not exist. |
| Root | pnpm 10.24.0, Turborepo 2. Scripts: `dev`, `build`, `lint`, `typecheck`. |

Frontend styling is hand-authored CSS (`apps/web/src/app/globals.css`, `apps/web/src/app/dashboard/dashboard.css`). Tailwind is not installed. Icons are local SVG components in `AppIcons.tsx`.

`apps/web` depends on `@designcodeio/threeui@1.2.0` for the Kage landing artwork. `Scene.tsx` and `Experience.tsx` exist, but `Experience` is commented out of `apps/web/src/app/page.tsx`, so the live homepage does not mount the Three.js frame.

`apps/web/package.json` also lists `grapify@^1.0.7`. Nothing in `apps/web/src` imports it. It is not Graphify (`graphifyy`). Treat it as an unused dependency.

## Frontend routes

| Route | Entry | What it does today |
|---|---|---|
| `/` | `app/page.tsx` | Marketing: nav, hero, problem, how-it-works with a **client-only preview wheel**, features, illustrative AI copy, FAQ, CTA, footer. Privacy and Terms are disabled “coming soon” text. |
| `/login`, `/signup` | auth pages + `LoginForm` / `SignupForm` | Real `POST /auth/login` and `POST /auth/signup`. httpOnly cookie. Redirects if `GET /auth/me` succeeds. Forgot-password is labelled unavailable. |
| `/dashboard` | `OverviewView` | Session-gated shell. Loads `GET /sessions/progress`. Recent conversations come from that history. Preferences summary is local. |
| `/dashboard/speak` | `SpeakMatchView` | Real matching: interests, proficiency, duration, `POST /matching/start`, wheel animation after the response, `/ws/matching`, then 1:1 WebRTC on `/ws/matches/{id}`. |
| `/dashboard/solo-practice` | `SoloPracticeWorkspace` | Camera/mic via `getUserMedia`. Topic from `POST /topics/random` with a local catalog fallback path. Pause/resume is a client timer. End calls `POST /sessions/solo`. AI feedback is an honest unavailable panel. |
| `/dashboard/rooms` | `RoomsDashboard` | `GET/POST /rooms`. Create dialog, invite copy. |
| `/dashboard/rooms/[roomId]` | `MeetingWorkspace` | Lobby, enter, creator start, shared spin via `POST /rooms/{id}/spin`, mesh WebRTC on `/ws/rooms/{id}`. |
| `/join/[token]` | `JoinRoomClient` | Preview `GET /rooms/invite/{token}`. Join requires auth; unauthenticated users are sent to login with a return path. |
| `/dashboard/assistant` | `ChatInterface` | UI is real. `sendAssistantPrompt` throws `ServiceUnavailableError`. No model call. |
| `/dashboard/messages` | `MessagesView` | UI is real. `fetchConversations` returns an empty unavailable payload. Send cannot deliver. |
| `/dashboard/progress` | `ProgressView` | Session counts, minutes, streak, weekly chart, and recent sessions from `GET /sessions/progress`. Vocabulary and feedback arrays are always empty. |
| `/dashboard/settings` | `SettingsView` | Profile, goals, interests, notification toggles, privacy toggles, theme. Save writes `localStorage` only. Email is read-only. Password change is labelled unavailable. |

Dashboard shell (`DashboardShell`) calls `GET /auth/me` before rendering children. Failure shows retry and a link to `/login`. Logout calls `POST /auth/logout`.

There is no separate onboarding route. First-run preferences are the settings page plus defaults in `lib/storage/preferences.ts`.

## Backend as it exists

Entry: `apps/api/app/main.py`. Lifespan calls `init_db()`. CORS origins come from `LETSPEAK_CORS_ORIGINS` (default localhost:3000). Allowed methods are `GET`, `POST`, and `OPTIONS` only.

Routers mounted today:

- `app/auth.py` — signup, login, me, logout. Also owns password hashing, cookie sessions, and `UserOut`.
- `app/routers/topics.py` — list wheel topics, pick a random topic.
- `app/routers/rooms.py` — room CRUD-style lifecycle plus `/ws/rooms/{public_id}`.
- `app/routers/matching.py` — queue, match, block, `/ws/matching`, `/ws/matches/{match_id}`.
- `app/routers/sessions.py` — record solo practice, aggregate progress. Schemas live in this file, not under `schemas/`.

Services: `topic_service.py` (in-memory catalog), `room_service.py`, `matching_service.py`.

Persistence: stdlib `sqlite3` in `app/db.py`. Path `LETSPEAK_DB_PATH` or `apps/api/data/letspeak.db` (gitignored). WAL, foreign keys, `BEGIN IMMEDIATE` for room capacity and matching. Schema is `CREATE TABLE IF NOT EXISTS` inside `init_db()`. There is no migration tool.

Python runtime dependencies in `pyproject.toml` are only FastAPI and `uvicorn[standard]`. Dev tools are Ruff and strict mypy. Tests are `unittest` in `apps/api/tests/test_api_e2e.py` and spawn uvicorn. Pytest is not a project dependency. `websockets` arrives via uvicorn.

### Tables that exist

`users`, `sessions` (auth cookies, not speaking sessions), `user_blocks`, `practice_rooms`, `room_participants`, `matching_queue`, `speaking_matches`, `solo_sessions`, `speaking_sessions`.

Topics are not rows. They are a Python catalog of nine categories.

### What is functional on the server

- Email/password accounts. PBKDF2-HMAC-SHA256, 600k iterations. Session token stored as SHA-256, 7-day expiry, httpOnly, SameSite=Lax. `LETSPEAK_COOKIE_SECURE=1` for production cookies. Login uses a dummy hash when the email is unknown.
- Topic listing and `secrets`-based selection.
- Solo session insert plus a `speaking_sessions` row. Progress aggregation (totals, streak, current week, last 10 sessions).
- Private rooms: `secrets.token_urlsafe` public id and invite token, lobby / active / ended, creator-only start and end, join capacity check of 4 inside a transaction, shared wheel rejected unless the room is `active` and the caller is `in_meeting`, one spin at a time via `wheel_spinning_until`.
- Matching: one queue row per user, 90-second expiry, no self-match (`user_id != ?`), overlap of interest categories required, blocks checked both directions, one active match short-circuits a new search, end writes a `speaking_sessions` row for both people.
- WebSockets authenticate with the same session cookie, check origin against CORS origins (missing Origin is allowed, for tests), and require room or match membership. Signaling messages: `ping`, `media_state`, `rtc_offer`, `rtc_answer`, `rtc_ice`.

### What is not on the server

- Profile update, proficiency, goals, interests, bio, notification preferences, privacy preferences.
- Password reset, email verification, password change, account deletion.
- AI assistant, transcription, speaking feedback, vocabulary.
- Direct messages and conversation threads.
- Notifications (email or push).
- Report flow. Block exists; there is no moderation queue.
- Rate limiting.
- Redis, PostgreSQL, LiveKit, TURN.

## Current integrations

| Integration | Where | Notes |
|---|---|---|
| SQLite | `app/db.py` | Single-file source of truth for accounts, rooms, matches, sessions. |
| Browser WebRTC | `useWebRTC.ts` | Mesh `RTCPeerConnection`. ICE servers are Google STUN only. No TURN. |
| FastAPI WebSockets | `app/websocket/room_events.py` | In-process dicts: `room_ws_manager`, `match_ws_manager`, `queue_ws_manager`. |
| `@designcodeio/threeui` | landing components | Not used by the dashboard. Homepage embed is currently not mounted. |
| None | assistant, messages | Capability flags are `false`. |

Environment examples: `apps/web/.env.example` documents `NEXT_PUBLIC_API_BASE_URL`. The API reads `LETSPEAK_DB_PATH`, `LETSPEAK_CORS_ORIGINS`, and `LETSPEAK_COOKIE_SECURE` with defaults in code. There is no `apps/api/.env.example`.

## Functional versus mock

| Surface | Status |
|---|---|
| Marketing page | Static content. How-it-works wheel is a local preview, not the matching wheel. |
| Auth screens | Functional against FastAPI. |
| Dashboard overview metrics and recent sessions | Functional when the API is up. Empty state when the user has no `speaking_sessions` rows. Fetch errors collapse to zeros. |
| Speak & Match | Functional against the API and WebSockets. Partner video depends on browser WebRTC, not a media server. |
| Solo Practice | Functional session save. Timer and pause are local. AI feedback is explicitly unavailable. |
| Practice Rooms and `/join/[token]` | Functional against the API. Video is the same mesh WebRTC path. |
| AI Assistant | Unfinished backend. UI refuses to invent replies. Suggested prompts and daily tips are static copy. |
| Messages | Unfinished backend. Empty unavailable state. |
| My Progress vocabulary and feedback | UI present, data always empty. Session stats are real. |
| Settings | Local only. The save message says account-wide sync is not connected. |
| Help & Support dialog | Static in-app help, not a ticket API. |

`apps/web/src/lib/api/capabilities.ts` is the switch: `auth`, `topics`, `rooms`, `solo`, `matching`, and `progress` are `true`. `aiFeedback`, `assistant`, `messages`, and `profileUpdate` are `false`.

The frontend still ships a full `TOPIC_CATALOG` in `lib/api/topics.ts` that mirrors `topic_service.py`. Landing preview, the initial solo topic, and `buildWheelTopics` use the client copy. Matching and room spins use the server copy. The two catalogs can drift.

## Graphify findings

Command path: `graphify` was not on `PATH`. Installed with `uv tool install graphifyy` (0.9.128) into the user tool directory. `graphify install` was **not** run, because it writes agent skill files. Extraction was code-only, so no model was called.

Communities that match the source:

- Community 1 — auth, cookie sessions, SQLite `connect`, health app wiring, solo/progress router.
- Community 2 — matching router, schemas, and service, including compatibility scoring.
- Community 4 — rooms router, room schemas, room service, `immediate_transaction`.
- Community 9 — `PeerChannelManager`, `MatchingSocketManager`, WebRTC message handler. This is cleanly separated from SQL.
- Community 10 / 12 / 22 — Speak & Match UI, meeting workspace, shared wheel. Wheel geometry (`polar`, `slicePath`) is duplicated across the marketing wheel, Speak & Match, and the shared room wheel.
- Community 7 — assistant and messages UI, isolated from the API.
- Community 11 — the unittest end-to-end file. It is not imported by the app.
- No import cycles.

God nodes are `UserOut` (49 edges), framework packages (`next`, `react`), `useDashboard()`, `connect()`, `apiRequest()`, `SpeakMatchView()`, and `MeetingWorkspace()`. `UserOut` is the real cross-module bridge: auth, rooms, and matching all depend on the type defined inside `auth.py`. That file is doing too many jobs (schemas, hashing, cookies, router, current-user dependency).

Cohesion scores are low (about 0.06–0.15) because Graphify clustered routes, icons, and pages together. That is a graph artifact of shared React and `UserOut`, not evidence of a single god router. The backend is already split by feature file. It is not split into Python packages.

Isolated symbol called out by the report: the `letspeak-api` project name in `pyproject.toml`. It has no code callers. That is expected.

`UserOut` “surprising” edges are inferred. Direct reads confirm they are real `Depends(get_current_user)` parameters, not false links.

## Risks and gaps

1. **In-process WebSockets.** Presence, match notifications, and SDP relay live in process memory. A second uvicorn worker, or a reload, drops sockets and cannot deliver `match_found` to a user connected to another process. SQLite remains the source of truth for membership and the selected topic; the socket layer is not.
2. **STUN-only mesh.** One-to-one and four-person calls use browser peer connections. Symmetric NAT will fail without TURN. Four-person mesh is the product cap, which is a reason not to build an SFU yet, and also a reason calls will be unreliable on some networks.
3. **Invite tokens are stored and returned in plaintext.** `practice_rooms.invite_token` is a unique column. List and detail responses include it for members, so any participant can share the link. Predictability is fine (`token_urlsafe(24)`). Storage and broad return are the issue.
4. **Client-trusted solo duration and topic strings.** `POST /sessions/solo` checks length bounds, not that `topic_id` exists in the catalog. A client can record an arbitrary label and duration.
5. **Matching concurrency.** Queue writes use `BEGIN IMMEDIATE` and `user_id` is unique, which prevents two tickets per user. Two people starting together can still interleave: the later transaction’s `ON CONFLICT` upsert sets that user’s queue row back to `searching` after the earlier transaction marked it `matched`. Status reads prefer the active `speaking_matches` row, so the UI can still look correct while the queue row is stale.
6. **Disconnect cancels search.** Closing `/ws/matching` calls `cancel_matching`. A brief network drop abandons the queue.
7. **Blocking ends a match without writing `speaking_sessions`.** `end_match` records history. `block_user` only flips the match to `ended`.
8. **Preferences do not travel.** Proficiency sent to matching is whatever the browser has in `localStorage`. A second device does not see goals, interests, or the display-name override. The account `full_name` is not updated when settings save a different name.
9. **No schema migrations.** New tables can be added with `CREATE TABLE IF NOT EXISTS`. Changing an existing table cannot.
10. **Security baseline still thin for a stranger-matching product.** No rate limit on signup, login, matching, or room create. No email verification. WebSocket accepts a missing `Origin`. CORS does not allow `PATCH`/`PUT`/`DELETE`, which will matter when profile updates are added. Room and match authorization is enforced server-side, which is the right baseline.
11. **Duplicate topic catalogs and duplicate wheel rendering.** Drift risk, called out above.
12. **`notified_partner_id` is on the HTTP response model.** The starter learns who was notified. Low sensitivity (it is the partner they are about to meet) but it is an internal field leaking through `MatchingStateOut`.

## GSD and review tools

`.gsd/` and `.agents/skills/planner` exist as templates and a planner skill. There is no active GSD phase or `PLAN.md` for this product. This audit did not create executable GSD plans and did not run the executor.

CodeRabbit was not run. This task did not change application logic.

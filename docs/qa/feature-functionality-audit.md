# letspeak — Focused Feature Functionality Audit

**Date:** 2026-12-13  
**Scope:** Practice Rooms, Solo Practice, Speak & Match (Read-Only Audit)  
**Repository HEAD:** `87fce68` (`main`)

---

## Audit Environment & Constraints

- **Tools & Graph Consulted:**
  - Inspected `AGENTS.md`, `progress.md`, `docs/architecture/codebase-audit.md`, `docs/architecture/ui-to-backend-map.md`, and `graphify-out/GRAPH_REPORT.md` before reading source files directly. (`graphify` CLI is not on `PATH` in this environment, so `graphify-out/GRAPH_REPORT.md` was used alongside direct source inspection.)
- **Environment & Infrastructure State:**
  - `.env`, `.env.local`, `apps/api/.env`, `apps/web/.env`, and `apps/web/.env.local` do **not** exist in the workspace.
  - `apps/api/app/postgres.py` enforces Prisma Postgres hostnames (`pooled.db.prisma.io` for runtime, `db.prisma.io` for migrations) and `sslmode=require`, and `apps/api/app/main.py` calls `verify_database()` on startup. Without `LETSPEAK_DATABASE_URL` and `LETSPEAK_DIRECT_DATABASE_URL`, the FastAPI server and PostgreSQL E2E suite (`LetspeakApiTests` in `apps/api/tests/test_api_e2e.py`) cannot start or run.
  - No `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, or TURN server credentials are configured or consumed by the codebase; `.env.example` lists LiveKit as an unimplemented optional integration. Real-time audio/video relies on raw browser mesh WebRTC (`RTCPeerConnection`) with a single hardcoded STUN server (`stun:stun.l.google.com:19302`) and FastAPI in-memory WebSocket signaling.
- **Checks Executed During Audit:**
  - `pnpm --filter @letspeak/web typecheck` -> PASS
  - `pnpm --filter @letspeak/web lint` -> PASS
  - `pnpm --filter @letspeak/web build` -> PASS
  - `apps/api/.venv/bin/python -m unittest discover -s tests -v` (after `uv sync --frozen` into gitignored `.venv`) -> 12 unit tests PASS, `LetspeakApiTests` (DB E2E) SKIPPED (`LETSPEAK_RUN_DB_TESTS=1` unset / Prisma DB credentials absent)
  - `apps/api/.venv/bin/ruff check .` -> PASS
  - `apps/api/.venv/bin/mypy app` -> PASS (32 source files)
  - Live multi-user browser flows against FastAPI + PostgreSQL -> **BLOCKED** (missing Prisma Postgres environment/credentials; additionally, real multi-user WebRTC media cannot be verified without a running backend and signaling channel, and code inspection uncovered a critical WebRTC media-stream assembly defect).

---

## 1. Feature 1 — Practice Rooms Audit

**Overall Status:** `PARTIAL` (Core room CRUD, atomic capacity 4, and server-side spin logic are implemented, but live verification is `BLOCKED` by missing DB credentials, WebRTC remote audio/video assembly is broken in `useWebRTC.ts`, lobby users leak into active call grids, and WebSocket auth/hosting breaks cross-origin or on Vercel.)

### Feature Checklist

| Requirement | Status | Verification Basis & Notes |
|---|---|---|
| Create private practice room | Implemented (DB E2E blocked) | `CreateRoomDialog.tsx` -> `POST /rooms` -> `room_service.create_room` |
| Unique room identifier (`public_id`) & invite token | Implemented | `secrets.token_urlsafe(9)` and `secrets.token_urlsafe(24)` in `room_service.py:95-96` |
| Creator registered as first participant (`lobby`) | Implemented | `room_service.py:119-123` |
| Copy/share invite link | Implemented | `RoomsDashboard.tsx`, `InviteFriends.tsx`, `MeetingControls.tsx` |
| Open link & join (`/join/[token]`) | Implemented (DB E2E blocked) | `JoinRoomClient.tsx` -> `GET /rooms/invite/{token}`, login/signup `?next=` redirect, `POST /rooms/invite/{token}/join` |
| Invalid & expired invitations rejected | Implemented | `404` on unknown token (`room_service.py:171,212`), `410` on ended or >24h expired (`room_service.py:29-33`) |
| Max capacity 4 enforced on backend & 5th rejected | Implemented (DB E2E blocked) | `MAX_ROOM_PARTICIPANTS = 4`, DB check constraint `ck_practice_rooms_capacity`, `immediate_transaction()` advisory lock, `409` on `active_count >= 4` (`room_service.py:224-235`) |
| Duplicate joining handled safely | Implemented | `room_service.py:216-251` returns existing detail if active, reactivates if `left` |
| Unauthorized users blocked from room data & WS | Implemented | `_require_room_member` (`403`), `is_room_member` (`4403` WS close) |
| Lobby state & explicit cam/mic permissions | Partial | `RoomLobby.tsx` + `CameraPreview.tsx` require explicit click; however `useWebRTC` connects in lobby before `inMeeting` |
| Join meeting (`enter`) & Creator-only `start` | Implemented | `POST /rooms/{id}/enter`, `POST /rooms/{id}/start` (`403` for non-creator) |
| Shared topic wheel locked before start, unlocked after | Implemented | `room_service.py:345-354` (`409`/`403`) + `SharedTopicWheel.tsx:159-177` |
| Backend chooses topic & broadcasts same topic | Implemented (DB E2E blocked) | `spin_shared_wheel` uses `secrets.choice` + `room_ws_manager.broadcast("wheel_spin_started")` |
| Concurrent spins prevented | Implemented | `wheel_spinning_until` guarded inside `immediate_transaction()` (`room_service.py:356-363`) |
| Refresh/reconnect topic & wheel consistency | Partial / Buggy | `_build_room_detail` resets `wheel_topics` to defaults; refreshing mid-spin reveals `selected_topic` early |
| Disconnect / reconnect / leave / empty rooms | Partial / Buggy | Tab-close does not free capacity (`room_participants.status` stays active); empty rooms stay open |
| End room & save history | Partial / Buggy | Creator `end_room` works, but logs history for users who had already `left` |
| Video & audio (WebRTC / LiveKit) | Fail / Incomplete | No LiveKit or TURN configured; `useWebRTC.ts` drops remote audio or video track in `ontrack` |

### Backend Findings
- `apps/api/app/services/room_service.py` implements atomic transactions (`immediate_transaction()` using `pg_advisory_xact_lock`), unpredictable `public_id` and `invite_token`, 24-hour expiration, creator-only `start_meeting` / `end_room`, server-side topic selection, and 4-participant capacity enforcement.
- `_build_room_detail` (`room_service.py:63`) always constructs `wheel_topics` using `get_wheel_topics(None, limit=8)` (Technology/Entertainment/Travel) instead of storing or returning the categories used for the active/last spin.
- `end_room` (`room_service.py:437-463`) queries `room_participants WHERE rp.room_id = ?` without excluding `status = 'left'`, awarding full room duration in `speaking_sessions` to participants who left early.
- `leave_room` (`room_service.py:398-410`) does not auto-close or transfer host when the room becomes empty or the creator leaves without ending.
- `room_websocket` (`apps/api/app/routers/rooms.py:202-203`) cleans up only the in-memory `room_ws_manager`; dropping a browser tab leaves the DB participant row in `'lobby'` or `'in_meeting'`.
- `invite_token` is stored in plaintext and included in `RoomDetailOut` and `RoomSummaryOut` for all participants.

### Frontend Findings
- `MeetingWorkspace.tsx:124` enables `useWebRTC` while `!inMeeting` (in the lobby), causing lobby users to open peer connections and appear as phantom video tiles inside active meetings.
- `MeetingWorkspace.tsx:316` displays `"Live"` whenever the signaling WebSocket is open (`rtc.connectionState === "connected"`), even if WebRTC peer connections failed.
- `MeetingWorkspace.tsx:140` assigns `enterPracticeMeeting` errors to `loadError`, replacing the entire workspace with "Room unavailable".
- `RoomsDashboard.tsx:28-34` lacks `.catch()` on `listPracticeRooms()`, silently showing an empty state on API failure.
- `RoomLobby.tsx:70-83` + `useMediaPreview.ts:135-181`: clicking "Turn camera on/off" or "Mute/Unmute mic" when `stream === null` invokes `enableMedia({ video: true, audio: true })`, requesting both devices unexpectedly.

### Persistence Findings
- Schema (`models.py:134-182`, Alembic `8f7c2f5a9e31`) matches queries in `room_service.py` cleanly (all columns are `Integer` or `Text`; no boolean mismatch).
- Live PostgreSQL persistence could not be executed because Prisma Postgres env vars are absent.

### Realtime Findings
- `room_ws_manager` (`room_events.py`) lives in process memory (`dict`), which cannot scale across multiple uvicorn workers and cannot run on serverless `@vercel/python` (`apps/api/vercel.json`).
- WebSockets connect directly to `WS_BASE_URL` (`config.ts:2-6`), bypassing `/api/proxy/*`; any origin mismatch between frontend and API prevents the httpOnly `letspeak_session` cookie from authenticating the WebSocket (`4401`).
- `useWebRTC.ts:111-123` + `161-176` has a critical WebRTC media-stream bug: transceivers are created without a `MediaStream` (`addTransceiver` + `replaceTrack`), so remote `event.streams` is empty and `ontrack` drops either the audio or video track. No TURN server is configured (STUN only).

### Test Results
- `test_rooms_capacity_invites_and_shared_wheel` in `apps/api/tests/test_api_e2e.py` was **SKIPPED** (requires `LETSPEAK_RUN_DB_TESTS=1` and Prisma Postgres URLs).
- `pnpm --filter @letspeak/web typecheck`, `lint`, `build`: **PASS**.

### Bugs Found (Practice Rooms)

1. **[HIGH] WebRTC `addTransceiver` / `ontrack` drops remote audio or video track**
   - **Feature:** Practice Rooms (and Speak & Match)
   - **File & Line:** `apps/web/src/lib/hooks/useWebRTC.ts:111-123`, `161-176`
   - **Reproduction:** Connect two browsers in a room with camera and microphone active.
   - **Expected:** Remote `ParticipantTile` receives a `MediaStream` containing both live audio and live video tracks.
   - **Actual:** `pc.addTransceiver("audio" | "video")` is called without `streams`, and `sender.replaceTrack(...)` does not populate `event.streams` on the remote peer. On the receiver, `event.streams` is `[]`, so the first `ontrack` creates `new MediaStream([track1])` and the second `ontrack` checks `inboundStream ?? current.stream ?? new MediaStream([track2])`, retaining `current.stream` (or overwriting it) and dropping the second track. Additionally, when stopping screen share with no camera track, `replaceTrack(null)` is never called (`if (activeVideo && ...)`).
   - **Root Cause:** Using `addTransceiver` + `replaceTrack` without passing/associating a `MediaStream`, combined with `ontrack` not calling `current.stream.addTrack(event.track)`.
   - **Recommended Fix:** Maintain a single persistent local `MediaStream` (or pass `[stream]` to `addTransceiver`/`setStreams`), update `ontrack` to clone/mutate a per-peer `MediaStream` with `addTrack(event.track)` when `event.streams[0]` is absent, and call `replaceTrack(null)` when a track is removed.

2. **[HIGH] Direct cross-origin WebSocket URL breaks cookie authentication & serverless deployment**
   - **Feature:** Practice Rooms (and Speak & Match)
   - **File & Line:** `apps/web/src/lib/api/config.ts:2-6`, `apps/web/src/app/api/proxy/[...path]/route.ts:11-89`, `apps/api/app/core/security.py:68-77`, `apps/api/vercel.json:1-15`
   - **Reproduction:** Open web app via `http://127.0.0.1:3000` (with default `NEXT_PUBLIC_WS_URL=ws://localhost:8000`) or deploy web on Vercel and API separately.
   - **Expected:** WebSocket endpoints `/ws/rooms/{id}`, `/ws/matching`, `/ws/matches/{id}` authenticate the user and maintain stateful connections.
   - **Actual:** HTTP auth sets `letspeak_session` on the Next.js proxy origin (`SameSite=Lax`), so cross-origin `WebSocket` connections to `WS_BASE_URL` do not carry the cookie and close with `4401`. Also `apps/api/vercel.json` targets `@vercel/python` serverless functions, which do not support long-lived stateful WebSockets or in-memory `PeerChannelManager`.
   - **Root Cause:** Architectural split between proxied HTTP cookies and direct unproxied WebSockets + in-process memory managers.
   - **Recommended Fix:** Mint short-lived signed WebSocket auth tokens via an authenticated HTTP endpoint (passed on WS connect) and host the WebSocket/FastAPI service on a persistent stateful runtime (not Vercel serverless).

3. **[MEDIUM] Lobby participants trigger WebRTC connections and appear in active call video grid**
   - **Feature:** Practice Rooms
   - **File & Line:** `apps/web/src/components/rooms/MeetingWorkspace.tsx:122-131`, `290-302`
   - **Reproduction:** User A enters a meeting (`inMeeting = true`). User B opens `/dashboard/rooms/{id}` and stays in `RoomLobby` without clicking "Join Meeting".
   - **Expected:** User B remains in the lobby until clicking "Join Meeting"; User A's video grid shows only participants who entered the meeting.
   - **Actual:** `MeetingWorkspace` passes `enabled: Boolean(user && room && room.status !== "ended")`, so User B opens `/ws/rooms/{id}` while in the lobby, emitting `peer_joined` and rendering an empty/connecting tile on User A's grid.
   - **Root Cause:** `useWebRTC` is enabled regardless of `inMeeting`.
   - **Recommended Fix:** Gate WebRTC peer creation / `peer_joined` tile rendering on `in_meeting` status (or split room-event WS from active-call WebRTC signaling).

4. **[MEDIUM] Refreshing or reconnecting produces inconsistent Shared Topic Wheel state**
   - **Feature:** Practice Rooms
   - **File & Line:** `apps/api/app/services/room_service.py:63`, `373-387`; `apps/web/src/components/rooms/SharedTopicWheel.tsx:71-81`
   - **Reproduction:** Spin the wheel with custom categories (e.g., `["Science"]`), then refresh the browser during or after the spin.
   - **Expected:** After refresh, the wheel displays the active spin's slices/categories (or active spin state if mid-spin) matching `selected_topic`.
   - **Actual:** `_build_room_detail` always returns `get_wheel_topics(None, limit=8)` (Technology/Entertainment/Travel), so the wheel slices disagree with `selected_topic` (`Science`), and refreshing mid-spin immediately reveals `selected_topic` as completed.
   - **Root Cause:** `practice_rooms` does not persist the spin's category filter / slice list, and `SharedTopicWheel` ignores `wheel_spinning_until`.
   - **Recommended Fix:** Persist spin categories (or wheel topic IDs) on `practice_rooms` and respect `wheel_spinning_until` on snapshot load.

5. **[MEDIUM] Disconnected users never free room capacity; empty rooms remain stuck**
   - **Feature:** Practice Rooms
   - **File & Line:** `apps/api/app/routers/rooms.py:200-203`, `apps/api/app/services/room_service.py:398-410`
   - **Reproduction:** 4 users join a room; 1 guest closes their browser tab without clicking "Leave". Or all users including creator click "Leave".
   - **Expected:** Disconnected/abandoned slots eventually clear or become reclaimable, and empty rooms close cleanly.
   - **Actual:** `room_participants.status` stays `'in_meeting'`/`'lobby'` for up to 24 hours, blocking new users from joining; if the creator leaves via `/leave`, no remaining user can end the room.
   - **Root Cause:** WebSocket disconnect only removes the socket from `room_ws_manager`; `leave_room` has no empty-room or host-transfer logic.
   - **Recommended Fix:** Handle disconnect grace periods or explicit host-leave/empty-room cleanup.

6. **[MEDIUM] UI displays "Live" based on WebSocket signaling rather than WebRTC media connectivity**
   - **Feature:** Practice Rooms
   - **File & Line:** `apps/web/src/components/rooms/MeetingWorkspace.tsx:315-317`
   - **Reproduction:** Connect to `/ws/rooms/{id}` while peer-to-peer ICE fails (e.g., symmetric NAT without TURN).
   - **Expected:** Honest status distinguishing signaling readiness vs active peer media connection.
   - **Actual:** Topbar pill displays `"Live"` whenever the WebSocket is open.
   - **Root Cause:** `rtc.connectionState` tracks WebSocket state, not `RTCPeerConnection.connectionState`.
   - **Recommended Fix:** Label `"Signaling connected"` or surface peer ICE/media connection state accurately.

7. **[MEDIUM] Failed `enterPracticeMeeting` replaces lobby with "Room unavailable" screen**
   - **Feature:** Practice Rooms
   - **File & Line:** `apps/web/src/components/rooms/MeetingWorkspace.tsx:133-144`, `201-218`
   - **Reproduction:** Click "Join Meeting" when `/rooms/{id}/enter` returns a transient 5xx or 409/410.
   - **Expected:** Inline error banner in the lobby with retry option.
   - **Actual:** Sets `loadError`, hiding the entire lobby.
   - **Root Cause:** Reuses `loadError` instead of a dedicated `enterError` state.
   - **Recommended Fix:** Store join error separately and render inline in `RoomLobby`.

8. **[LOW] `RoomsDashboard` ignores API load failures and `end_room` credits users who left early**
   - **Feature:** Practice Rooms
   - **File & Line:** `apps/web/src/components/rooms/RoomsDashboard.tsx:26-38`, `apps/api/app/services/room_service.py:437-443`
   - **Root Cause:** Missing `.catch()` on `listPracticeRooms()`; `end_room` queries all `room_participants` without filtering `status != 'left'`.
   - **Recommended Fix:** Add error UI in `RoomsDashboard`; filter `end_room` history to participants who entered (`status = 'in_meeting'` or tracked participation).

---

## 2. Feature 2 — Solo Practice Audit

**Overall Status:** `FAIL` (UI controls, camera/mic permissions, track cleanup, and honest AI-feedback-unavailable copy work properly, **but** saving a completed Solo Practice session to PostgreSQL crashes on `DatatypeMismatch` because `sessions.py` inserts integers `1`/`0` into native PostgreSQL `BOOLEAN` columns, and AI feedback/audio analysis is unimplemented.)

### Feature Checklist

| Requirement | Status | Verification Basis & Notes |
|---|---|---|
| Open Solo Practice & select/generate topic | Partial | Initial topic is client-side (`buildWheelTopics`); "New topic" calls `POST /topics/random` (missing `.catch()`) |
| Start, Pause, Resume, End session & Timer | Implemented | `SoloPracticeWorkspace.tsx` + `SoloPracticeControls.tsx` (`phase`: `ready` -> `active` -> `paused`) |
| Explicit camera & microphone permissions | Implemented | `CameraPreview.tsx` triggers `getUserMedia` only on explicit button click |
| Permission denial & missing device handling | Implemented | `useMediaPreview.ts` handles `NotAllowedError`, `NotFoundError` (audio fallback), `NotReadableError` |
| Camera preview, mic toggle, cam toggle | Implemented | `CameraPreview.tsx` + `SoloPracticeControls.tsx` |
| Media tracks stop on session end or exit | Implemented | `media.stopAll()` in `handleEnd()` and unmount `useEffect` in `useMediaPreview.ts:49-56` |
| Duplicate session creation prevented | Implemented | `saving` guard + disabled End button (`SoloPracticeWorkspace.tsx:83`, `SoloPracticeControls.tsx:113`) |
| AI feedback (recording, transcription, analysis) | Not Implemented (Honest UI) | No audio recording, transcription, or analysis pipeline; `aiFeedback: false`; no fake scores shown |
| Save session history & persist after refresh | **FAIL** | `POST /sessions/solo` passes `1`/`0` ints into PostgreSQL `BOOLEAN` columns `used_camera`/`used_mic`, failing on PostgreSQL (`DatatypeMismatch`) |
| User ownership & canonical topic integrity | Implemented | `current_user.id` from cookie session; `get_topic_by_id` validates topic server-side (`sessions.py:66-68`) |

### Backend Findings
- `apps/api/app/routers/sessions.py:84-85` passes `1 if payload.used_camera else 0` and `1 if payload.used_mic else 0` into `solo_sessions` (`used_camera`, `used_mic`). In `apps/api/app/models.py:248-253` and Alembic `8f7c2f5a9e31_initial_postgres_schema.py:124-125`, both columns are native PostgreSQL **`BOOLEAN`** (`sa.Boolean()`). On PostgreSQL (`psycopg`), binding Python `int` to a `BOOLEAN` column raises `DatatypeMismatch` (HTTP 500), breaking Solo session persistence and `speaking_sessions` logging.
- `record_solo_session` trusts client-supplied `duration_seconds` (`1..7200`) rather than measuring server start/end timestamps (acceptable for client-paused solo timer, worth noting).
- `get_progress` (`sessions.py:115-184`) correctly aggregates `speaking_sessions` filtered by `current_user.id`.
- There is no audio upload, speech-to-text, or pronunciation/fluency evaluation pipeline anywhere in `apps/api`.

### Frontend Findings
- `SoloPracticeWorkspace.tsx` cleanly separates studio, controls, topic selector, and summary, and never activates camera/mic without user action.
- `SoloSessionSummary.tsx:65-72` honestly communicates that AI feedback is not connected (no fabricated grades or tips).
- `SoloPracticeWorkspace.tsx:62-71` (`handleGenerateTopic`) has no `catch` handler; if `POST /topics/random` fails, an unhandled promise rejection occurs and no inline error is shown.
- `SoloPracticeWorkspace.tsx:43-45` uses `setInterval(..., 1000)` which can drift if the browser throttles background tabs.
- Refreshing or navigating away mid-session stops media tracks cleanly, and abandons the unsaved session without persisting partial history.

### Persistence Findings
- **Broken on PostgreSQL** due to `sessions.py:84-85` inserting `1`/`0` into `BOOLEAN` columns `solo_sessions.used_camera` and `solo_sessions.used_mic`.
- `speaking_sessions` insert (`sessions.py:90-103`) sits in the same `immediate_transaction()` after `solo_sessions`, so when `solo_sessions` fails, nothing is saved to `speaking_sessions` or `/sessions/progress`.

### Realtime Findings
- Not applicable (Solo Practice is intentionally single-user, non-realtime).

### Test Results
- `test_solo_session_and_progress` in `apps/api/tests/test_api_e2e.py` was **SKIPPED** (missing Prisma Postgres env). Static schema-to-query audit proves `test_solo_session_and_progress` will fail with HTTP 500 when run against PostgreSQL.
- Frontend typecheck, lint, and Next.js build: **PASS**.

### Bugs Found (Solo Practice)

1. **[HIGH] Solo session persistence fails on PostgreSQL due to integer-to-boolean type mismatch**
   - **Feature:** Solo Practice
   - **File & Line:** `apps/api/app/routers/sessions.py:84-85`, `apps/api/app/models.py:248-253`, `apps/api/alembic/versions/8f7c2f5a9e31_initial_postgres_schema.py:124-125`
   - **Reproduction:** Call `POST /sessions/solo` (or click "End Session" in Solo Practice) against the PostgreSQL schema.
   - **Expected:** Row inserted into `solo_sessions` and `speaking_sessions`, returning HTTP `201`.
   - **Actual:** `psycopg` raises `DatatypeMismatch: column "used_camera" is of type boolean but expression is of type integer`, failing with HTTP `500` and rolling back both inserts.
   - **Root Cause:** Leftover SQLite integer boolean literals (`1`/`0`) were not converted to Python `bool` (`payload.used_camera`, `payload.used_mic`) during the PostgreSQL cutover.
   - **Recommended Fix:** Pass `payload.used_camera` and `payload.used_mic` directly as booleans in `sessions.py:84-85`.

2. **[MEDIUM] AI speaking feedback (audio capture, transcription, analysis) is not implemented**
   - **Feature:** Solo Practice
   - **File & Line:** `apps/web/src/lib/api/capabilities.ts:16`, `apps/web/src/components/solo/SoloSessionSummary.tsx:65-72`
   - **Expected / Gap:** Real audio recording/transcription/pronunciation & fluency analysis if AI feedback is expected. Currently explicitly marked unavailable (`aiFeedback: false`) with honest UI copy and zero backend audio pipeline.

3. **[LOW] Unhandled error when generating a new solo topic**
   - **Feature:** Solo Practice
   - **File & Line:** `apps/web/src/components/solo/SoloPracticeWorkspace.tsx:62-71`
   - **Reproduction:** Click "New topic" while offline or when `POST /topics/random` returns 5xx.
   - **Expected:** User-visible error message; existing topic preserved.
   - **Actual:** Unhandled promise rejection; silent failure.
   - **Recommended Fix:** Add `catch` block and inline error state in `SoloPracticeWorkspace`.

---

## 3. Feature 3 — Speak & Match Audit

**Overall Status:** `FAIL` (Although backend matching rules, block checks, and match history exist in code, **the live browser matching workflow breaks 2.86 seconds after starting** because `SpeakMatchView.tsx` closes `/ws/matching` during the `spinning` -> `searching` phase transition, causing the backend to immediately cancel the user's queue ticket; additionally, WebRTC drops a media track in `useWebRTC.ts`, preferences/interests are only local, and DB tests are `BLOCKED`.)

### Feature Checklist

| Requirement | Status | Verification Basis & Notes |
|---|---|---|
| Select interests & load previously selected interests | Partial | Works via browser `localStorage` (`preferences.ts`), **not** synced to `GET/PATCH /users/me/profile` |
| Reject invalid or unsupported interests | **FAIL** | `normalize_categories` (`topic_service.py:326-330`) silently falls back to defaults instead of returning `422` |
| Start Matching -> backend receives request -> wheel spins | Implemented (with defect) | `handleStartMatching` calls `POST /matching/start`, then calls `triggerBackendSpin` |
| Backend selects topic from relevant interests | Implemented | `matching_service.py:182-183`, `133-155` |
| Topic wheel aligns with backend selected topic | Partial | If user selects >2 categories and partner's topic isn't in the 8-slice wheel, `findIndex` returns `-1` -> lands on slice 0 (`SpeakMatchView.tsx:93-95`) |
| Search for compatible partner (queue, blocks, self-match) | **FAIL (E2E Browser)** / Implemented (API) | `SpeakMatchView.tsx:127-192` closes `/ws/matching` on `spinning -> searching`, cancelling the backend ticket after ~2.86s |
| Both matched users receive the same topic | Implemented (API) | Stored on `speaking_matches` and broadcast via `match_found` / `GET /matching/status` |
| Proficiency compatibility | Partial | Used as a `+10` ranking score only (`matching_service.py:157-158`), does not filter incompatible levels; privacy flag honored |
| Duplicate requests & self-matching prevention | Implemented | `UNIQUE(user_id)` on `matching_queue`, `user_id != ?` in SQL, active match short-circuit |
| Blocked-user exclusion | Implemented | Bidirectional check in `_is_blocked` (`matching_service.py:36-43`) |
| Timeout (90s) & Cancellation | **FAIL (E2E Browser)** | Poll ignores `cancelled`/`idle`; WS close on phase change prematurely cancels ticket |
| Enter video session & WebRTC video/audio | **FAIL** | Same `useWebRTC.ts` `addTransceiver`/`ontrack` track-dropping bug + no TURN + cross-origin WS cookie issue |
| Match history persisted & owner-scoped | Implemented (with defect) | `end_match` & `block_user` write `speaking_sessions`; however clicking "Cancel & leave" pre-call writes a fake 60s completed session |

### Backend Findings
- `matching_service.py` implements atomic queue upsert (`pg_advisory_xact_lock`), compatibility scoring (interest overlap, topic alignment, proficiency, duration), bidirectional block checking, active-match recovery, and `speaking_sessions` history on both `end_match` and `block_user`.
- `matching_queue_ws` (`apps/api/app/routers/matching.py:139-141`) cancels the user's `searching` ticket whenever `/ws/matching` disconnects.
- `normalize_categories` (`topic_service.py:326-330`) silently substitutes default categories when invalid categories are sent to `POST /matching/start`, instead of rejecting invalid interests with `422`.
- `start_matching` (`matching_service.py:188-200`): if the user already has an active match, it returns `wheel_topics` from the new request's interests paired with the old match's topic.
- `MatchingStateOut` (`schemas/matching.py:39`) exposes `notified_partner_id` in the HTTP response.

### Frontend Findings
- **Critical state-machine bug (`SpeakMatchView.tsx:127-192`):** The WebSocket `/ws/matching` `useEffect` has `[phase]` as its dependency. When `POST /matching/start` returns `searching`, `phase` becomes `"spinning"`, opening `/ws/matching`. After 2.86 seconds, `spinTimerRef` sets `phase` to `"searching"`. React runs the previous effect cleanup, closing the WebSocket—which immediately triggers `cancel_matching` on the backend! The UI then stays on "Finding a compatible speaker..." for 90s while the user is already cancelled in the database, and the 3s status poll ignores `status === "cancelled"`.
- `SpeakMatchView.tsx:194-206` reads and saves interests/proficiency/duration only to `localStorage`, never calling `GET/PATCH /users/me/profile` even though those endpoints exist on the backend.
- `SpeakMatchView.tsx:247-260` + `MatchFound.tsx:64`: clicking "Cancel & leave" before entering the video call calls `endSpeakingMatch`, recording a 60s completed conversation in `speaking_sessions`.
- `VideoConversation.tsx:92-113`: if a partner closes their browser tab during a call without clicking End/Leave, `remotePeers` empties and the UI displays `"Connecting..."` indefinitely instead of notifying the user that the partner disconnected.

### Persistence Findings
- `matching_queue`, `speaking_matches`, `user_blocks`, and `speaking_sessions` schemas in `models.py` match all SQL queries in `matching_service.py` (no boolean mismatch).
- Live DB verification is blocked by missing Prisma Postgres credentials.

### Realtime Findings
- Affected by the `SpeakMatchView.tsx` `[phase]` WS-closing bug, the `useWebRTC.ts` `ontrack` media-dropping bug, cross-origin WS cookie auth mismatch, in-process `queue_ws_manager`/`match_ws_manager`, and lack of TURN.

### Test Results
- `test_speak_and_match_rules` in `apps/api/tests/test_api_e2e.py` was **SKIPPED** (missing Prisma Postgres env).
- Frontend typecheck, lint, and Next.js build: **PASS**.

### Bugs Found (Speak & Match)

1. **[CRITICAL] Frontend closes `/ws/matching` on `spinning` -> `searching` transition, cancelling user's queue ticket**
   - **Feature:** Speak & Match
   - **File & Line:** `apps/web/src/components/speak/SpeakMatchView.tsx:127-192`, `apps/api/app/routers/matching.py:139-142`
   - **Reproduction:** User 1 selects interests and clicks "Start Matching" when no partner is waiting. Wait 3 seconds for the wheel spin to finish, then have User 2 click "Start Matching".
   - **Expected:** User 1 stays in the queue (`status = 'searching'`) and matches with User 2.
   - **Actual:** At ~2.86s, `phase` changes from `"spinning"` to `"searching"`, running the `useEffect([phase])` cleanup which calls `ws.close()`. FastAPI's `except WebSocketDisconnect:` calls `matching_service.cancel_matching(user)`, setting User 1's queue ticket to `'cancelled'`. User 1's UI stays stuck on "Finding a compatible speaker..." and User 2 never finds User 1.
   - **Root Cause:** Including `phase` in the WebSocket effect dependency array causes React to tear down and recreate the WebSocket across `"spinning"` -> `"searching"`, combined with aggressive disconnect-cancellation on the backend and missing `cancelled` handling in the 3s status poll.
   - **Recommended Fix:** Keep one WebSocket connection across `spinning` and `searching` (e.g. `const inQueue = phase === "spinning" || phase === "searching"` as the effect dependency), handle `st.status === "cancelled"` in the poll, and reconsider immediate cancellation on transient WS disconnects.

2. **[HIGH] WebRTC `addTransceiver` / `ontrack` drops remote audio or video track (shared defect)**
   - **Feature:** Speak & Match (and Practice Rooms)
   - **File & Line:** `apps/web/src/lib/hooks/useWebRTC.ts:111-123`, `161-176`
   - **Root Cause & Fix:** Same as Practice Rooms Bug #1.

3. **[HIGH] Direct cross-origin WebSocket URL breaks cookie auth & serverless deployment (shared defect)**
   - **Feature:** Speak & Match (and Practice Rooms)
   - **File & Line:** `apps/web/src/lib/api/config.ts:2-6`, `apps/api/vercel.json:1-15`
   - **Root Cause & Fix:** Same as Practice Rooms Bug #2.

4. **[MEDIUM] Interests, proficiency, and duration are not persisted to user profile API**
   - **Feature:** Speak & Match
   - **File & Line:** `apps/web/src/components/speak/SpeakMatchView.tsx:46`, `194-206`, `apps/web/src/lib/hooks/useDashboardContext.tsx:73-78`, `118-127`
   - **Reproduction:** Select interests on one device/browser, then sign in on another browser or clear `localStorage`.
   - **Expected:** Selected interests load from `GET /users/me/profile` and updates persist via `PATCH /users/me/profile`.
   - **Actual:** Only `localStorage` is read/written; `GET/PATCH /users/me/profile` is never called by the frontend.
   - **Recommended Fix:** Hydrate and sync learning preferences with `/users/me/profile`.

5. **[MEDIUM] Invalid/unsupported interest categories are silently accepted instead of rejected**
   - **Feature:** Speak & Match
   - **File & Line:** `apps/api/app/services/matching_service.py:179`, `apps/api/app/services/topic_service.py:326-330`
   - **Reproduction:** `POST /matching/start` with `{"interests": ["NotARealTopic"]}`.
   - **Expected:** HTTP `422` validation error.
   - **Actual:** Silently falls back to `["Technology", "Entertainment", "Travel"]` and enters queue.
   - **Recommended Fix:** Validate interest categories in `StartMatchingRequest` or `start_matching` and raise `422` if any/all are invalid.

6. **[MEDIUM] Clicking "Cancel & leave" before entering call logs a 60s completed session in match history**
   - **Feature:** Speak & Match
   - **File & Line:** `apps/web/src/components/speak/MatchFound.tsx:64`, `apps/web/src/components/speak/SpeakMatchView.tsx:247-260`, `apps/api/app/services/matching_service.py:441-473`
   - **Reproduction:** Get matched, then click "Cancel & leave" on the `MatchFound` screen without clicking "Enter Conversation".
   - **Expected:** Match is cancelled/closed without recording fake speaking minutes.
   - **Actual:** `end_match` records a 60-second `speaking_sessions` entry for both users.
   - **Recommended Fix:** Track whether the call actually started (e.g. `started_at` on `speaking_matches`) before recording speaking history.

7. **[LOW] Wheel slice mismatch when >2 categories selected & `notified_partner_id` exposed**
   - **Feature:** Speak & Match
   - **File & Line:** `apps/web/src/components/speak/SpeakMatchView.tsx:93-95`, `apps/api/app/schemas/matching.py:39`
   - **Notes:** If the partner's matched topic isn't among the 8 slices in `wheel_topics`, `findIndex` returns `-1` and the wheel lands on slice `0` while displaying a different topic card. `notified_partner_id` is an internal server notification ID exposed in `MatchingStateOut`.

---

## 4. End-to-End Audit Summary

| Feature | UI | Backend | Database | Realtime | End-to-end status |
|---|---|---|---|---|---|
| Practice Rooms | PARTIAL | PARTIAL | BLOCKED (env missing) | FAIL | PARTIAL / BLOCKED |
| Solo Practice | PARTIAL (AI feedback absent) | FAIL (`sessions.py` bool bug) | FAIL (`DatatypeMismatch` on Postgres) | N/A | FAIL |
| Speak & Match | FAIL (`spinning -> searching` cancels queue) | PARTIAL | BLOCKED (env missing) | FAIL | FAIL |

### Missing External Credentials & Services
1. **Prisma Postgres (`LETSPEAK_DATABASE_URL`, `LETSPEAK_DIRECT_DATABASE_URL`):** Absent from environment; `apps/api/.env` does not exist. Blocks FastAPI startup, Alembic migrations, and all DB-backed E2E tests.
2. **TURN Server:** Not configured; `useWebRTC.ts` uses Google STUN only, which will fail across symmetric NATs/firewalls.
3. **LiveKit / Managed SFU:** Not configured (`LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` unused).
4. **Speech-to-Text / Audio Analysis Pipeline:** Not implemented (`BACKEND_CAPABILITIES.aiFeedback = false`).

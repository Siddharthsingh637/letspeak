# Backend architecture

Updated: 2026-12-10. Current architecture decisions include the PostgreSQL-only cutover.

## Decision

The API is already a working feature split, not an empty shell. Auth, topics, solo sessions, progress, matching, rooms, and WebRTC signaling are implemented in:

- `apps/api/app/main.py`
- `apps/api/app/auth.py`
- `apps/api/app/db.py`
- `apps/api/app/routers/{topics,rooms,matching,sessions}.py`
- `apps/api/app/services/{topic_service,room_service,matching_service}.py`
- `apps/api/app/schemas/{room,matching}.py`
- `apps/api/app/websocket/room_events.py`

The next structure should **move those modules into clearer packages when a feature is touched**, not replace them with empty `router.py` / `repository.py` trees. A repository class is useful only when the same SQL is shared by more than one service. Today each service owns its SQL. Adding a repository layer first would duplicate the queries.

PostgreSQL is the source of truth in local and deployed environments. Prisma Postgres pooled TCP is for runtime traffic; the direct URL is for Alembic and administrative work. SQLite is read only in the one-time legacy importer and is not an application or test backend. Redis is not required while one uvicorn process owns the sockets. LiveKit (or another hosted WebRTC service) is the upgrade path when STUN-only mesh fails real users. Do not build an SFU.

## Target layout

Adapt paths to what exists. Suggested end state after incremental moves:

```text
apps/api/
├── app/
│   ├── main.py
│   ├── core/
│   │   ├── config.py          # CORS, cookie, db path, room cap, queue timeout
│   │   ├── security.py        # password hash, session token, get_current_user
│   │   └── exceptions.py      # map domain errors to HTTP, no raw database diagnostics
│   ├── db/
│   │   ├── session.py         # connect(), immediate_transaction()
│   │   └── schema.py          # init_db(); later, ordered SQL migrations
│   ├── modules/
│   │   ├── auth/              # router + signup/login schemas (split out of auth.py)
│   │   ├── users/             # profile, goals, interests (not built yet)
│   │   ├── topics/            # current topic router + catalog service
│   │   ├── matching/          # router, schemas, service
│   │   ├── rooms/             # router, schemas, service
│   │   ├── sessions/          # solo record + progress
│   │   ├── assistant/         # add only with a real model provider
│   │   └── messages/          # add only with a real thread store
│   └── realtime/
│       ├── signaling.py       # PeerChannelManager, WebRTC relay
│       └── matching_queue.py  # MatchingSocketManager
├── tests/
└── pyproject.toml
```

### Modules to include, and why

| Module | Responsibility | Layers that earn their place |
|---|---|---|
| `auth` | Accounts and cookie sessions | `router`, `schemas`. Hashing and `get_current_user` belong in `core/security.py` so rooms and matching do not import the router module to get `UserOut`. |
| `users` | Display name, bio, proficiency, goals, interests, privacy and notification preferences | `router`, `schemas`, `service`. SQL can stay in the service until a second caller appears. |
| `topics` | The nine-category catalog and one server-side pick | `router`, `service`. No model until topics are editable without a deploy. |
| `matching` | Queue, compatibility, match lifecycle, block | `router`, `schemas`, `service`. Keep the transaction in the service. |
| `rooms` | Create, invite, capacity, lobby, start, shared spin, leave, end | `router`, `schemas`, `service`. |
| `sessions` | Solo rows and progress reads. Match and room completion already insert `speaking_sessions` from their own services | `router`, `schemas`. A shared `record_speaking_session()` helper is justified because three writers insert the same shape. |
| `assistant` | One conversation per user, model calls, no fake replies | Add `router`, `schemas`, `service` when a provider key and a prompt policy exist. |
| `messages` | Threads between two users who have shared a match or room | Same, when the product still wants an inbox after sessions exist. |
| `realtime` | Fan-out only. It must not decide capacity, the match, or the topic | The current `room_events.py` file, split so queue push and media relay are obvious. |

### Modules not to create yet

- `onboarding` — the settings screen is the only editor. A separate module would wrap `users`.
- `interests` — a table owned by `users`, not a service with its own router. Matching and topics receive the names.
- `video` — membership stays in rooms and matching. A later `video` helper may mint a LiveKit token after `is_room_member` / `is_match_participant`. It must not track who is allowed in the room.
- `notifications` — preferences can sit on the user profile. A delivery worker waits until email or push exists.
- `moderation` — `user_blocks` already lives with matching. A report table and admin review can be a later module. Do not add an empty one.
- `progress` as its own write model — progress is a read model over `speaking_sessions`.

`dependencies.py` per module is unnecessary while `get_current_user` is global. `events.py` is unnecessary while the router awaits `broadcast` directly. Introduce it only if a service must not import the WebSocket manager (testability). The current import from services-free routers into `room_ws_manager` is acceptable.

## Database

Use SQLAlchemy 2.0 models and Alembic revisions for every PostgreSQL schema change. The initial revision refuses to collide with existing application tables, and its downgrade refuses to drop populated tables. The legacy SQLite importer verifies source foreign keys, preserves row IDs and selection order, checks table counts in one PostgreSQL transaction, and keeps a private source archive.

### Already stored

| Entity | Purpose | Important fields | Relationships and rules | Release |
|---|---|---|---|---|
| `users` | Account | id, full_name, email unique, password_hash, created_at | Parent of every user-owned row | Shipped |
| `sessions` | Login cookie | token_hash unique, user_id, expires_at | Cascade delete with user. This is not a speaking session | Shipped |
| `user_blocks` | Safety | unique (blocker_id, blocked_id) | Matching skips either direction | Shipped |
| `practice_rooms` | Private room | public_id unique, invite_token unique, creator_id, status lobby/active/ended, max_participants CHECK = 4, selected topic columns, wheel_spinning_until, expires_at | One creator. Topic columns are the shared selection | Shipped |
| `room_participants` | Membership | unique (room_id, user_id), role creator/member, status lobby/in_meeting/left | Active count for capacity is status in (lobby, in_meeting). Cap is enforced in `join_room_by_invite`, not by a SQL count trigger | Shipped |
| `matching_queue` | One search per user | user_id unique, interests_json, proficiency, duration, selected topic, status, expires_at | Prevents two tickets. Does not by itself prevent two active matches | Shipped |
| `speaking_matches` | Pair session | match_id unique, user_a_id, user_b_id, one topic, status active/ended | Both users share those topic columns | Shipped |
| `solo_sessions` | Solo detail | user, topic text, duration_seconds, camera/mic flags | Also copied into `speaking_sessions` | Shipped |
| `speaking_sessions` | Progress feed | user_id, type solo/match/room, reference_id, topic, partner_summary, duration | Index `(user_id, created_at)` | Shipped |

### Add for the next product gap

| Entity | Purpose | Fields that matter | Relationships and constraints | When |
|---|---|---|---|---|
| `user_profiles` | Cross-device learner settings | user_id unique FK, bio, proficiency constrained to the four UI labels, preferred_duration in (10,15,20,30), show_online, share_proficiency, notify_* booleans | 1:1 with `users`. Display name can stay on `users.full_name` if settings update that column, so the app does not have two names | First implementation slice |
| `user_interests` | Durable categories | (user_id, category) primary key, category must be one of the nine catalog names | Matching can default from this table and still accept an override for one search | Same slice |
| `user_goals` | The six goal chips | (user_id, goal) primary key | No other module reads them yet. Store them because the settings UI already collects them | Same slice |

Interests as a join table are worth it because matching already scores overlap. A JSON column is acceptable if the team wants one less table. Do not do both.

### Defer

| Entity | Why it can wait |
|---|---|
| `topics` / `topic_categories` tables | The catalog is code. A table is for admin editing, not for the wheel to function. |
| `match_participants` | A match is exactly two users. `user_a_id` / `user_b_id` is the constraint. A participant table would loosen that. |
| Separate `invitations` table | One active link per room matches the UI. Hash the existing column first. A table is useful when links can be revoked independently of the room. |
| `conversations`, `messages` | No API and the UI is an explicit empty state. |
| `vocabulary_items`, `speaking_feedback` | Only after transcription or an explicit “save this word” action. Empty UI must stay empty. |
| `notifications` | Toggles have nowhere to send. |
| `reports` | Block is enough until there is a review workflow. |

### Rules the schema and services must keep enforcing

- Room capacity: at most four participants with status `lobby` or `in_meeting`, including the creator. Check inside `BEGIN IMMEDIATE` after counting. The CHECK constraint fixes the configured maximum at 4. It does not count rows. Both are required.
- Invitation tokens: `secrets.token_urlsafe(24)` or stronger. Store only a hash if the raw token is returned once at create time and kept by the client. Until that change, know that every member response currently includes the raw token.
- Authorization: every room, match, solo, and progress query filters by the cookie user. Never accept a user id from the body as the actor. `block` may name the other user.
- Matching: `user_id !=` candidate, skip `user_blocks` in both directions, require category overlap, do not open a second active match for a user who already has one.
- Shared topic: one write to `practice_rooms.selected_topic_*` or to `speaking_matches.topic_*`. Clients animate the payload. They do not pick again.
- Session consistency: leaving a socket is not leaving a room. `left` is only `POST /rooms/{id}/leave` or room end. Match `ended` should write `speaking_sessions` for both users on every end path, including block.
- Duplicate active work: unique queue `user_id`; application check for an active match; unique `(room_id, user_id)`. A partial unique index “one active match per user” is the right later constraint if the upsert race is fixed in the same change.
- Transactions: join, spin, match creation, and match end stay on `immediate_transaction`.

Solo and match topic strings are denormalized on purpose so history still reads after catalog copy changes. Validate `topic_id` against the catalog when recording solo time.

## API inventory

Cookie session unless noted. Errors below are the ones the code already raises or should keep.

### Existing

| Method | Path | Purpose | Request | Response | Errors | UI |
|---|---|---|---|---|---|---|
| GET | `/health` | Process up | — | `{status}` | — | Ops |
| POST | `/auth/signup` | Register | name, email, password | User, `Set-Cookie` | 409, 422 | Signup |
| POST | `/auth/login` | Session | email, password | User, cookie | 401, 422 | Login |
| GET | `/auth/me` | Current user | Cookie | User | 401 | Shell |
| POST | `/auth/logout` | Revoke | Cookie | 204 | — | Sidebar, settings |
| GET | `/topics` | Wheel slices | `categories` query | categories, items | 401 | Available. Speak uses slices from matching instead |
| POST | `/topics/random` | One topic | categories, `exclude_id` | Topic | 401 | Solo |
| POST | `/sessions/solo` | Save solo | topic fields, duration 1–7200, camera, mic | Solo row | 401, 422 | Solo end |
| GET | `/sessions/progress` | Aggregates | — | totals, week, recent | 401 | Overview, progress |
| POST | `/matching/start` | Queue and maybe match | interests, proficiency, duration | Matching state, wheel, topic, optional match | 401, 422 | Speak |
| GET | `/matching/status` | Poll | — | Same state | 401 | Speak |
| POST | `/matching/cancel` | Leave queue | — | 204 | 401 | Speak |
| GET | `/matching/matches/{match_id}` | Detail | — | Active match | 401, 404 | Call |
| POST | `/matching/matches/{match_id}/end` | End and record | — | Match | 401, 404 | Call |
| POST | `/matching/block` | Block and end active pair | `blocked_user_id` | 204 | 400 self, 404 | Call |
| WS | `/ws/matching` | `match_found`, cancel | Cookie | Events | 4401, 4403 | Speak search |
| WS | `/ws/matches/{match_id}` | SDP and media flags | Cookie | Snapshot, peer events | 4401, 4403 | Call |
| POST | `/rooms` | Create lobby | `{name}` | Room detail | 401, 422 | Rooms |
| GET | `/rooms` | My rooms | — | Summaries | 401 | Rooms |
| GET | `/rooms/invite/{token}` | Preview | Optional cookie | Invite preview | 404, 410 | Join |
| POST | `/rooms/invite/{token}/join` | Become member | — | Room | 401, 404, 409 full, 410 | Join |
| GET | `/rooms/{public_id}` | Detail | — | Room | 401, 403, 404 | Meeting |
| POST | `/rooms/{public_id}/enter` | Lobby → in meeting | — | Room | 401, 403, 410 | Meeting |
| POST | `/rooms/{public_id}/start` | Creator starts | — | Room | 403 if not creator | Meeting |
| POST | `/rooms/{public_id}/spin` | Shared topic | optional categories | Spin result | 409 if not active or spinning, 403 if not in meeting | Shared wheel |
| POST | `/rooms/{public_id}/leave` | Mark left | — | 204 | 404 | Meeting |
| POST | `/rooms/{public_id}/end` | Creator ends, writes history | — | Room | 403 | Meeting |
| WS | `/ws/rooms/{public_id}` | Room events and SDP | Cookie | Snapshot, peer, wheel, room lifecycle | 4401, 4403 | Meeting |

`MatchingStateOut.notified_partner_id` is returned to the HTTP caller. It is an internal notify hint. Drop it from the response schema when matching is next edited.

### Proposed, not implemented

| Method | Path | Purpose | Request | Response | Errors | UI |
|---|---|---|---|---|---|---|
| GET | `/users/me/profile` | Load settings | — | Profile, interests, goals | 401 | Settings, shell name |
| PATCH | `/users/me/profile` | Save settings | name, bio, proficiency, duration, interests, goals, privacy, notify flags | Updated profile | 401, 422 | Settings |
| POST | `/auth/password` | Change password | current, next | 204 | 401 | Settings, when the control is enabled |
| POST | `/assistant/conversations/{id}/messages` | One model turn | content | Assistant message | 401, 503 if provider down | Chat |
| GET | `/messages/threads` | Inbox | — | Threads | 401 | Messages |
| GET | `/messages/threads/{id}` | History | — | Messages | 403 if not a participant | Messages |
| POST | `/messages/threads/{id}/messages` | Send | text | Message | 403, 422 | Messages |
| WS | `/ws/messages` | New message events | Cookie | Events | 4401 | Messages, later |

Do not add vocabulary or feedback routes until a producer exists.

Naming stays plural nouns and verb-like subpaths already used (`/enter`, `/start`, `/spin`, `/leave`, `/end`). Profile uses `PATCH`. That requires adding `PATCH` to CORS `allow_methods`.

## Realtime and video

Three different pipes:

| Pipe | Job | Source of truth |
|---|---|---|
| HTTP + PostgreSQL | Create match, store topic, capacity, membership, history | Database |
| App WebSocket | Tell connected browsers what the database already decided, and relay SDP | Ephemeral. Reconnect must `GET` the room or match |
| WebRTC media | Audio and video bytes between browsers | Not the API |

### Speak & Match

1. Client enables camera if it wants, then `POST /matching/start`.
2. Server selects the topic and either inserts a `searching` ticket or a `speaking_matches` row.
3. Client animates the wheel using the returned slices and selected topic. It does not spin first.
4. While searching, `/ws/matching` delivers `match_found` to the waiter. The HTTP poll is the fallback and should remain, because the socket manager is in-memory.
5. Both clients open `/ws/matches/{match_id}` only after the match id exists. The server checks `is_match_participant`.
6. `useWebRTC` sends `rtc_offer`, `rtc_answer`, and `rtc_ice` to `to_user_id`. The server forwards only to a peer already on that channel.

### Rooms

1. Create and join are HTTP.
2. Lobby may open `/ws/rooms/{id}` for presence. Joining the socket does not increment capacity. `join` does.
3. Creator `POST /start` flips `lobby` → `active` and broadcasts `room_started`.
4. Spin is HTTP. Broadcast `wheel_spin_started` carries the topic the transaction stored. Late joiners read `selected_topic` from `GET /rooms/{id}`.
5. Leave and end are HTTP, then a broadcast.

### Reconnection

- Replace the previous socket for the same user id (already implemented, close code 4000).
- Do not set the participant to `left` on `WebSocketDisconnect`.
- Do cancel a **search** on socket drop only if the product accepts that. Today it does. A better rule is: cancel on explicit Cancel or on ticket expiry, and treat socket drop as “notifications paused” until the poll sees `expired`. That is a behavior change, so it waits for approval.
- Media renegotiates after a new socket. The app does not remember ICE state.

### Scale path

Stay on one API process until realtime fan-out is moved out of process. PostgreSQL remains the source of truth in every environment. When more than one API process is required:

- Move presence and `match_found` fan-out to Redis pub/sub (or the host’s equivalent). PostgreSQL still decides the match.
- Move media to LiveKit (or Daily, or Agora). The API creates the provider room only after it has authorized the user, and it returns a short-lived token. Provider webhooks can mark disconnects. They must not be the only capacity check.

TURN credentials are the smaller fix if calls fail on home and mobile networks before a media vendor is chosen.

## Security and validation

- Actor id comes from the session cookie on HTTP and WebSocket.
- Room detail, spin, enter, leave, and the room socket require a non-left participant. Start and end require the creator. Invite preview is public by token. Join requires a user.
- Match read, end, and the match socket require user A or user B.
- Progress and solo writes are scoped to `current_user.id`.
- Passwords stay PBKDF2 unless a later change has a reason to move. Do not log them.
- Invite tokens and session tokens must not be written to info logs.
- Rate-limit signup, login, room create, matching start, and assistant turns before a public launch.
- Reject solo topic ids that are not in the catalog.
- Proficiency, if stored, must be one of the four UI labels.
- Privacy `share_proficiency`: when false, `MatchPartnerOut.proficiency` should be omitted or a generic label. The column can still be used internally for scoring.
- Do not return other users’ emails on match or room payloads. Current partner and participant DTOs expose id and full name only. Keep it that way.
- WebSocket `Origin` checks should fail closed in production when the header is missing. Tests can send the header.

## What not to refactor for its own sake

- Do not rewrite matching or rooms into a new folder before a behavior change needs it.
- Do not introduce PostgreSQL, Redis, or LiveKit in the profile slice.
- Do not delete the frontend topic catalog until the marketing preview and the pre-fetch solo placeholder read from `GET /topics`.
- Do not enable `aiFeedback` until audio is actually analyzed.

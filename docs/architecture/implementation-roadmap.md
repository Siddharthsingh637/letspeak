# Implementation roadmap

Date: 2026-12-08. Planning only. No phase in this document is started.

GSD’s planner skill was used for dependency order, vertical slices, and acceptance checks. Executable `.gsd` `PLAN.md` files were **not** created, and the executor was not run. This task stops at documentation.

The codebase is past a greenfield Phase 0. Auth, SQLite, topics, solo history, matching, rooms, and mesh signaling already exist. The sequence below does not rebuild them.

## Dependency picture

```text
accounts (shipped)
  → user profile          (settings UI is waiting)
  → topic catalog         (shipped; dedupe client copy when convenient)
       → solo save        (shipped; tighten validation)
       → matching         (shipped; fix queue/history edge cases)
       → rooms            (shipped; token storage and capacity already partially enforced)
            → media quality (TURN or LiveKit, after product calls are proven)
  → assistant             (no backend)
  → messages              (no backend)
  → vocabulary/feedback   (blocked on real analysis)
```

Profile does not block solo, matching, or rooms. Those already take per-request interests. Profile is still first because it is the largest unfinished product surface the UI already labels as waiting, and it gives matching a durable proficiency and interest source.

## Phase 0 — Foundation that is still missing

Shipped already: FastAPI process, cookie auth, SQLite `init_db`, CORS, health, Ruff, mypy, one unittest module.

Still worth doing before a public host, and **not** as a drive-by rewrite:

- Document API env vars in `apps/api/.env.example` (`LETSPEAK_DB_PATH`, `LETSPEAK_CORS_ORIGINS`, `LETSPEAK_COOKIE_SECURE`).
- Add a migration approach before altering `users` or `practice_rooms`.
- Move `UserOut` and `get_current_user` out of the auth router module when the next backend edit touches them.
- Decide single-process deploy. Do not add workers until Redis fan-out exists.

**Done when:** a new machine can start the API from the example env, and schema changes have a written place to go. Existing `/health` and `/auth/me` still pass.

## Phase 1 — User profile

**Features:** load and save the settings screen for the signed-in user. Name, bio, proficiency, goals, interests, preferred duration, privacy flags, notification preferences.

**Modules:** new `users` service and router. `auth` stays the session boundary. Optionally `GET /auth/me` gains nothing but `full_name` if name updates `users.full_name`.

**Database:** `user_profiles` plus `user_interests` and `user_goals` (or one profile row plus two child tables). No change to password storage.

**APIs:** `GET` and `PATCH /users/me/profile`. Add `PATCH` to CORS.

**Frontend:** `SettingsView` calls the API. Keep `localStorage` as a cache or stop writing the server-owned fields. Theme and reduced motion stay local. Email and password controls stay disabled. Speak & Match and solo can keep sending the current selection, initialized from the profile.

**Depends on:** Phase 0 only if the profile change alters an existing table. A new table does not.

**Tests:** owner can read and update. Another user’s cookie cannot. Invalid proficiency, empty interests, bio over 280, and a short name return 422. Signup still creates a user who can `GET` a default profile.

**Done when:** two browsers for the same account show the same interests and proficiency after refresh, and the settings success copy no longer says sync is unavailable.

## Phase 2 — One topic catalog

**Features:** none new. Remove the drift risk.

**Modules:** `topics` only.

**Database:** none.

**APIs:** existing `GET /topics` and `POST /topics/random`.

**Frontend:** marketing preview, solo initial topic, and `buildWheelTopics` use the API or a generated shared list. Delete the duplicated `TOPIC_CATALOG` once those call sites are updated. Server `normalize_categories` remains the authority.

**Depends on:** nothing functional. Can run parallel to Phase 1 if it does not edit the same frontend files as settings. `topics.ts` is shared, so do this after or apart from the settings client change.

**Tests:** unknown category is ignored. `exclude_id` is not returned when another topic exists. Wheel length stays at most 8.

**Done when:** one catalog source feeds the landing preview, solo, matching, and room spins.

## Phase 3 — Solo practice hardening

**Features:** keep start, pause, resume, and end as they are. Reject unknown topics. Do not add AI feedback.

**Modules:** `sessions`, `topics`.

**Database:** none if topic ids stay denormalized. Optional check only in the service.

**APIs:** `POST /sessions/solo` returns 422 for an unknown `topic_id`.

**Frontend:** already posts the session and explains missing feedback.

**Depends on:** Phase 2 if validation imports the catalog. Otherwise it can validate against `topic_service` immediately.

**Tests:** happy path still inserts `solo_sessions` and `speaking_sessions`. Bad topic id does not insert. Progress totals include the new row. `aiFeedback` remains false.

**Done when:** a saved solo session shows on My Progress and a forged topic id is rejected.

## Phase 4 — Matching corrections

**Features:** no new screen. Fix the queue so a user who was just matched cannot be upserted back to `searching`. Write `speaking_sessions` when a block ends a live match. Honor `share_proficiency` once Phase 1 exists. Revisit “socket close cancels search” only with an explicit product choice.

**Modules:** `matching`. Reads `users` for the privacy flag.

**Database:** consider a partial unique index on active matches per user after the transaction order is fixed. Do not add it if the service still needs the upsert to rewrite a matched row.

**APIs:** existing matching routes. Remove `notified_partner_id` from the public response.

**Frontend:** Speak & Match already implements the wheel-after-start flow, poll fallback, cancel, call, end, and block.

**Depends on:** Phase 1 only for the privacy flag. The race fix does not.

**Tests:** two users with overlapping interests share one topic and one match id. Same user cannot hold two active matches. A blocked pair is not rematched. Disjoint interests stay searching. The fifth concurrent case is the two-start race: after both requests return, each user has one active match and the queue rows are `matched`, not `searching`. Block then progress includes both users or an explicit zero-duration policy, but not a silent skip.

**Done when:** those tests pass against the existing unittest harness or a smaller in-process test, without a new video stack.

## Phase 5 — Rooms hardening

**Features:** no new screen. Hash invite tokens or stop returning the raw token on every list call. Keep the four-person transaction. Confirm the shared wheel still refuses lobby spins.

**Modules:** `rooms`.

**Database:** store `invite_token_hash`. Return the raw token from `POST /rooms` once. Join looks up by hash. Existing plaintext rows need a migration plan, so this phase is the one that should introduce migrations if Phase 1 did not.

**APIs:** existing room routes. List/detail omit the raw token or include it only for the creator.

**Frontend:** create dialog already copies the link. It must keep the token from the create response. Later visits need a creator-only reveal or a new token endpoint.

**Depends on:** current room service. Independent of matching.

**Tests:** already sketched in `test_api_e2e.py` (capacity, bad invite, shared wheel). Extend them: fifth join is 409, non-creator cannot start or end, spin before start is 409, two spins in the lock window conflict, both sockets observe one topic id.

**Done when:** capacity and one shared topic are still enforced in SQLite, and a database read does not show a usable raw invite token.

## Phase 6 — Video reliability

**Features:** make the current calls connect behind NAT, or switch media transport. Do not change match or room rules in the media vendor.

**Modules:** a thin token helper beside matching and rooms. Signaling stays for app events even if media moves.

**Database:** optional `media_room_name` on the match or room. Not a second membership list.

**APIs:** `POST /matching/matches/{id}/media-token` and `POST /rooms/{id}/media-token` if LiveKit is chosen. Each checks participation, then mints a token. If TURN is chosen instead, the only change is ICE server configuration. No new business endpoint.

**Frontend:** `useWebRTC.ts` either gains TURN servers or joins the provider SDK. App events (`room_started`, `wheel_spin_started`, `match_ended`) stay on the FastAPI sockets.

**Depends on:** Phases 4 and 5 behavior-stable. Needs a vendor account for LiveKit or a TURN deployment. That is user setup, not something the repository can invent.

**Tests:** token endpoint returns 403 for a non-member. A member receives a token scoped to that room id. Capacity is still the SQL count, not the vendor’s room size.

**Done when:** a documented call between two networks either succeeds with TURN or with the provider, and the API still refuses a fifth person and a second topic pick.

## Phase 7 — Assistant

**Features:** the chat page sends a prompt and renders a model reply. Context may include proficiency, interests, and the current topic if the client sends ids the server can reload. No pronunciation score.

**Modules:** `assistant`.

**Database:** `assistant_conversations` and `assistant_messages` if history should survive refresh. Otherwise a stateless call is enough for a first slice. The UI keeps local history today, so stateless is acceptable for the first ship.

**APIs:** `POST /assistant/messages` with the new user text and a short history cap. 503 with a clear error when the provider fails. The UI already shows `ServiceUnavailableError`.

**Depends on:** a provider and an API key in the environment. Phase 1 improves context and is not strictly required.

**Tests:** unauthenticated 401. Provider failure does not return canned fluency advice. The capability flag flips to true only in the same change as the working client.

**Done when:** a signed-in user gets a reply from the configured model, and a missing key still shows the honest error.

## Phase 8 — Messages, progress extras, moderation

**Features:** inbox for people who already met. Optional saved vocabulary only if a user action or a real analyzer creates it. Report alongside the existing block. Notification toggles start doing nothing until a mailer exists, so do not pretend weekly summaries send.

**Modules:** `messages`. Reports can be a small table used by matching and rooms.

**Database:** threads, messages, optional reports. No vocabulary table in the same change as messaging.

**APIs:** thread list, history, send. Authorize by shared match or room membership.

**Depends on:** Phase 4 and 5, because the inbox is about people who practiced together.

**Tests:** a user cannot open a stranger’s thread. Send stores a row. Progress vocabulary stays empty.

**Done when:** the messages page leaves the unavailable state, and progress still does not show invented words or feedback.

## Suggested execution order

| Order | Phase | Why this order |
|---|---|---|
| 1 | 1 Profile | Unblocks honest settings and gives matching durable preferences |
| 2 | 4 Matching fixes | Safety and history bugs in a shipped flow |
| 3 | 5 Room token storage | Privacy of invite links, needs a migration story |
| 4 | 3 Solo topic check | Small, after the catalog is the authority |
| 5 | 2 Catalog dedupe | Frontend cleanup, after settings stops owning `topics.ts` behavior |
| 6 | 6 Media | Only after product rules are stable and a network test shows STUN is not enough |
| 7 | 7 Assistant | New vendor |
| 8 | 8 Messages | After matches and rooms are the identity of “someone I talked to” |

Phase 2 can move earlier if catalog drift is already causing wrong prompts. It should not be mixed into the profile patch.

## Testing strategy

- Extend `apps/api/tests/test_api_e2e.py` for capacity, invites, wheel lock, and matching rules. It already boots uvicorn with a temp database.
- Prefer faster in-process tests for profile validation and the match upsert race, with `LETSPEAK_DB_PATH` pointed at a temp file.
- Run `uv run ruff check` and `uv run mypy app` in `apps/api`.
- Run `pnpm --filter @letspeak/web typecheck` and `lint` when the client changes.
- Browser-check settings save, a two-user match, and a two-user room when those UIs change. This planning task did not re-run those flows.
- CodeRabbit on the diff of each implementation phase. It was not applicable to this documentation pass.

## Out of scope until a later decision

PostgreSQL, Redis, a custom media server, email verification, password reset, legal pages, and any feedback score that is not computed from real audio.

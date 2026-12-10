# UI to backend map

Date: 2026-12-08. Derived from the routes and components under `apps/web/src`, the clients in `apps/web/src/lib`, and the FastAPI routers. “Existing” means the API or WebSocket is implemented and the UI calls it. “Missing” means the control exists in the UI and the server does not perform that job.

Auth for dashboard routes is the httpOnly session cookie. The shell blocks the page until `GET /auth/me` succeeds.

## Marketing

| UI feature | Route / component | User action | Data shown or submitted | Backend | Realtime | State |
|---|---|---|---|---|---|---|
| Site navigation | `/`, `SiteNav` | Jump to sections, Log in, Get started | None | None | No | Functional links |
| Hero and story sections | `Hero`, `Problem`, `Features`, `Faq`, `FinalCta`, `Footer` | Read, open signup | None | None | No | Static. Legal links are disabled |
| Preview topic wheel | `HowItWorks`, `TopicWheel` | Spin a demo wheel | Local 8×8 topic set | None. Not `/topics` and not matching | No | Functional animation, labelled as a preview |
| AI marketing example | `AiAssistant` | Read a sample exchange | Static copy | None | No | Illustrative, not a chat session |
| Kage / Three.js frame | `Scene`, `Experience` | — | — | — | — | Components exist. `Experience` is not mounted on `/` |

## Authentication

| UI feature | Route / component | User action | Data | Backend capability | Validation | Authz | Realtime | Status |
|---|---|---|---|---|---|---|---|---|
| Signup | `/signup`, `SignupForm` | Create account | `full_name`, `email`, `password`, confirm password | `POST /auth/signup` sets cookie | Client confirm-password. Server: name 2–100, email normalized, password 8–128. 409 duplicate email | Public | No | Existing |
| Login | `/login`, `LoginForm` | Sign in | email, password | `POST /auth/login` | Generic failure message. Dummy hash if email unknown | Public | No | Existing |
| Session gate | `DashboardShell` | Open any dashboard URL | Cookie | `GET /auth/me` | 401 or network error | Cookie | No | Existing. Loading and error screens are real |
| Logout | sidebar / settings | End session | Cookie | `POST /auth/logout` revokes server session | — | Cookie | No | Existing |
| Forgot password | login form | — | — | None | Shown as unavailable text | — | No | Missing. Do not fake a reset |
| Already signed in | login and signup pages | Land on the page | Cookie | `GET /auth/me` then redirect `/dashboard` | — | Cookie | No | Existing |

## Profile, onboarding, settings

There is no onboarding wizard. Defaults live in `DEFAULT_PREFERENCES`. Settings are the editor.

| UI feature | Component | User action | Data | Required backend | Authz | Realtime | Status |
|---|---|---|---|---|---|---|---|
| Display name and bio | `SettingsView` profile tab | Edit and save | Name ≥ 2, bio ≤ 280, avatar color | `PATCH /users/me` profile fields. Today `users.full_name` is only set at signup | Owner | No | **Missing.** `localStorage` key `letspeak.prefs.v1.{userId}` |
| Email | settings profile | View | Account email | Read-only on `GET /auth/me` | Owner | No | Existing read. Change is correctly disabled |
| Proficiency | settings, and again on Speak & Match | Choose A1–C2 label | One of four strings | Persist on the user. Matching already accepts it per request | Owner | No | **Missing persistence.** Sent only when matching starts |
| Speaking goals | settings learning tab | Toggle six goals | String list | Persist goals for the user | Owner | No | **Missing.** Local only |
| Interests | settings, Speak & Match, solo, room wheel | Toggle up to 9 categories | Category names | Persist interests. Matching and spins already accept a list per call | Owner | No | **Missing persistence.** Local plus per-request |
| Preferred duration | settings and Speak & Match | 10 / 15 / 20 / 30 | Minutes | Persist preference. Matching stores the value on the ticket | Owner | No | **Missing persistence** |
| Notification toggles | settings account | Session reminders, partner messages, weekly summary | Booleans | Needs a notification preference store and a sender. No sender exists | Owner | No | **Missing.** Saving the toggle does not schedule anything |
| Privacy toggles | settings | Show online, share proficiency | Booleans | Must be enforced by matching and presence, not only stored | Owner | Presence later | **Missing.** Matching currently returns the partner’s proficiency from the queue ticket, not from this toggle |
| Appearance and reduced motion | settings | Theme `dark` or `paper`, motion | Local UI | None required | — | No | Correctly local |
| Password change | settings account | — | — | `POST /auth/password` or similar | Owner + current password | No | UI says it is unavailable |
| Help dialog | `HelpSupportDialog` | Open help | Static answers | None | Cookie via shell | No | Static |

## Dashboard overview

| UI feature | Component | User action | Data shown | Backend | Realtime | Status |
|---|---|---|---|---|---|---|
| Welcome | `WelcomeSection` | Start speaking → `/dashboard/speak` | Name from account or local override, today’s date | `GET /auth/me` plus local name | No | Mixed |
| Speaking stats | `SpeakingStats` | View | Sessions, minutes, streak, topics from progress | `GET /sessions/progress` | No | Existing. Error path shows zeros and `backendConnected: false` |
| Recent conversations | `RecentConversations` | Open a past session summary | Last sessions from the same payload | Same endpoint | No | Existing history rows. Not a message thread |
| Context panel | `OverviewContextPanel` | Read tip and preference summary | Static daily tip from `assistant.ts`. Interests and level from local prefs | None for the tip | No | Tip is static. Preferences are local |
| Sidebar | `DashboardSidebar` | Navigate 7 sections, settings, help, collapse | Path | None | No | Functional |

## Speak & Match

Component: `SpeakMatchView` on `/dashboard/speak`.

| UI feature | User action | Data | Backend | Validation | Realtime | Status |
|---|---|---|---|---|---|---|
| Interest selector | Toggle categories before start | 1–9 category names | Stored only on the queue ticket | UI requires at least one. Server `normalize_categories` falls back to Technology, Entertainment, Travel if none are valid | No | Existing per request |
| Proficiency and duration | Change controls | Level string, 10/15/20/30 | Sent on start | Server duration is a literal. Level is a free string up to 64 chars, not an enum | No | Existing per request |
| Start matching | Click start | Interests, proficiency, duration | `POST /matching/start` selects the topic, writes the ticket, may create a match | Auth required. Active match returns the existing match instead of a second one. Blocks and self-match enforced in SQL | Response is HTTP. Partner notify is `/ws/matching` | **Existing** |
| Topic wheel | Animates after start returns | `wheel_topics`, `selected_topic` from the server | Selection already happened in `start_matching` | Wheel must not call a second picker | Animation is local. Result is server data | Existing. Spin starts only after Start Matching |
| Searching | Wait, cancel | Ticket, 90s timeout | `GET /matching/status` poll every 3s. `POST /matching/cancel` | Expiry marks the ticket expired | `/ws/matching` events `match_found`, `match_cancelled` | Existing. Closing the socket also cancels the ticket |
| Match found | Review partner, topic, duration | Partner id, name, proficiency, shared topic | Included in start/status | Partner is the other participant only | Yes | Existing |
| Enter call | Join video | Local camera/mic, remote SDP | `GET /matching/matches/{id}`. Signaling `/ws/matches/{id}` | Membership required or socket closes 4403 | WebRTC mesh | Existing signaling. Media path is browser-to-browser |
| End call | End for both | Match id | `POST /matching/matches/{id}/end` writes history for both users | Participant only | Broadcast `match_ended` | Existing |
| Block | Block partner | `blocked_user_id` | `POST /matching/block` | Cannot block self. Ends the active match between the pair | Match row updated. History row is **not** written on this path | Existing block, incomplete history |

Camera permission failures are local (`useMediaPreview`): idle, requesting, ready, denied, unavailable, error.

## Solo Practice

`/dashboard/solo-practice`, `SoloPracticeWorkspace`.

| UI feature | User action | Data | Backend | Realtime | Status |
|---|---|---|---|---|---|
| Category picker | Choose interests for the next topic | Categories | Used as query params | No | Existing |
| Generate topic | New prompt | Optional exclude id | `POST /topics/random` | No | Existing. If the flag were off, client catalog would be used. The flag is on |
| Camera and mic | Enable devices | `getUserMedia` | None. Consent is the browser | No | Existing. Tracks stop on end |
| Start / pause / resume | Control a local timer | Elapsed seconds | None until end | No | Local. Pause is not stored |
| End session | Save | topic id, label, category, prompt, duration, camera used, mic used | `POST /sessions/solo` inserts `solo_sessions` and `speaking_sessions` | No | Existing. Duration is client-supplied (1–7200) |
| Summary | Read result, practice again, open progress | Saved or error | — | No | Existing |
| AI feedback panel | Read why feedback is absent | Static explanation | Would need transcription and a feedback service | No | **Missing on purpose.** `aiFeedback` is false. Do not invent scores |

## Practice rooms

| UI feature | Route / component | User action | Data | Backend | Authz | Realtime | Status |
|---|---|---|---|---|---|---|---|
| Room list | `/dashboard/rooms` | View rooms the user belongs to | Name, status, count, role | `GET /rooms` | Cookie. Only rooms where the user is a participant or creator | No | Existing |
| Create room | `CreateRoomDialog` | Name and create | Name 2–80 | `POST /rooms` creates lobby, creator row, invite token, 24h expiry | Cookie | No | Existing |
| Copy / share invite | `InviteFriends` | Copy link `/join/{token}` | Token from room payload | Token was minted at create | Any member who can see the room currently receives the token | No | Existing. Token is not hashed |
| Invite preview | `/join/[token]` | Open link | Name, host, count, capacity, can_join | `GET /rooms/invite/{token}` | Optional auth. Does not add membership | No | Existing. 404 invalid, 410 ended or expired |
| Join | join page | Accept invite | Token | `POST /rooms/invite/{token}/join` | Must be logged in. 409 when 4 active members | Broadcast `room_updated` | Existing. Fifth person rejected on the server |
| Lobby | meeting page before enter | See who is in the room, preview camera | Participants, local media | `GET /rooms/{public_id}` | Member only, else 403 | Room socket after connect | Existing |
| Enter meeting | `MeetingWorkspace` | Leave lobby | — | `POST /rooms/{id}/enter` sets participant `in_meeting` | Member | `participant_entered` | Existing |
| Start session | creator control | Move room from lobby to active | — | `POST /rooms/{id}/start` | Creator only, else 403 | `room_started` | Existing. Wheel stays locked until this |
| Shared wheel | `SharedTopicWheel` | Spin after the meeting is active | Optional categories | `POST /rooms/{id}/spin` stores one topic | Member who is `in_meeting`. 409 if lobby or a spin is in progress | `wheel_spin_started` with the same topic and slice list | Existing. All clients animate that payload |
| Video grid | `VideoParticipantGrid` | See up to four people | Local and remote streams | `/ws/rooms/{public_id}` SDP relay | Member, and room not ended | WebRTC | Existing signaling |
| Mute, camera, screen | `MeetingControls` | Toggle tracks | `media_state` | Relayed, not stored in SQLite | Member | Yes | Existing ephemeral state |
| Leave | non-creator, or creator leaving without ending | Mark left | — | `POST /rooms/{id}/leave` | Member | `participant_left` | Existing. Does not end the room |
| End for everyone | creator | End | — | `POST /rooms/{id}/end` writes `speaking_sessions` if the meeting had started | Creator only | `room_ended` | Existing |
| Reconnect | refresh or socket drop | Rejoin | — | HTTP state is durable. Socket presence is not | Member check again | New socket replaces the old one for that user id | Partial. Media must be renegotiated. Membership is not removed on socket drop |

## AI assistant

| UI feature | Component | User action | Data | Backend | Status |
|---|---|---|---|---|---|
| Suggested prompts | `SuggestedPrompts` | Fill the composer | Five static strings | None | Static |
| Send message | `ChatInterface` | Submit text | Bounded history + prompt | Authenticated `POST /api/v1/assistant/chat`; OpenRouter-compatible provider configured by backend environment | **Implemented.** Real provider call verified with `openrouter/free`; history is client-supplied and not persisted |
| Retry | chat | Retry last prompt | Same | Same | Implemented in the UI; retries the prior prompt |
| Daily tip on overview | context panel | Read | Rotating static tips | None | Static. Not personalized |

No streaming socket is justified until a provider exists. Request/response is enough for the first assistant version. Streaming can be added later.

## Messages

| UI feature | Component | User action | Data | Backend | Status |
|---|---|---|---|---|---|
| Thread list and search | `ConversationList` | Filter | Partner, last topic, preview, unread | `GET /messages/threads` | **Missing.** Client returns `available: false` and no threads |
| Open thread | `ConversationPanel` | Read | Messages | `GET /messages/threads/{id}` | Missing |
| Send | composer | Submit text | thread id, body | `POST` plus a realtime channel | **Missing.** Error is shown. Nothing is stored |

Recent speaking sessions on Overview and Progress are not this inbox. Do not overload `speaking_sessions` into a chat log.

## Progress

| UI feature | Component | User action | Data | Backend | Status |
|---|---|---|---|---|---|
| Totals and streak | `ProgressOverview` | View | Counts from `speaking_sessions` | `GET /sessions/progress` | Existing |
| Week chart | `ActivityChart` | View | Mon–Sun minutes | Same | Existing. Empty week is zeros, not fake bars |
| Recent sessions | progress page | View | Type, partner label, topic, date, minutes | Same | Existing |
| Vocabulary | progress page | View | Always `[]` | Would need items produced by a real analyzer or explicit user save | **Missing** |
| AI feedback history | progress page | Link to assistant | Always `[]` | Same rule as solo feedback | **Missing** |
| Loading | progress and overview | — | Skeleton / loading flag | — | Existing |

## Capability flags versus calls

| Flag | Value | UI behavior |
|---|---|---|
| `auth` | true | Forms call `/auth/*` |
| `topics` | true | `fetchRandomTopic` uses the API |
| `rooms` | true | Room screens call `/rooms` |
| `solo` | true | End session posts `/sessions/solo` |
| `matching` | true | Speak page calls `/matching` |
| `progress` | true | Overview and progress call `/sessions/progress` |
| `aiFeedback` | false | Solo summary explains that analysis is not connected |
| `assistant` | false | Chat errors instead of a scripted reply |
| `messages` | false | Inbox explains it is not connected |
| `profileUpdate` | false | Settings copy says sync is not connected. The flag itself is not checked inside `SettingsView` |

## Interactions with no backend

1. Settings save (profile, goals, interests, duration, notifications, privacy).
2. Email change and password change.
3. Password reset.
4. Assistant send and retry.
5. Message list and send.
6. Vocabulary and speaking-feedback history.
7. Notification delivery for the three toggles.
8. Enforcement of “share proficiency” and “show online”.
9. Marketing preview wheel (intentionally local).
10. Help dialog content.

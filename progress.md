# Let'sSpeak — Landing Page Progress

> Note: the pre-existing root `PROGRESS.md` was empty (0 lines) and `AGENTS.md` was also
> empty. This file (`progress.md`, per the task brief) is the living log. History is
> append-only; nothing below is deleted or rewritten to hide failures.

## 2026-12-07 — Discovery & source verification (before any edits)

### Repository inspection
- Monorepo: pnpm + Turborepo. `apps/web` = Next.js 15.5 App Router (React 19, TS),
  `apps/api` = FastAPI (only `GET /health` existed).
- No Tailwind CSS installed/configured (brief assumed it). Existing convention is plain
  CSS (`apps/web/src/app/globals.css`). Decision: hand-authored CSS design system,
  no new styling dependency.
- No authentication anywhere (no endpoints, no screens, no deps).
- CodeRabbit CLI is installed (`coderabbit`, `cr`). GSD folders contain only
  templates/examples (no active phase) — noted, proceeding with this log as the plan.
- `progress.md` did not exist; `PROGRESS.md` existed but empty.

### KageLandingPage source retrieval & verification
- Fetched `https://threeui.com/source-code/kage-landing-page.json` (schemaVersion 1,
  id `kage-landing-page`) and `https://threeui.com/landing-pages/kage.html`.
- Registered files (8) and assets (14) listed with SHA-256. Canonical source
  `public/landing-pages/kage.html` expected SHA-256 `c8e06b90397a…` (matches brief).
- npm package `@designcodeio/threeui@1.2.0` tarball inspected. Verified **every**
  registered hash against the package contents:
  - `kage.html` c8e06b90397a… ✅ byte-exact
  - `fonts.css`, `three.min.js` ✅
  - all 14 webp assets ✅
  - TS sources (`LandingPages.tsx`, `pageTypography.ts`, `pageRecipes.ts`,
    `LandingPageFrame.tsx`, `threeui.css`) — hashes of JSON `code` fields ✅
- Integration facts learned from the real package (not assumed):
  - `KageLandingPage` renders `LandingPageFrame`, which loads `/landing-pages/kage.html`
    in a sandboxed iframe (`allow-scripts allow-same-origin …`). This is the component's
    own transport — using it is the mandated integration, not an iframe-to-docs substitute.
  - The iframe assets must be served at root-relative `/landing-pages/…`; package README
    instructs copying needed files from `node_modules/@designcodeio/threeui/lib-dist/assets/`
    into the app's `public/` directory. That is the plan.
  - Supported props (`LandingPageProps & PageTypographyProps`): className, style, srcDoc,
    and typography controls (headingFont, bodyFont, headingWeight, bodyWeight,
    primaryColor, headingSize, bodySize, headingLetterSpacing). **No copy/content props.**
    Per the brief: preserve the Kage source untouched; build Let'sSpeak marketing
    sections around it. Brief's prop values equal the KAGE_TYPOGRAPHY authored defaults.
  - Peer deps: react >=18 <20 ✅, three >=0.149 <1 (package bundles its own three128/165
    deps; kage.html loads its bundled `three.min.js`).

### Plan
1. Install `@designcodeio/threeui`, copy verified assets to `apps/web/public/landing-pages/`.
2. `Scene` client component with exact brief props inside `.shader-frame`; hero overlay.
3. Marketing sections: nav, hero, problem, how-it-works (functional topic wheel),
   features, AI assistant, FAQ, final CTA, footer.
4. Auth: minimal real FastAPI backend (stdlib password hashing, sqlite, httpOnly
   session cookie) + `/login`, `/signup`, `/dashboard` screens. No fake success paths.
5. Build, run, browser-verify (desktop/tablet/mobile, console, network), CodeRabbit.

## Implementation log

### Assets & dependency
- Installed `@designcodeio/threeui@1.2.0` in `apps/web` (pnpm).
- Copied byte-verified assets into `apps/web/public/landing-pages/`:
  `kage.html` (sha256 `c8e06b90397a…` re-verified after copy), `three.min.js`
  (`8a5f7249903b…`), `fonts.css`, 4 generated + 10 foreground webp assets (3.5 MB total).
- Root barrel import problem: `import … from "@designcodeio/threeui"` drags the whole
  164-component library into webpack; unrelated components use Vite-style asset
  modules → `Module not found: Invalid generator object`. Fixed with
  `experimental.optimizePackageImports: ["@designcodeio/threeui"]` in
  `apps/web/next.config.ts` — the exact brief snippet (root import + `style.css`)
  now compiles and bundles only the Kage graph. No component source modified.

### Frontend (Next.js App Router)
- `src/app/layout.tsx` — Onest + Instrument Serif via `next/font/google`; metadata
  “Let'sSpeak — Speak more. Think faster. Become fluent.”
- `src/app/globals.css` — bespoke dark-editorial design system (no Tailwind exists
  in this repo; plain CSS is the existing convention). Kage palette tokens
  (ink/bone/vermilion), paper sections for contrast, responsive breakpoints,
  `prefers-reduced-motion` support, visible focus states.
- `src/components/SiteNav.tsx` — fixed nav (Home / How It Works / Features /
  Why Let'sSpeak / FAQ; Log In + Get Started), solidifies on scroll, mobile menu.
- `src/components/Scene.tsx` — client component, exact brief integration
  (`KageLandingPage` with the 8 configured props inside `.shader-frame`,
  `@designcodeio/threeui/style.css` imported).
- `src/components/Hero.tsx` — full-screen hero over Kage's sanmon artwork
  (same asset set), brief headline/support copy/CTAs, three-step footer strip.
- `src/components/Experience.tsx` — framed live Kage embed section with skip-ahead
  caption. Rationale: the component exposes no copy props, and embedding it as the
  hero background would stack its internal nav/headline under ours and trap page
  scroll. The framed embed preserves every scroll scene and interaction intact.
- `src/components/Problem.tsx` — “You know English. But do you speak it?”
  storytelling section with the five difficulties as numbered editorial rows.
- `src/components/HowItWorks.tsx` + `TopicWheel.tsx` — three steps and a
  **functional** wheel: 8 interest categories × 8 topics, real spin physics
  (rotation state, pointer math), starter prompt per topic, `aria-live` result,
  disabled-while-spinning. Runs client-side; labelled as a preview.
- `src/components/Features.tsx` — six features as numbered hairline rows:
  Personalized Topic Wheel, Smart Matching, Live Video, AI Assistant,
  Match History, AI Feedback. No fake stats/testimonials anywhere.
- `src/components/AiAssistant.tsx` — “Your personal English companion.” with
  capabilities list and a clearly labelled illustrative example exchange.
- `src/components/Faq.tsx` — accessible native `<details>` accordion (6 Qs).
- `src/components/FinalCta.tsx` — lantern-court backdrop, “Your English
  deserves to be heard.” → `/signup`.
- `src/components/Footer.tsx` — product/company/legal columns. Privacy/Terms
  rendered as disabled “coming soon” text — no invented legal pages.

### Authentication (frontend)
- `src/lib/auth.ts` — typed client for `/auth/*`; `credentials: "include"`;
  parses FastAPI string/array `detail`; network failure → honest
  “can't reach the server” error. No tokens/passwords stored client-side.
- `src/components/auth/{SignupForm,LoginForm,PasswordField,TextField,validation}.tsx`
  — full-name/email/password/confirm, per-field validation with
  `aria-invalid`/`aria-describedby`, password visibility toggles, loading
  spinners, server-error mapping, cross-links. Forgot-password shown only as
  clearly-marked unavailable text (no reset workflow exists).
- `src/app/{login,signup}/page.tsx` — split cinematic shell
  (`AuthShell`) using Kage lantern/moonwater artwork.
- `src/app/dashboard/page.tsx` + `DashboardClient` — verifies session via
  `GET /auth/me`; 401 → `/login`; shows account + logout. Login/signup pages
  likewise redirect already-authenticated users to `/dashboard`.

### Authentication (backend, `apps/api/app/auth.py`) — did not exist, now real
- SQLite (stdlib) at `LETSPEAK_DB_PATH` (default `apps/api/data/letspeak.db`, gitignored).
- Passwords: PBKDF2-HMAC-SHA256, 600k iterations, per-user salt. Session tokens:
  random, stored SHA-256-hashed, 7-day expiry, httpOnly + SameSite=Lax cookie
  (`LETSPEAK_COOKIE_SECURE=1` in production). Generic login failure message +
  dummy-hash verify to avoid account enumeration via timing/message.
- Endpoints: `POST /auth/signup` (201, sets cookie; 409 duplicate; 422 invalid),
  `POST /auth/login`, `GET /auth/me`, `POST /auth/logout` (204, revokes session).
- CORS restricted to web origin(s) via `LETSPEAK_CORS_ORIGINS`.
- `ruff` + strict `mypy` pass. Verified live with curl (see verification below).

### Tooling fixes along the way
- `eslint.config.mjs`: added `public/**` to ignores (copied third-party Kage
  assets incl. `three.min.js` must not be linted/modified — lint went from
  1431 problems in that file to clean).
- Footer internal links switched to `next/link` (lint rule).
- API: `Annotated[..., Depends(...)]` pattern; `lastrowid` None guard.

### Checks so far
- `pnpm --filter @letspeak/web typecheck` ✅ · `lint` ✅ · `build` ✅
  (routes: `/`, `/login`, `/signup`, `/dashboard`)
- API `ruff check` ✅ · `mypy` (strict) ✅ · live curl auth flow ✅
  (signup 201+cookie, duplicate 409, short password 422, wrong login 401,
  good login 200, `/me` 200 with cookie / 401 without & after logout,
  logout 204, DB contains only PBKDF2 hashes — no plaintext)
- Browser verification: in progress (desktop/tablet/mobile screenshots,
  console, wheel interaction, forms).
- CodeRabbit: pending (see below).
- Known limitations: no password-reset flow, no email verification, no rate
  limiting on auth endpoints, dashboard is account-only (speaking features
  not yet built — stated honestly on the page).


---

# letspeak — Main Application Dashboard UI (Phase 2)

## 2026-12-07 — Discovery & Technical Plan

### Existing State Verified
- Frontend (`apps/web`): Next.js 15.5.6 App Router, React 19.1.1, TypeScript, plain CSS (`globals.css` with `--ink`, `--bone`, `--vermilion`, `--paper`, Onest + Instrument Serif fonts). No Tailwind CSS and no `lucide-react` installed.
- Backend (`apps/api`): FastAPI + SQLite (`app/auth.py`, `app/main.py`) with `GET /health`, `POST /auth/signup`, `POST /auth/login`, `GET /auth/me`, `POST /auth/logout`.
- User schema from `/auth/me`: `{ id, full_name, email }`.
- Backend endpoints for topics, partner matching, WebRTC/video, AI assistant chat, partner messaging, progress history, and user profile updates do **not** exist yet.
- CodeRabbit CLI (`coderabbit` / `cr`) is available locally. Graphify is not installed as a project graph.

### Architecture & Implementation Plan
1. **Integration & Data Boundaries (`apps/web/src/lib/`)**:
   - `lib/api/capabilities.ts`: Explicit backend capability flags so UI never triggers spurious 404 network errors for unimplemented endpoints.
   - `lib/api/topics.ts`: Topic catalog (9 categories × 6–8 topics with conversation prompts) + pure selection helper ensuring the wheel only selects from user-chosen interests.
   - `lib/api/matching.ts`, `lib/api/assistant.ts`, `lib/api/messages.ts`, `lib/api/progress.ts`: Cleanly separated async service boundaries returning honest empty/unavailable states until FastAPI routes are built.
   - `lib/storage/preferences.ts`: Client-side preference store (proficiency level, speaking goals, selected interests, preferred duration, bio, notification/privacy/appearance settings) with safe SSR-guarded `localStorage` persistence and clear UI labeling.
   - `lib/hooks/useDashboardUser.ts` & `lib/hooks/usePreferences.ts`: Reusable hooks separating state/API logic from UI components.
2. **Icons & Shared Shell (`apps/web/src/components/`)**:
   - `components/icons/AppIcons.tsx`: Crisp, uniform 1.5px-stroke SVG icon set (since `lucide-react` is not a dependency).
   - `components/dashboard/DashboardShell.tsx`, `DashboardSidebar.tsx`, `UserProfileMenu.tsx`, `HelpSupportDialog.tsx`: Authenticated shell with collapsible desktop sidebar, mobile navigation drawer, lowercase `letspeak` typographic brand mark, Help & Support dialog, session check (`fetchMe()`), and logout.
3. **Dashboard Routes (`apps/web/src/app/dashboard/`)**:
   - `layout.tsx` + `dashboard.css`: Scoped `.ls-app` dashboard design system preserving `letspeak` dark editorial aesthetic + warm paper contrast for the centerpiece wheel, plus light/paper theme support in Appearance settings.
   - `/dashboard` (`page.tsx`): Overview with Welcome Header (authenticated name, live date, `Start Speaking` CTA), Speaking Overview (honest 0/empty metrics), Spin & Match centerpiece (`TopicWheel`), Recent Conversations empty state, and contextual right panel (AI Companion tip + active preferences summary).
   - `/dashboard/speak` (`page.tsx`): Dedicated Speak & Match workspace with 9-category `InterestSelector`, interactive `TopicWheel`, `SelectedTopic`, proficiency & duration controls, and `MatchingStatus` (searching animation, selected topic, cancel matching, honest backend-unavailable handling—never faking a partner or video call).
   - `/dashboard/assistant` (`page.tsx`): AI Assistant ("Your English companion.") with `ChatInterface`, `SuggestedPrompts`, `ChatMessage`, `ChatInput`, loading & honest service-unavailable error handling.
   - `/dashboard/messages` (`page.tsx`): Messages workspace with `ConversationList`, search filter, `ConversationPanel`, responsive split layout, and honest empty/unavailable states.
   - `/dashboard/progress` (`page.tsx`): My Progress with `ProgressOverview`, `ActivityChart` (honest 7-day empty chart frame), vocabulary & AI feedback empty states.
   - `/dashboard/settings` (`page.tsx`): Profile, Learning Preferences, Account, and Appearance settings with validation, save states, and instant theme switching.
4. **Verification**:
   - `pnpm typecheck`, `pnpm lint`, `pnpm build`, API checks (`ruff`, `mypy`), live browser verification across desktop (`1440px`), laptop (`1280px`), tablet (`768px`), mobile (`390px`, `360px`), console/network inspection, and CodeRabbit CLI review.

Status: IN PROGRESS


---

# letspeak — Solo Practice & Group Practice Rooms Expansion (Phase 3)

## 2026-12-07 — Architecture & Expansion Plan

### Infrastructure Assessment
- **Database**: `apps/api` uses SQLite (`apps/api/data/letspeak.db` / `LETSPEAK_DB_PATH`). No PostgreSQL or Redis is configured. We will centralize SQLite WAL + foreign-key + `BEGIN IMMEDIATE` transactions in `apps/api/app/db.py` to enforce atomic room capacity (`MAX 4`), room membership, matching queues, and session persistence.
- **Real-Time Media & Signaling**: No LiveKit server or WebRTC stack existed. `uvicorn[standard]` already includes `websockets 17.4`. We will implement authenticated FastAPI WebSockets (`/ws/rooms/{public_id}`, `/ws/matching`, `/ws/matches/{match_id}`) + browser mesh WebRTC (`RTCPeerConnection`), ideal for 1-on-1 Speak & Match and 2–4 person Practice Rooms.
- **Frontend Styling**: Plain CSS design system (`apps/web/src/app/dashboard/dashboard.css` + `globals.css`; Tailwind is not installed in this repo).

### Execution Stages
1. **Backend Core (`apps/api`)**:
   - `app/db.py`: Shared SQLite schema (`practice_rooms`, `room_participants`, `matching_queue`, `speaking_matches`, `solo_sessions`, `speaking_sessions`, `user_blocks`).
   - `app/services/topic_service.py` + `app/routers/topics.py`: Authoritative backend topic catalog & `secrets`-backed selection.
   - `app/services/room_service.py` + `app/routers/rooms.py` + `app/websocket/room_events.py`: Private rooms, unpredictable `invite_token`, atomic 4-participant enforcement, lobby/active/ended lifecycle, WebRTC signaling, and server-authoritative synchronized Shared Topic Wheel.
   - `app/services/matching_service.py` + `app/routers/matching.py`: Corrected matching-first workflow (queue -> backend topic selection -> compatible matching -> 1-on-1 WebRTC signaling -> timeout/cancel/block).
   - `app/routers/sessions.py`: Real Solo Practice and group/match session recording + `GET /sessions/progress` feeding Overview and My Progress.
2. **Frontend Integration & Components (`apps/web`)**:
   - Update `DashboardSidebar.tsx` to the 7-item navigation (Overview, Speak & Match, Solo Practice, Practice Rooms, AI Assistant, Messages, My Progress).
   - Shared WebRTC hook (`lib/hooks/useWebRTC.ts`) + API clients (`lib/api/rooms.ts`, `lib/api/matching.ts`, `lib/api/progress.ts`).
   - Solo Practice (`/dashboard/solo-practice`): Explicit-permission camera/mic studio, topic selector, timer/pause/resume, clean media track stop, honest AI-feedback availability state.
   - Practice Rooms (`/dashboard/rooms`, `/dashboard/rooms/[roomId]`, `/join/[token]`): Create room, invite link copy/share, token validation & auth redirect (`?next=`), lobby, Google Meet-inspired 1–4 video grid, synchronized Shared Topic Wheel (locked until creator starts), creator End Meeting vs Leave Meeting.
   - Speak & Match (`/dashboard/speak`): Corrected matching-first flow with backend-selected topic spin, real queue/match notifications, and 1-on-1 WebRTC video call.
3. **Verification**:
   - Backend unit/integration tests (`pytest` / `TestClient` + `websockets` covering 4-person cap & 5th rejection, invalid/expired invites, synchronized wheel, matching rules).
   - `ruff`, `mypy`, `pnpm typecheck`, `pnpm lint`, `pnpm build`.
   - Real multi-client headless Chrome browser verification (Solo camera permissions/cleanup, 2-4 client room join + 5th client rejection + synchronized wheel, 2-client Speak & Match queue + match + video call).
   - CodeRabbit review.

Status: IN PROGRESS

2026-12-08
Task: Project setup and local startup
Status: IN PROGRESS
Files modified: progress.md
Implementation details: Installed JavaScript workspace dependencies with pnpm 10.24.0 from the existing lockfile. Python API dependency installation is underway with uv and a compatible Python 3.14 interpreter. No application source files were changed.
Commands executed: pnpm install (completed successfully); UV_CACHE_DIR=/private/tmp/letspeak-uv-cache uv sync (in progress).
Tests performed: None yet. Installation is not the same as runtime verification.
Test results: Pending.
Bugs discovered: The system python3 is 3.9.6 and is below the project minimum; uv selected Python 3.14.3. Initial uv cache location was not writable in this environment, so the cache was redirected to /private/tmp.
Bugs fixed: None.
CodeRabbit findings: Not applicable; no application code changes.
Remaining issues: Finish uv sync, start frontend and API, and verify their local endpoints.
Next development step: Complete Python dependency installation, then run both development servers and check health responses.

2026-12-08
Task: Project setup and local startup
Status: TESTED
Files modified: progress.md
Implementation details: Installed all JavaScript and Python dependencies. Started the Next.js development server at http://127.0.0.1:3000 and FastAPI at http://127.0.0.1:8000. API startup initialized the SQLite database. Both servers remain running in the development sessions.
Commands executed: pnpm install; UV_CACHE_DIR=/private/tmp/letspeak-uv-cache uv sync; Next.js dev server; uvicorn app.main:app --reload --host 127.0.0.1 --port 8000; curl checks for both services.
Tests performed: HTTP availability check for the web root and API health route.
Test results: Web returned HTTP 200. API /health returned {"status":"ok"}. No automated test suite or build checks were run.
Bugs discovered: Local network checks from the restricted command environment could not access the servers; the checks succeeded with approved local network access.
Bugs fixed: None.
CodeRabbit findings: Not run; this setup task made no application code changes.
Remaining issues: None for local startup. Runtime sessions are attached to this Codex session and may stop when the session ends.
Next development step: Open http://127.0.0.1:3000 to use the web app; API docs are at http://127.0.0.1:8000/docs.

2026-12-08
Task: Codebase understanding, Graphify analysis, and backend architecture planning
Status: COMPLETED (analysis and planning documents only)
Files created:
- docs/architecture/codebase-audit.md
- docs/architecture/ui-to-backend-map.md
- docs/architecture/backend-architecture.md
- docs/architecture/implementation-roadmap.md
- graphify-out/ (generated knowledge graph; not application code)
Files modified: progress.md
Implementation details: Read AGENTS.md, progress history, root workspace config, frontend routes/components, and the FastAPI app. No APIs, models, migrations, or frontend behavior were changed. GSD planner skill was used to shape the roadmap. Executable GSD plans were not created and the executor was not run.
Graphify: The `graphify` command was not on PATH and `python3 -m pip show graphify` found nothing. Installed the official package `graphifyy` 0.9.128 with `uv tool install graphifyy` (binary at `~/.local/bin/graphify`). Did not run `graphify install` (that writes agent skill files). Ran `graphify extract . --code-only` and `graphify cluster-only . --no-label` at the repo root. Result: 769 nodes, 2032 edges, 27 communities, 0 import cycles, graph written for commit ba36813. Report: graphify-out/GRAPH_REPORT.md. Queries covered auth/session, matching, and rooms. Conclusions were checked against source. The graph is an aid, not the authority.
Decisions:
- Do not rebuild auth, topics, solo history, matching, rooms, or WebRTC signaling. They already exist.
- Next product slice is durable user profile/settings, which the UI currently stores only in localStorage.
- Keep SQLite and FastAPI WebSockets for app events. Do not add Redis, PostgreSQL, or a custom media server in that slice.
- Video media stays browser WebRTC (STUN-only mesh today). LiveKit or TURN is a later reliability phase, separate from room membership.
- Room capacity and shared topic selection stay server-enforced. Invite tokens should be hashed in a later hardening phase.
- Assistant, messages, vocabulary, and AI feedback stay unimplemented until a real producer exists.
Unknowns and blockers:
- No TURN or media vendor is configured, so some networks will fail calls. Not measured in this task.
- Matching has a queue upsert race and block-without-history behavior documented but not fixed.
- `grapify` in apps/web/package.json is an unused dependency and is not Graphify.
- API env vars have no apps/api/.env.example.
- This pass did not re-run the app, the unittest module, typecheck, or a browser session.
CodeRabbit findings: Not run. Not applicable. Documentation and a generated graph only. No application logic diff.
Remaining issues: Implementation is waiting for approval. graphify-out/ is local analysis output and was not committed.
Next development step: After approval, implement GET/PATCH profile persistence for the settings screen (roadmap Phase 1). Do not start matching, rooms, video, or AI work in that change.

2026-12-08
Task: Backend architecture and implementation review
Status: IN PROGRESS
Files modified: progress.md
Implementation details: Read AGENTS.md, README.md, progress.md, and all files under docs/architecture before implementation. Consulted the available Graphify report and verified its relationship findings against source. GSD CLI and Graphify CLI are not available in this environment; .gsd contains templates and examples only. The architecture roadmap recommends moving current code incrementally, adding user profile persistence, and hardening current flows rather than scaffolding unused modules.
Plan: First move the shared authenticated-user schema/dependency to app/core/security.py without changing endpoint behavior. Add the documented authenticated profile GET/PATCH slice using new profile, interest, and goal tables, env documentation, and CORS PATCH support. Fix the matching insert SQL binding defect and block-session history gap identified by source review. Add focused API regression coverage and run backend tests, Ruff, and strict mypy. Do not add provider-dependent assistant, messages, mail, Redis, PostgreSQL, or media-server features without configured integrations.
Files planned: apps/api/app/core/security.py; apps/api/app/modules/users package; apps/api/app/db.py; existing API routers/services; apps/api/tests/test_api_e2e.py; apps/api/.env.example; apps/api/app/main.py.
Tests performed: Baseline backend tests, Ruff, and mypy pending.
Test results: Pending.
Bugs discovered: Matching create SQL has a placeholder/parameter mismatch. Blocked active matches do not write speaking history. User profile settings have no server persistence.
Bugs fixed: None yet.
CodeRabbit findings: Review tool availability pending.
Remaining issues: Baseline validation and implementation.
Next development step: Run baseline backend tests and static checks before editing.

2026-12-08
Task: Backend architecture and implementation review
Status: IN PROGRESS
Files modified: progress.md
Implementation details: Baseline validation completed. The existing end-to-end suite passes when run with local port permission. Strict mypy passes. Ruff reports one pre-existing BLE001 issue in the test server startup loop. Source re-check corrected an initial suspected match INSERT defect: its nine placeholders correctly match its nine parameters, and the existing match test exercises that path. No SQL change will be made there.
Commands executed: uv run python -m unittest discover -s tests -v (with approved local networking); uv run ruff check .; uv run mypy app.
Tests performed: Existing API end-to-end suite (3 tests).
Test results: 3 tests passed. Baseline Ruff failed on broad Exception handling in tests/test_api_e2e.py. Baseline mypy passed.
Bugs discovered: Profile preferences are not persisted. Blocking an active match ends it without writing progress history. Solo session recording accepts unknown topic ids and trusts client-supplied topic text. Matching always returns partner proficiency regardless of the profile privacy flag.
Bugs fixed: None yet. The earlier suspected SQL parameter issue was disproved and is not treated as a bug.
CodeRabbit findings: CodeRabbit CLI and MCP review integration are unavailable in this environment.
Remaining issues: Implement the scoped backend changes, targeted tests, and manual review.
Next development step: Add shared core security/config modules and authenticated user profile persistence.

2026-12-08
Task: Backend architecture and implementation review
Status: IN PROGRESS
Files created: apps/api/app/core/__init__.py; apps/api/app/core/config.py; apps/api/app/core/security.py; apps/api/app/modules/__init__.py; apps/api/app/modules/users/__init__.py; apps/api/app/modules/users/router.py; apps/api/app/modules/users/schemas.py; apps/api/app/modules/users/service.py; apps/api/.env.example
Files modified: apps/api/app/auth.py; apps/api/app/db.py; apps/api/app/main.py; apps/api/app/routers/matching.py; apps/api/app/routers/rooms.py; apps/api/app/routers/sessions.py; apps/api/app/routers/topics.py; apps/api/app/services/matching_service.py; apps/api/app/services/room_service.py; apps/api/app/services/topic_service.py; apps/api/tests/test_api_e2e.py; progress.md
Implementation details: Extracted the shared authenticated-user model, cookie handling, and session lookup to app/core/security.py. Added centralized CORS and secure-cookie configuration. Added authenticated GET/PATCH /users/me/profile backed by user_profiles, user_interests, and user_goals, with server validation and transaction-safe updates. Matching now honors saved proficiency privacy. Match session history uses one transaction helper for normal end and block. Solo session recording rejects unknown topic ids and records canonical topic data. Added env example. Test coverage now includes profile defaults, patch validation, isolation, canonical topics, privacy, and block history. Corrected the profile initializer to seed defaults only when the profile row is first created so clearing goals persists.
Commands executed: Baseline test, Ruff, and mypy; implementation commands are being verified.
Tests performed: Focused API tests and static checks pending.
Test results: Pending.
Bugs discovered: Initial source suspicion about the match INSERT count was disproved by checking its exact placeholders and parameters. Confirmed behavioral gaps addressed in this slice: no profile persistence, client-trusted solo topic metadata, ignored proficiency privacy, and no speaking history on block.
Bugs fixed: The above confirmed behavior gaps have implementation changes; validation pending.
CodeRabbit findings: CodeRabbit CLI and review integration unavailable here; manual source review is in progress.
Remaining issues: Run and resolve Ruff, strict mypy, and the API end-to-end suite; inspect final diff.
Next development step: Run the changed backend checks and fix any regressions.

2026-12-08
Task: Backend architecture and implementation review
Status: TESTED
Files created: apps/api/.env.example; apps/api/app/core/__init__.py; apps/api/app/core/config.py; apps/api/app/core/security.py; apps/api/app/modules/__init__.py; apps/api/app/modules/users/__init__.py; apps/api/app/modules/users/router.py; apps/api/app/modules/users/schemas.py; apps/api/app/modules/users/service.py
Files modified: apps/api/app/auth.py; apps/api/app/db.py; apps/api/app/main.py; apps/api/app/routers/matching.py; apps/api/app/routers/rooms.py; apps/api/app/routers/sessions.py; apps/api/app/routers/topics.py; apps/api/app/services/matching_service.py; apps/api/app/services/room_service.py; apps/api/app/services/topic_service.py; apps/api/app/websocket/room_events.py; apps/api/tests/test_api_e2e.py; progress.md
Implementation details: Shared auth identity/session helpers and environment settings now live in app/core. Added transactional, per-user profile GET/PATCH persistence with field validation, bounded interests/goals, safe static SQL mappings, user isolation, and default preferences. Added CORS PATCH and an API environment example. Matching respects the proficiency privacy preference. Match end and block share one history writer; block informs both connected clients and closes the signaling channel. Solo sessions validate topic ids against the authoritative catalog and save canonical topic text. Profile defaults are seeded only when the profile is first created.
Commands executed: uv run --no-sync ruff check .; uv run --no-sync mypy app; uv run --no-sync python -m unittest discover -s tests -v; uv run --no-sync python -m compileall -q app; git diff --check; live curl checks for /health, /openapi.json, and PATCH CORS preflight.
Tests performed: API end-to-end suite (4 tests), Ruff, strict mypy, compile check, live API route and CORS checks.
Test results: All 4 end-to-end tests passed. Ruff passed. Strict mypy passed for 22 source files. Compile check passed. Live /health and /openapi.json returned HTTP 200; OpenAPI advertises GET and PATCH /users/me/profile; PATCH preflight returned HTTP 200 and allowed PATCH.
Bugs discovered: No user-profile API or persistence; match blocking skipped progress history and left signaling sockets open; solo-session input accepted forged topic ids and client-supplied topic descriptions; matching responses ignored the proficiency privacy setting. One initial suspected match SQL binding bug was rechecked and was not a defect.
Bugs fixed: Added profile persistence and validation, recorded history on every active match end path including block, sent match-ended and closed live signaling channels, honored proficiency privacy, and validated/normalized solo topics from the server catalog. Narrowed a broad exception handler and closed HTTPError response objects in the end-to-end test harness.
CodeRabbit findings: CodeRabbit could not be run because neither its CLI nor a connected review tool is available in this environment. Manual source and diff review was performed. No unresolved critical or high-severity issue was found in the reviewed changes.
Remaining issues: The frontend settings screen is still backed by localStorage and is not wired to the new profile API. Existing-table schema changes still need a migration runner before they are introduced. Assistant and inbox features remain unavailable until their provider and persistence are implemented. Invite-token hashing remains a roadmap item.
Next development step: Connect the settings client to GET/PATCH /users/me/profile, then continue with the room-invite storage hardening phase.

2026-12-09
Task: Add optional Prisma Postgres infrastructure to the existing FastAPI backend.
Status: IN PROGRESS. SQLAlchemy/Alembic scaffolding and locked dependencies are implemented. Live Prisma database verification remains pending because Prisma MCP tools are unavailable, so the requested workspace ID cannot be confirmed before using the existing local connection.
Files created: apps/api/app/postgres.py; apps/api/alembic.ini; apps/api/alembic/env.py; apps/api/alembic/script.py.mako.
Files modified: apps/api/pyproject.toml; apps/api/uv.lock; apps/api/.env.example.
Implementation: Added synchronous SQLAlchemy 2.0 engine configuration with psycopg, cached engine/session factory, request-scoped session generator, health-checking pool option, hidden SQL parameters, PostgreSQL URL normalization, and clear errors for missing or unsupported URL configuration. Supports LETSPEAK_DATABASE_URL, DATABASE_URL, PRISMA_DATABASE_URL, and the existing DB_CONNECTION setting. Added Alembic environment using the shared Base metadata. .env.example contains only an empty variable; .env is already ignored by .gitignore. Existing application SQLite persistence is unchanged because current services use sqlite3 and the approved architecture keeps SQLite active until service migration.
Migration decision: No initial migration created. There are no SQLAlchemy application models; importing or translating existing SQLite models would invent a schema migration outside this infrastructure task.
Commands executed: uv lock; uv sync; ruff check app/postgres.py alembic; mypy app; python -m compileall -q app alembic; python -m unittest discover -s tests -v; alembic heads; git check-ignore -v apps/api/.env; git diff --check; synthetic URL and engine/session configuration checks.
Tests and checks: Dependency lock and installation succeeded with SQLAlchemy 2.0.59, Alembic 1.20.1, psycopg 3.3.10, and psycopg-binary 3.3.10. Ruff passed after correcting import order. Mypy passed for 23 source files. Compileall passed. All 4 existing backend end-to-end tests passed. Alembic heads loaded successfully and reported no revisions. Synthetic tests passed for supported URL scheme normalization, missing configuration error, hidden SQL parameter settings, and session factory options. The first backend test attempt was blocked by sandbox loopback restrictions; rerunning with approved local socket access passed.
Database validation: Not run. Prisma MCP tools are unavailable in this session, and the earlier setup instruction requires confirming workspace wksp_cmo5eehk407c3zycnlasx6npd before using the provisioned database connection. Therefore SQLAlchemy SELECT 1, Alembic database inspection, and migration execution have not been claimed.
Review: Manual diff/source review completed; no credentials were displayed or added. CodeRabbit CLI/review integration and standalone Graphify/GSD commands were unavailable. Existing architecture docs and source were inspected directly.
Remaining issues: Reconnect Prisma and choose workspace wksp_cmo5eehk407c3zycnlasx6npd, then verify DB connectivity, basic query, and Alembic database inspection against that workspace. No schema migration exists until approved SQLAlchemy models are introduced.
Next step: Recheck Prisma workspace, then perform live DB/Alembic validation without creating application models.

2026-12-09 update
Implementation detail: Prisma direct connection variables LETSPEAK_DIRECT_DATABASE_URL and DIRECT_URL now take precedence for Alembic, while runtime SQLAlchemy continues to prefer LETSPEAK_DATABASE_URL and DATABASE_URL. Prisma documentation was checked and confirms pooled URLs for application traffic, direct URLs for migrations, postgres:// URL form, and required sslmode=require.
Final validation after the URL selection change: ruff check passed; ruff format --check passed; mypy app passed with 23 source files; compileall passed; all 4 backend end-to-end tests passed again; synthetic pooled/direct URL selection checks passed; git diff --check passed; apps/api/.env remains ignored.

2026-12-09
Task: Complete foundation integration across the existing Next.js, FastAPI, PostgreSQL infrastructure, and assistant UI.
Status: IN PROGRESS. Frontend API wiring and the optional authenticated AI assistant are implemented. Live Prisma workspace/database access remains blocked because Prisma MCP tools are unavailable.
Files created: apps/api/app/modules/assistant/__init__.py; apps/api/app/modules/assistant/schemas.py; apps/api/app/modules/assistant/prompts.py; apps/api/app/modules/assistant/provider.py; apps/api/app/modules/assistant/service.py; apps/api/app/modules/assistant/router.py; apps/api/app/run.py; apps/api/tests/test_assistant_provider.py; apps/web/src/lib/api/health.ts; .env.example; docs/architecture/integration-architecture.md; docs/setup/development-setup.md.
Files modified: apps/api/app/core/config.py; apps/api/app/main.py; apps/api/package.json; apps/api/pyproject.toml; apps/api/uv.lock; apps/api/.env.example; apps/api/tests/test_api_e2e.py; apps/web/.env.example; apps/web/src/lib/auth.ts; apps/web/src/lib/api/client.ts; apps/web/src/lib/api/assistant.ts; apps/web/src/components/assistant/ChatInterface.tsx; apps/web/src/components/dashboard/DashboardShell.tsx; apps/web/src/app/dashboard/dashboard.css; README.md; progress.md.
Implementation: Added versioned process health while retaining legacy /health; explicit production CORS origins, secure cookies, disabled production debug, env-based app settings, and uv environment-file loading. The frontend client now uses NEXT_PUBLIC_API_URL (keeping the old variable as fallback), credentialed JSON handling, timeout errors, health status display, and a connected assistant status/chat client. Added authenticated, validated AI chat using a server-owned English-learning prompt and an OpenAI-compatible httpx provider; missing configuration and provider failures return safe 503 errors rather than fabricated responses. Added root and app-specific environment examples with placeholders only. Existing SQLite feature routes remain unchanged; PostgreSQL uses the SQLAlchemy infrastructure already recorded above and is not yet used by product services. Added architecture and development setup documentation.
Dependencies installed: httpx 0.29.0 (locked); prior SQLAlchemy/Alembic/psycopg dependencies remain locked. No Prisma ORM added.
Commands completed so far: uv lock; uv sync; ruff check/format; mypy app; compileall; Python unittest suite; direct local TypeScript and ESLint binaries. Initial pnpm typecheck/lint attempts failed because the pnpm version shim could not fetch/verify its package-manager signature. No pmOnFail bypass was used.
Validation so far: All 4 existing API E2E tests plus 2 new health/assistant E2E and mock-provider tests passed (6 total). Ruff and formatting passed after auto-fixing import order; mypy passed for 30 app source files; TypeScript and ESLint passed when invoked from already-installed binaries. API/database live integration, Next production build, browser interaction, and Prisma workspace verification remain pending.
Security decisions: API keys are kept backend-side, hidden from settings repr, never returned by status, and not logged. Assistant chat requires the existing cookie session. No JWT config was added because auth is opaque cookie sessions. Root .env.example contains illustrative placeholders only; .env patterns are ignored.
Review status: Manual source/diff review continues. CodeRabbit CLI/review tool is unavailable. Graphify report was consulted; standalone Graphify/GSD commands are unavailable in the current PATH.
Remaining blockers: Prisma MCP tool/workspace availability; provider credentials (only if a live AI provider response is required); pnpm version signature fetch failure; remaining build/browser checks.
Next step: Run final Python and web build checks, start API and Next locally using the existing dependencies, verify the browser-to-health path, and record any remaining integration limitations.

2026-12-09 update
Validation completed: root Turborepo lint passed for both apps; root Turborepo typecheck passed for both apps; Next.js production build passed; API Ruff, format check, strict mypy, and compileall passed; 7 backend tests passed. Tests cover the existing API routes, versioned health, credentialed CORS, assistant auth/validation/configuration handling, history size cap, mocked successful provider parsing, and sanitized upstream failure handling.
Browser validation: Started isolated FastAPI and Next.js processes on local test ports with a temporary SQLite database and no database/AI secrets in the child process. Created a disposable local test account, verified cookie signup/session, saw the dashboard report API connected, confirmed assistant status reports setup needed, submitted a harmless test prompt, and observed the actual HTTP 503 configuration message with no fake response. Reloaded after restart and confirmed the session remained signed in. The Next dev process briefly failed because a production build was run against its shared .next directory; stopping and restarting the isolated dev server resolved it, and the final browser flow passed. Existing user processes on ports 3000/8000 were left untouched.
Tooling: Verified pnpm 10.24.0 signature once network access was granted; root pnpm lint/typecheck then passed. CodeRabbit CLI/review tool remains unavailable. Read the codebase-mapper skill, consulted the existing Graphify report, and refreshed Graphify after structural changes: 898 nodes and 2347 edges.
AI provider availability: No AI provider variables are configured in the backend environment. The provider path was verified with deterministic mock transport; a real AI response was not attempted or claimed.
Prisma and database: No Prisma MCP tools are connected, so workspace Personal workspace / wksp_cmo5eehk407c3zycnlasx6npd could not be verified. No Prisma project/database was created by this task, no live connection or SELECT was attempted, and Alembic did not inspect/apply migrations against the remote database. This preserves the prior workspace verification gate and prevents accidental use of credentials in another workspace. Alembic heads remains empty because no SQLAlchemy application models exist.
Remaining issues: Reconnect Prisma and select the required workspace to verify exactly one letspeak project/database and perform the live SQLAlchemy query/Alembic inspection. Configure an AI provider to test a real response. Root pnpm build was not run to avoid replacing the shared .next output while the existing development process on port 3000 was active; the Next.js production build itself passed directly.
Next step: After Prisma reconnect and workspace verification, test DB connectivity and Alembic inspection safely; then add only architecture-approved SQLAlchemy models/migrations when feature services are ready to move off SQLite.

2026-12-09 final implementation record
Additional files from the final frontend/client refactor: apps/web/src/lib/api/config.ts; apps/web/src/lib/api/health.ts; apps/web/src/lib/auth.ts; apps/web/src/lib/api/client.ts; apps/web/src/lib/api/assistant.ts; apps/web/src/lib/api/capabilities.ts; apps/web/src/components/assistant/ChatInterface.tsx; apps/web/src/components/dashboard/DashboardShell.tsx; apps/web/src/app/dashboard/dashboard.css. Updated documentation includes README.md, .env.example, apps/web/.env.example, apps/api/.env.example, docs/architecture/integration-architecture.md, and docs/setup/development-setup.md. Added .pnpm-store/ to .gitignore after pnpm created its local registry metadata cache. Existing user modification in PROGRESS.md was preserved.
Final status: TESTED for local frontend↔backend health/auth/CORS and provider-configuration error behavior; TESTED for static/build/backend test suites. BLOCKED only for remote Prisma workspace/database probes and a live AI response due the absent Prisma connection and AI credentials. No migration or database schema was created.

2026-12-09 final verification
Final checks after the frontend request timeout review: pnpm typecheck passed for both packages; pnpm --filter @letspeak/api build passed; Ruff check passed and all 13 changed Python source files passed Ruff format check; git diff --check passed; apps/api/.env and apps/web/.env are ignored by Git. The API URL client keeps its timeout active through response body parsing and maps timeout/network/cancel outcomes to sanitized client errors.
Final review status: Manual diff and security review completed; CodeRabbit could not be run because its CLI/review integration is unavailable. No credentials were added to tracked examples or exposed in output. Pre-existing PROGRESS.md changes were left untouched.
Outstanding: Prisma MCP is not connected, so the required workspace ID cannot be checked and the existing database connection must not be used. Consequently no Prisma project/database provisioning, live SQLAlchemy SELECT, or remote Alembic inspection was performed. An AI provider key is also absent, so only mocked provider behavior and the honest missing-configuration response were validated.

2026-12-09 integration reconciliation
Task: Reconcile Git state, inspect environment loading, verify OpenRouter, audit the database architecture and Messages tab, and run the local application checks requested by the integration debugging brief.
Status: TESTED for the configured OpenRouter assistant and local frontend/backend startup. BLOCKED for migrating product persistence and Messages to Prisma Postgres because the required Prisma workspace cannot be verified in this session. No database URL was used and no database query or migration was run.
Git findings: The active branch is main at 7c115fb and tracks origin/main. The previous integration work exists in the current working tree as uncommitted changes and untracked files; nothing was staged. The checked-out HEAD contains the Messages UI/client stub but no messages router or SQLAlchemy models. Local remote refs show origin/main and origin/api-01; git ls-remote failed because github.com could not be resolved. No branch was switched, committed, merged, reset, or cleaned. The existing PROGRESS.md user changes were preserved.
Problems found: Product routes still use direct sqlite3 connections in auth, security, profiles, matching, rooms, sessions, and progress. app.postgres.py is the only SQLAlchemy use; there are no SQLAlchemy product models and no Alembic revisions. LETSPEAK_DATABASE_URL is populated in the ignored API env file, but product routes do not consume it. The running API initially returned assistant configured=false; duplicate API processes were serving stale environment state. The Messages client intentionally returned an unavailable response, the capability flag was false, and the running FastAPI OpenAPI had no messages route (GET /messages/threads returned 404). The Messages page redirects to login without a session.
Changes made: FastAPI config now accepts AI_PROVIDER=openrouter as well as the existing openai_compatible compatibility mode. The OpenRouter transport test now asserts the configured openrouter/free model and `/api/v1/chat/completions` request path. Root and API environment examples now show OpenRouter placeholders and the requested model without credentials. Updated integration, setup, and UI-to-backend architecture documentation to state current runtime behavior and the real missing database/messages work.
Environment audit: Root .env and .env.local are absent; apps/web/.env.local is absent; apps/api/.env is present and ignored. The API package dev script loads apps/api/.env using uv --env-file. Next.js reads apps/web/.env.local when present and otherwise falls back to localhost:8000. API/CORS settings are read by FastAPI. The database URL variable is set but not used by current product routes; the direct migration URL is unset. AI key, base URL, and model are nonempty; provider configuration points at the OpenRouter host and exact openrouter/free model, while AI_PROVIDER currently uses the compatible-protocol name. No credentials were printed, copied, or exposed in a NEXT_PUBLIC variable. JWT/SECRET_KEY configuration is not used by the existing PBKDF2 and opaque-cookie authentication. No Docker/deployment configuration files were found. Redis and video-provider values are optional examples only.
Provider verification: A real harmless English-correction request succeeded against the configured OpenRouter host and openrouter/free model. An isolated FastAPI TestClient flow using a disposable account and temporary SQLite file returned health HTTP 200, assistant status HTTP 200/configured true, signup HTTP 201, and assistant chat HTTP 200 with a nonempty generated reply and conversation id. No reply content or key was logged. Mocked OpenRouter success and sanitized provider failure tests both passed.
Restart and runtime checks: Stopped duplicate FastAPI processes from this repository and restarted the API using pnpm --filter @letspeak/api dev, which loads apps/api/.env. Live GET /api/v1/health returned 200; GET /api/v1/assistant/status returned configured true; CORS returned http://localhost:3000; GET /messages/threads remained 404. Stopped duplicate Next dev processes, ran a clean production build, and restarted Next.js with pnpm --filter @letspeak/web dev on port 3000. Browser navigation to /dashboard/messages redirected to /login because there was no authenticated browser session; no account was created in the running database.
Validation: All 7 backend tests passed. Ruff check passed, Ruff format check passed for changed Python modules, mypy passed for 30 backend source files, web lint passed, web typecheck passed, clean Next.js production build passed, and git diff --check passed. A first Next build in a separate dist directory failed because TypeScript picked up stale .next/types from concurrently running dev servers; the build-generated tsconfig.json change and temporary output were removed, then the duplicate Next servers were stopped and the clean production build passed. A Starlette/httpx deprecation warning appeared during TestClient use; it did not fail the tests.
Review: Manual source/diff review performed. CodeRabbit CLI or connected review integration remains unavailable. Graphify data was already refreshed during the prior structural integration; no new structural graph refresh was required for this configuration/documentation slice.
Remaining issues: The authorized Prisma workspace ID wksp_cmo5eehk407c3zycnlasx6npd cannot be checked because Prisma MCP tools are not connected. Reconnect Prisma and select that workspace before using the configured database URL. Then convert all SQLite-backed application modules to shared SQLAlchemy/PostgreSQL sessions, add reviewed Alembic schema/data migration steps without destructive operations, run SQLAlchemy SELECT 1 and migration inspection, and implement messages persistence/routes on that same PostgreSQL session. Until then the application is not fully integrated with Prisma Postgres, Messages remains unavailable, PostgreSQL persistence is not verified, and no complete frontend/browser assistant session was tested because the browser had no login session.
Resolved verification attempts: The first OpenRouter unit assertion expected `/v1/chat/completions`, but the configured OpenRouter base URL includes `/api/v1`; the test was corrected to expect `/api/v1/chat/completions`, and the full suite then passed. The first isolated Next build also failed on stale generated route types from existing concurrent dev servers; after stopping those duplicate servers, the ordinary clean production build passed. These failures and their corrections are recorded here rather than omitted.

2026-12-10 integration verification and repair audit
Task: Verify the actual Prisma workspace/database, identify the API runtime database, recheck OpenRouter, and establish the safe verification boundary.
Status: IN PROGRESS. Prisma MCP verified workspace `Personal workspace` (`wksp_cmo5eehk407c3zycnlasx6npd`), project `letspeak` (`proj_ucqzft8zz6pyeeap0cbxf840`), and ready database `letspeak` (`db_p5fqzyk9b8bawclgto0fm2qy`). Read-only SQL catalog inspection is pending workspace approval; the initial approval expired before execution. Prisma migration-based introspection returned “Prisma Postgres schema was not found.” No remote SQL or migration has run.
Database: `apps/api/.env` is loaded by the API dev script and contains a PostgreSQL URL, but `apps/api/app/main.py` calls `init_db()` and product routes use `sqlite3` through `app/db.py`. Actual backend persistence is `apps/api/data/letspeak.db`. Read-only inspection found 13 SQLite tables: 3 users, 2 sessions, 1 queued match, and 1 solo-session record (remaining tables have zero rows). No row contents or credentials were printed. `app/postgres.py` is an unused SQLAlchemy foundation; there are no SQLAlchemy product models or Alembic revisions. Existing SQLite data must be preserved in any transition.
Environment and AI: API `.env` contains OpenRouter endpoint/model/key settings and selects the `openai_compatible` transport; a fresh harmless live API request returned a nonempty response with exact model `openrouter/free`. No response content or key was printed. Frontend `.env.local` is absent; the API client defaults to localhost:8000. Actual secret values were not printed.
Validation: `UV_CACHE_DIR=/private/tmp/letspeak-uv-cache ./.venv/bin/python -m unittest discover -s tests -v` passed all 7 backend tests, including localhost integration tests with a temporary SQLite file. Initial sandbox invocation could not bind localhost; rerun with localhost permission passed. Ruff check passed; mypy passed for 30 backend files; compileall passed; web ESLint and TypeScript passed; `git diff --check` passed. Ruff format check reports 6 files would be reformatted; no formatter was run to avoid modifying existing work. Pytest is absent from the API venv. Root pnpm lint/typecheck could not start because pnpm could not fetch/verify its registry signature. Ports 3000/8000 had no running app, so browser journey was not run.
Documentation: Updated `docs/architecture/integration-architecture.md` with verified Prisma identity, actual SQLite runtime/data counts, OpenRouter result, and pending approval. No application source, database schema, local credentials, lockfiles, or generated Graphify files were changed.
Review/tooling: CodeRabbit CLI/review integration and GSD CLI are unavailable. Graphify report was consulted. Manual source inspection confirmed the SQLite/PostgreSQL split.
Gaps: Signup/login and all persisted features use SQLite despite the configured PostgreSQL URL. Messages has no backend route or persistence and remains unavailable. OpenRouter uses the generic OpenAI-compatible transport label but the correct provider endpoint/model and succeeded live.
Remaining: Approve the pending Prisma MCP read-only SQL query, inspect live schema and compare runtime connection identity, then prepare a lossless mapping of existing SQLite data before adding SQLAlchemy models/Alembic migrations and converting routers/services. Run authenticated browser flows only after the correct DB is connected; report unsupported features honestly.
Commands: Git/source inspection; Prisma workspace/project/database listing and schema introspection; SQLite catalog/count query; backend unittest suite (7 passed); Ruff; mypy; compileall; web ESLint/TypeScript; live OpenRouter request; `git diff --check`; pnpm lint/typecheck attempt (blocked by signature fetch); local port check (no listeners).
Next step: Check Prisma approval and inspect the selected live database. Do not apply schema changes until the existing SQLite data has a reviewed, non-destructive migration path.
Coverage detail: Existing backend tests call signup to provision disposable users and verify profile/matching/room/session behavior, but do not test login, duplicate-email rejection, logout, or browser refresh. No complete browser-to-PostgreSQL journey was verified. Environment examples use placeholders and `.env` files are ignored by Git.

2026-12-10 PostgreSQL-only cutover implementation
Task: Follow the user's direction to remove SQLite as an application backend, preserve the existing SQLite data in a one-time import/archive, and use PostgreSQL in every runtime environment.
Status: IN PROGRESS. The exact Prisma workspace/project/database is verified. A fresh Prisma read-only catalog request is pending workspace approval; no remote SQL/schema change has run.
Files created: `apps/api/app/models.py`; `apps/api/app/migrate_legacy_sqlite.py`; `apps/api/alembic/versions/8f7c2f5a9e31_initial_postgres_schema.py`.
Files modified: `apps/api/app/db.py`; `apps/api/app/postgres.py`; `apps/api/app/main.py`; `apps/api/app/auth.py`; `apps/api/app/core/security.py`; `apps/api/app/modules/users/service.py`; `apps/api/app/services/matching_service.py`; `apps/api/app/services/room_service.py`; `apps/api/alembic/env.py`.
Implementation: Added SQLAlchemy models for the existing 13 persisted tables, including the unique/check constraints and indexes. Added an explicit Alembic initial schema migration that refuses to create over existing application tables; downgrade refuses to drop any populated table. Runtime startup now verifies PostgreSQL connectivity and the migrated schema. Replaced the SQLite application layer with a shared SQLAlchemy session-backed SQL facade to preserve existing parameterized service behavior, PostgreSQL conflict handling, and generated ids. A global transaction advisory lock preserves atomic matching/room write sections. Added a one-off read-only SQLite source importer that verifies the source table set and foreign keys, takes a private backup, imports in FK order, preserves IDs/booleans/selection order, resets sequences, and checks per-table row counts transactionally. Profile interest/goal tables now store explicit position because PostgreSQL has no SQLite rowid ordering.
Validation: 13 model tables compile as PostgreSQL DDL; Ruff check, mypy (32 backend files), and Python compileall pass. Full API behavior tests have not yet been rerun against PostgreSQL. Prisma schema inspection and migration execution remain gated on workspace approval. The local SQLite DB has not been modified.
Deployment findings: Repository contains no deployment manifest; Prisma Compute lists no app for the letspeak project. Deployed environment values cannot yet be inspected or verified separately from local configuration.
Next: Complete PostgreSQL-only tests, add local/deployed environment separation and instructions, validate importer against the actual source, inspect the approved remote target, then apply schema and data migration only after the target catalog and connection identity are verified.

2026-12-10 PostgreSQL-only cutover verification update
Task: Continue the SQLite removal and safe migration after user direction to use PostgreSQL in every environment.
Status: IN PROGRESS. Local app configuration now defines a pooled PostgreSQL runtime URL and a direct PostgreSQL migration URL, both requiring SSL, and no longer defines a SQLite data path. The source SQLite file remains untouched. Prisma’s read-only database identity/catalog request is pending workspace approval; schema/data writes are not started.
Local source: The one-time importer validates the existing source database successfully: all 13 expected tables, 8 records, and no foreign-key violations. It has not been run against PostgreSQL and did not change the SQLite file.
Validation: Full unittest discovery passed 12 unit tests; PostgreSQL end-to-end class was skipped because the approved database identity and isolated test schema are not yet available. Ruff passed; mypy passed for 32 files; compileall passed; `git diff --check` passed. Alembic offline SQL generation passed and emitted the 13 application tables and indexes. SQLite backend references now remain only in the one-time migration utility.
Deployment: Repository/deployment inspection still finds no hosted API manifest or Prisma Compute app. Deployed environment configuration remains unverified and requires the actual deployment target/runtime configuration.
Next: Resolve the current read-only Prisma approval, compare the local direct connection identity to the selected Prisma database, inspect existing PostgreSQL tables, then migrate only if the destination is safe. Run isolated PostgreSQL API tests after the target and schema are verified; leave deployed verification open until the deployment target is identified.

2026-12-10 PostgreSQL migration readiness and preservation audit
Task: Continue cutover readiness without repeating the architecture rewrite; preserve existing local and remote data.
Status: BLOCKED on Prisma MCP read-only approval. The latest inspection approval expired without a decision; a status check confirmed expiration. No remote SQL, schema operation, migration, or import was run.
Security/environment: Verified without printing values that local API `LETSPEAK_DATABASE_URL` and `LETSPEAK_DIRECT_DATABASE_URL` are present, use `pooled.db.prisma.io` and `db.prisma.io` respectively, require SSL, use the same database path/port, and contain matching credentials. `LETSPEAK_DB_PATH` is absent. These checks verify configuration shape and pairing, not whether the Prisma credential itself was rotated.
Source reconciliation: Confirmed all 13 SQLite tables map to all 13 modeled/Alembic tables. Source count by table: direct_messages 0; matching_queue 1; practice_rooms 0; room_participants 0; sessions 2; solo_sessions 1; speaking_matches 0; speaking_sessions 1; user_blocks 0; user_goals 0; user_interests 0; user_profiles 0; users 3. Total: 8 records. Source `foreign_key_check` is clear. PKs and FK relationships/on-delete actions match. SQLite `user_profiles` boolean CHECKs map to native PostgreSQL BOOLEAN; user interest/goal rows gain `position` from SQLite rowid and a per-user ordering uniqueness/check constraint.
Migration repair: Audit found the initial revision omitted the existing `direct_messages(match_id, id)` index. Added it to SQLAlchemy metadata and the unapplied Alembic revision; revision now exactly matches all 13 model tables and all 4 model indexes. This is safe because the revision has not been applied.
Importer repair: The importer now uses the direct migration URL and preserves the original SQLite file after import, as well as its private timestamped `.bak` snapshot (owner-only mode 0600). It refuses import unless all destination application tables exist and are empty, loads in FK order within one transaction, verifies every table count, resets sequences, and retains both rollback artifacts. A disposable local SQLite fixture verified snapshot integrity, 0600 permissions, original retention, and copy-back restore readback.
Validation: Ruff, mypy (32 files), compileall, full local unittest discovery (12 passed; PostgreSQL E2E suite skipped because Prisma approval is unavailable), offline Alembic SQL generation, table/index parity, importer source validation, backup/restore fixture, and `git diff --check` passed. No real PostgreSQL signup/login/profile/assistant test ran.
Deployment/OpenRouter: No deployment manifest or configured Prisma Compute app was found. A prior live harmless OpenRouter request succeeded with `openrouter/free`; this did not verify the PostgreSQL-backed assistant flow.
Next: Stop remote operations until Prisma MCP reports approval. Once approved, verify exact selected database identity and catalog; check that runtime/direct URLs resolve to the same database/user without exposing credentials. If any application tables exist or contain rows, stop and reconcile without reset/drop. If destination is clean, apply Alembic, import, compare per-table counts and FK integrity, then run isolated PostgreSQL API tests. Separately verify the named deployed API configuration once provided.

2026-12-10 follow-up: Read-only approval status is now `expired`, so remote work remains stopped. Tightened importer to snapshot first and read/import exclusively from that immutable snapshot, preventing a source change between validation and copy. Final local checks pass: 13/13 table parity, PK/FK/unique/index/check audit (with native PostgreSQL BOOLEAN and new ordered-position constraints accounted for), exact parity for four indexes, source foreign-key check clean, 8 source records reconciled, backup/restore fixture passes with mode 0600 and original retained, Ruff/mypy/compileall pass, 12 unittest cases pass (DB E2E skipped), Alembic offline SQL emits 13 application tables and 4 indexes, and `git diff --check` passes. Destination contents and signup/login/profile/assistant behavior remain unverified until approval is active.

2026-12-10 direct PostgreSQL verification attempt (without Prisma MCP)
Task: Follow user direction to verify the configured Prisma URLs through SQLAlchemy and avoid Prisma MCP approval.
Status: BLOCKED before destination inspection or writes. Direct URL connected using psycopg over client TLS; observed PostgreSQL 17.2, `current_database=postgres`, role `prisma_migration`, schema `public`, database OID 5. This does not independently map the database to the Prisma `letspeak` project resource. The pooled URL returned the same database/user/schema once on a basic identity query, but repeated fuller identity queries failed with Prisma upstream-connectivity errors, so stable direct/pooled database fingerprint was not established. Stopped as instructed before catalog inspection, Alembic, or import. No remote SQL writes or schema changes occurred.
Security: Connection strings and secrets were not printed. Local URL presence/host roles/SSL settings and direct-vs-pooled credential pairing were checked without values. `pg_stat_ssl` reported false on the direct backend, while the PostgreSQL client reported TLS active; this is consistent with TLS terminating at a managed proxy, but pooled TLS verification remains incomplete because that endpoint was unstable.
Next: Resolve the pooled endpoint upstream-connectivity issue and re-run read-only identity comparison. Proceed only when direct and pooled fingerprints reliably match the intended project/database; otherwise keep the remote database untouched.


2026-12-13
Task: Focused Feature Functionality Audit (Practice Rooms, Solo Practice, Speak & Match) — Read-Only
Status: COMPLETED (audit report created; waiting for user approval before any code fixes)
Audit scope: Read-only end-to-end code and runtime inspection of Practice Rooms, Solo Practice, and Speak & Match across frontend, backend, database schema, and WebRTC/WebSocket signaling.
Features inspected:
- Practice Rooms
- Solo Practice
- Speak & Match
Files inspected:
- Root/Docs: AGENTS.md, progress.md, .env.example, .gitignore, docs/architecture/codebase-audit.md, docs/architecture/ui-to-backend-map.md, graphify-out/GRAPH_REPORT.md
- Backend: apps/api/app/main.py, apps/api/app/core/config.py, apps/api/app/core/security.py, apps/api/app/db.py, apps/api/app/postgres.py, apps/api/app/models.py, apps/api/app/auth.py, apps/api/app/run.py, apps/api/app/migrate_legacy_sqlite.py, apps/api/alembic/versions/8f7c2f5a9e31_initial_postgres_schema.py, apps/api/app/routers/{rooms,matching,sessions,topics}.py, apps/api/app/services/{room_service,matching_service,topic_service}.py, apps/api/app/schemas/{room,matching}.py, apps/api/app/websocket/room_events.py, apps/api/app/modules/users/{router,service}.py, apps/api/tests/{test_api_e2e,test_database_adapter,test_postgres_config}.py, apps/api/{pyproject.toml,requirements.txt,vercel.json,.env.example}
- Frontend: apps/web/src/app/api/proxy/[...path]/route.ts, apps/web/src/lib/server/backend.ts, apps/web/src/lib/api/{client,config,capabilities,rooms,matching,topics,progress}.ts, apps/web/src/lib/hooks/{useWebRTC,useMediaPreview,useDashboardContext}.ts(x), apps/web/src/lib/storage/preferences.ts, apps/web/src/components/rooms/{RoomsDashboard,CreateRoomDialog,JoinRoomClient,MeetingWorkspace,RoomLobby,SharedTopicWheel,VideoParticipantGrid,ParticipantTile,MeetingControls,InviteFriends}.tsx, apps/web/src/components/solo/{SoloPracticeWorkspace,CameraPreview,SoloTopicSelector,SoloPracticeControls,SoloSessionSummary}.tsx, apps/web/src/components/speak/{SpeakMatchView,InterestSelector,TopicWheel,SelectedTopic,MatchingStatus,MatchFound,VideoConversation}.tsx, apps/web/src/components/dashboard/{OverviewView,OverviewContextPanel,RecentConversations,SpeakingStats,WelcomeSection,DashboardShell,DashboardSidebar}.tsx, apps/web/src/components/settings/SettingsView.tsx, apps/web/src/components/progress/ProgressView.tsx, apps/web/src/components/auth/{LoginForm,SignupForm}.tsx
Files created:
- docs/qa/feature-functionality-audit.md
Files modified:
- progress.md (appended this entry only; no application code modified)
Graphify usage: graphify CLI is not installed on PATH; consulted existing graphify-out/GRAPH_REPORT.md and verified all relationships directly in source files.
Tests and commands executed:
- git status / git log
- pnpm --filter @letspeak/web typecheck
- pnpm --filter @letspeak/web lint
- pnpm --filter @letspeak/web build
- apps/api: uv sync --frozen (into gitignored .venv), ./.venv/bin/python -m unittest discover -s tests -v, ./.venv/bin/ruff check ., ./.venv/bin/mypy app
Results:
- Web typecheck (`tsc --noEmit`): PASS
- Web lint (`eslint .`): PASS
- Web production build (`next build`): PASS (15 routes built)
- Backend unit tests (`unittest`): 12 unit tests PASS; `LetspeakApiTests` (DB E2E) SKIPPED (`LETSPEAK_RUN_DB_TESTS=1` unset; Prisma Postgres env absent)
- Backend `ruff check .`: PASS
- Backend `mypy app` (strict): PASS (32 source files)
- Live multi-user browser E2E against FastAPI + PostgreSQL: BLOCKED (missing `apps/api/.env` and Prisma Postgres URLs)
Bugs found:
- [CRITICAL] Speak & Match: `SpeakMatchView.tsx` closes `/ws/matching` during `spinning` -> `searching` phase transition (`useEffect([phase])`), causing `matching_queue_ws` to immediately cancel the user's queue ticket on the backend.
- [HIGH] Solo Practice: `apps/api/app/routers/sessions.py` inserts `1`/`0` integers into PostgreSQL `BOOLEAN` columns (`solo_sessions.used_camera`, `used_mic`), failing with `DatatypeMismatch` (HTTP 500) on PostgreSQL.
- [HIGH] Practice Rooms & Speak & Match: `useWebRTC.ts` creates transceivers without `streams` and uses `replaceTrack` + `ontrack` (`inboundStream ?? current.stream`), dropping either remote audio or remote video on peers.
- [HIGH] Practice Rooms & Speak & Match: WebSockets connect directly to `WS_BASE_URL` bypassing `/api/proxy/*` while auth cookies live on the Next.js proxy origin, breaking WS auth cross-origin; `apps/api/vercel.json` targets serverless `@vercel/python` which cannot sustain stateful WebSockets.
- [MEDIUM] Practice Rooms: Lobby participants connect to `useWebRTC` before clicking "Join Meeting", appearing as phantom tiles; `SharedTopicWheel` loses custom categories on refresh and reveals `selected_topic` mid-spin; tab-close does not release room capacity; empty rooms stay open; topbar says "Live" based on WS signaling rather than WebRTC media; `handleJoinMeeting` errors replace the whole lobby UI.
- [MEDIUM] Solo Practice: AI feedback (audio recording, transcription, fluency/pronunciation analysis) is not implemented (`aiFeedback: false`, honest UI copy).
- [MEDIUM] Speak & Match: Interests/proficiency/duration are only stored in `localStorage` instead of `/users/me/profile`; invalid interest categories are silently replaced instead of rejected; pre-call "Cancel & leave" writes a 60s speaking session to history.
- [LOW] Practice Rooms / Solo / Speak & Match: Missing `.catch()` in `RoomsDashboard` and `SoloPracticeWorkspace` (`handleGenerateTopic`); `end_room` credits users who had left early; wheel slice index mismatch when >2 categories selected; `notified_partner_id` exposed in `MatchingStateOut`.
External dependencies missing:
- `apps/api/.env` (`LETSPEAK_DATABASE_URL`, `LETSPEAK_DIRECT_DATABASE_URL` for Prisma Postgres)
- TURN server credentials (STUN-only WebRTC today)
- LiveKit credentials (`LIVEKIT_*` unused)
- Speech-to-text / audio analysis service for Solo AI feedback
Confirmation: No application source files, database models, configurations, or unrelated features were modified.
Next recommended steps:
1. Review `docs/qa/feature-functionality-audit.md` and approve fixes for the scoped bugs (starting with `sessions.py` boolean fix, `SpeakMatchView.tsx` WS effect fix, `useWebRTC.ts` MediaStream/ontrack fix, and `MeetingWorkspace.tsx` lobby WebRTC gating).
2. Configure `apps/api/.env` with Prisma Postgres URLs and run `alembic upgrade head` + `LETSPEAK_RUN_DB_TESTS=1` E2E tests + real multi-browser verification.


2026-12-13
Task: Premium UI/UX Refinement & Responsive Design (`apps/web`)
Status: TESTED (frontend verification complete; live FastAPI/DB runtime still blocked by missing `apps/api/.env`)
Pages and components inspected:
- Public/auth routes and components: `layout.tsx`, `globals.css`, `SiteNav.tsx`, `Hero.tsx`, `Problem.tsx`, `HowItWorks.tsx`, `Features.tsx`, `TopicWheel.tsx`, `AiAssistant.tsx`, `Faq.tsx`, `FinalCta.tsx`, `LoginForm.tsx`, `SignupForm.tsx`
- Authenticated dashboard shell and all feature views: `dashboard.css`, `DashboardShell.tsx`, `DashboardSidebar.tsx`, `UserProfileMenu.tsx`, `WelcomeSection.tsx`, `OverviewView.tsx`, `OverviewContextPanel.tsx`, `SpeakingStats.tsx`, `RecentConversations.tsx`, `SpeakMatchView.tsx`, `speak/TopicWheel.tsx`, `SelectedTopic.tsx`, `MatchFound.tsx`, `SoloPracticeWorkspace.tsx`, `CameraPreview.tsx`, `RoomsDashboard.tsx`, `SharedTopicWheel.tsx`, `dashboard/assistant/page.tsx`, `MessagesView.tsx`, `ProgressView.tsx`, `SettingsView.tsx`
Visual issues identified and resolved:
- Removed hero image (`Hero.tsx`) and replaced hero visual with typography-led surface and tabular step numbering (`01`–`03`).
- Eliminated decorative italics (`.serif-i`, `Instrument_Serif`) across public/auth/dashboard headings; standardized on `Onest` (`--sans`) with `.accent-word` weight/color emphasis.
- Replaced all 4 generic circular SVG topic wheels with a shared mechanical 3-reel combination-lock selector (`TopicReel`) showing dial number, category, and topic inside a 3-row viewport with CSS `translate3d` smooth deceleration and `prefers-reduced-motion` support.
- Smoothed desktop sidebar collapse/expand transitions and mobile drawer slide transitions in `DashboardSidebar.tsx` and `dashboard.css` without unmounting label DOM or tabbing into collapsed hidden `.ls-brand`.
- Added body scroll lock, Escape closing, and breakpoint resize auto-close guards to both `SiteNav.tsx` (1061px) and `DashboardShell.tsx` (1024px).
- Flattened `.ls-context-col` into a hairline-divided rail, refined `CameraPreview.tsx` overlay badges so mobile `360px` never overlaps CTA controls, and polished mobile split-pane thread views in `dashboard.css`.
- Fixed bug discovered in `SpeakMatchView.tsx` where `useEffect([phase])` closed `/ws/matching` during `spinning` -> `searching` transition, and guarded against stale poll responses across rapid cancel/restart attempts.
- Fixed idle reset synchronization in `speak/TopicWheel.tsx` when parent clears `selectedTopic` on interest toggle.
- Fixed `.interest-chip:hover:not(:disabled):not([aria-pressed="true"])` specificity in `globals.css`.
- Added missing `.catch()` error handling in `RoomsDashboard.tsx` and `SoloPracticeWorkspace.tsx` (`handleGenerateTopic`).
New files created:
- `apps/web/src/components/TopicReel.tsx` — Shared mechanical 3-reel topic selector component (created to replace 4 duplicated SVG pie wheels without adding npm animation dependencies).
Files modified:
- `apps/web/src/app/layout.tsx`, `apps/web/src/app/globals.css`, `apps/web/src/app/dashboard/dashboard.css`, `apps/web/src/app/dashboard/assistant/page.tsx`
- `apps/web/src/components/{Hero,SiteNav,Problem,HowItWorks,Features,TopicWheel,AiAssistant,Faq,FinalCta}.tsx`
- `apps/web/src/components/auth/{LoginForm,SignupForm}.tsx`
- `apps/web/src/components/dashboard/{DashboardShell,DashboardSidebar,UserProfileMenu,OverviewView,WelcomeSection}.tsx`
- `apps/web/src/components/speak/{SpeakMatchView,TopicWheel,SelectedTopic,MatchFound}.tsx`
- `apps/web/src/components/solo/{CameraPreview,SoloPracticeWorkspace}.tsx`
- `apps/web/src/components/rooms/{RoomsDashboard,SharedTopicWheel}.tsx`
- `apps/web/src/components/messages/MessagesView.tsx`, `apps/web/src/components/progress/ProgressView.tsx`, `apps/web/src/components/settings/SettingsView.tsx`
- `progress.md`
Dependencies installed: None (reused existing CSS transitions, `Onest`, and project SVG icons).
Verification commands and results:
- `pnpm --filter @letspeak/web typecheck`: PASS (`tsc --noEmit`, exit 0)
- `pnpm --filter @letspeak/web lint`: PASS (`eslint .`, exit 0)
- `pnpm --filter @letspeak/web build`: PASS (`next build`, 15/15 routes built)
- Headless Chrome CDP visual & layout audit (`verify_ui.py` against `next start` + local API stub for auth/data rendering across 7 viewports `360px`, `390px`, `430px`, `768px`, `1280px`, `1440px`, `1920px`): 56 route/viewport checks PASS (`overflows: []`), landing reel spin (`Street food`, `ls-reel-housing is-selected`) PASS, `Speak & Match` spin state PASS, desktop sidebar collapse (`false -> true`) PASS, mobile drawer open (`true`) PASS, screenshot inspection PASS.
- CodeRabbit CLI (`coderabbit review --plain --type uncommitted`): executed (6 findings, 2 unverified). 1 critical was a false positive because untracked `TopicReel.tsx` is not included in `--type uncommitted`; all 5 minor findings + 1 confirmed unverified finding (`speak/TopicWheel.tsx` null reset) were fixed and re-verified with typecheck, lint, build, and CDP browser checks.
Remaining issues:
- Backend FastAPI server and Prisma Postgres database remain unconfigured locally (`apps/api/.env` missing), so authenticated data and WebSocket matching against the live Python API were not exercised without the local proxy stub.
- Pre-existing unused files `apps/web/src/components/Experience.tsx` (commented out in `page.tsx`) and `apps/web/src/components/DashboardClient.tsx` (unused by `/dashboard`) were left untouched outside scope.

2026-12-12
Task: Fix Vercel FastAPI deployment missing Python dependencies (ModuleNotFoundError: No module named 'fastapi')
Status: TESTED (local import, config, Ruff, mypy, and unit checks; live Vercel redeploy pending push)
Files created: apps/api/vercel.json
Files modified: apps/api/requirements.txt; progress.md
Implementation details: Audited apps/api deployment files. Found that /var/task/app/main.py confirms Root Directory=apps/api, where apps/api/package.json (with Turborepo script "build": "uv run python -m compileall -q app") coexists with pyproject.toml, uv.lock, and requirements.txt without a vercel.json. Added apps/api/vercel.json explicitly configuring @vercel/python for app/main.py and routing /(.*) to app/main.py so Vercel invokes the Python builder instead of package.json build scripts. Regenerated apps/api/requirements.txt cleanly from uv.lock (UTF-8, LF, runtime-only without dev tools mypy/ruff/librt, including greenlet with platform markers). Verified all app.* imports use apps/api as working directory.
Commands executed: uv export --frozen --no-dev --no-hashes --no-emit-project --no-header --no-annotate --format requirements-txt -o requirements.txt; app.main import & vercel.json/requirements.txt validation; ruff check .; mypy app; python -m unittest discover -s tests -v.
Tests performed: Import check (15 routes), JSON & UTF-8/LF check, Ruff, strict mypy (32 files), and 12 unit tests (1 DB E2E test suite skipped without LETSPEAK_RUN_DB_TESTS=1).
Test results: All local checks passed.
Bugs discovered: Missing apps/api/vercel.json caused package.json build script interference; apps/api/requirements.txt previously included dev-only packages and lacked greenlet.
Bugs fixed: Added apps/api/vercel.json and exported clean runtime-only apps/api/requirements.txt.
CodeRabbit findings: CodeRabbit CLI unavailable in this environment; manual diff/config review completed.
Remaining issues: Requires push and Vercel redeploy (with cleared build cache if cached) to verify live runtime on letspeak-ztwj; also ensure Vercel environment variables (APP_ENV=production, DEBUG=false, LETSPEAK_COOKIE_SECURE=1, LETSPEAK_CORS_ORIGINS, LETSPEAK_DATABASE_URL, AI_*) and migrated Prisma Postgres schema are in place.
Next development step: Commit and push apps/api/vercel.json and apps/api/requirements.txt, then redeploy letspeak-ztwj on Vercel.

---

## 2026-12-15
Task: Production Readiness, API Security, Rate Limiting, Performance, SEO, Error Pages & Passwordless Authentication (Resend + Google + Auth.js + FastAPI Integration)
Status: TESTED (unit, PostgreSQL E2E, browser E2E with mock Resend, Google OAuth initiation, SEO/404, Core Web Vitals, static/build checks passed; live Resend email delivery & live Google OAuth callback remain blocked until external credentials `AUTH_RESEND_KEY`, `AUTH_EMAIL_FROM`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` are provided)

Files created:
- `apps/api/alembic/versions/a4c9e2d1b708_add_auth_rate_limit_and_ai_usage_tables.py`
- `apps/api/app/core/rate_limit.py`
- `apps/api/app/modules/assistant/usage.py`
- `apps/api/tests/test_security_rate_limit.py`
- `apps/web/src/auth.config.ts`
- `apps/web/src/auth.ts`
- `apps/web/src/middleware.ts`
- `apps/web/src/app/api/auth/[...nextauth]/route.ts`
- `apps/web/src/app/api/auth/ws-token/route.ts`
- `apps/web/src/app/not-found.tsx`
- `apps/web/src/app/error.tsx`
- `apps/web/src/app/global-error.tsx`
- `apps/web/src/app/dashboard/error.tsx`
- `apps/web/src/app/onboarding/page.tsx`
- `apps/web/src/app/robots.ts`
- `apps/web/src/app/sitemap.ts`
- `apps/web/src/components/NotFoundActions.tsx`
- `apps/web/src/components/auth/AuthSessionProvider.tsx`
- `apps/web/src/components/auth/PasswordlessAuthForm.tsx`
- `apps/web/src/components/onboarding/OnboardingFlow.tsx`
- `apps/web/src/lib/api/profile.ts`
- `apps/web/src/lib/seo.ts`
- `apps/web/src/lib/server/auth-adapter.ts`
- `apps/web/src/lib/server/backend-token.ts`
- `apps/web/src/lib/server/resend-email.ts`
- `docs/security/rate-limiting.md`
- `docs/security/authentication-architecture.md`
- `docs/performance/performance-audit.md`
- `docs/setup/authentication-setup.md`

Files modified:
- `.env.example`
- `apps/api/.env.example`
- `apps/web/.env.example`
- `apps/web/package.json`
- `pnpm-lock.yaml`
- `apps/web/eslint.config.mjs`
- `apps/api/app/auth.py`
- `apps/api/app/core/config.py`
- `apps/api/app/core/security.py`
- `apps/api/app/db.py`
- `apps/api/app/main.py`
- `apps/api/app/models.py`
- `apps/api/app/postgres.py`
- `apps/api/app/modules/assistant/provider.py`
- `apps/api/app/modules/assistant/router.py`
- `apps/api/app/modules/assistant/service.py`
- `apps/api/app/modules/users/router.py`
- `apps/api/app/modules/users/schemas.py`
- `apps/api/app/modules/users/service.py`
- `apps/api/app/routers/matching.py`
- `apps/api/app/routers/rooms.py`
- `apps/api/app/routers/sessions.py`
- `apps/api/app/routers/topics.py`
- `apps/api/app/services/matching_service.py`
- `apps/api/tests/test_api_e2e.py`
- `apps/web/src/app/api/proxy/[...path]/route.ts`
- `apps/web/src/app/dashboard/layout.tsx`
- `apps/web/src/app/globals.css`
- `apps/web/src/app/layout.tsx`
- `apps/web/src/app/login/page.tsx`
- `apps/web/src/app/page.tsx`
- `apps/web/src/app/signup/page.tsx`
- `apps/web/src/components/auth/LoginForm.tsx`
- `apps/web/src/components/auth/SignupForm.tsx`
- `apps/web/src/components/dashboard/DashboardShell.tsx`
- `apps/web/src/components/rooms/MeetingWorkspace.tsx`
- `apps/web/src/components/rooms/RoomsDashboard.tsx`
- `apps/web/src/components/settings/SettingsView.tsx`
- `apps/web/src/components/speak/SpeakMatchView.tsx`
- `apps/web/src/lib/api/capabilities.ts`
- `apps/web/src/lib/auth.ts`
- `apps/web/src/lib/hooks/useDashboardContext.tsx`
- `apps/web/src/lib/hooks/useWebRTC.ts`
- `progress.md`

Implementation details:
- Distributed PostgreSQL rate limiting (`rate_limit_buckets`), AI concurrency leases (`ai_concurrency_leases`), and daily AI request/token quotas (`ai_usage_daily`) added via Alembic migration `a4c9e2d1b708` (applied cleanly to Prisma Postgres).
- Trusted proxy IP extraction (`TRUST_PROXY_HEADERS`, `TRUSTED_PROXY_CIDRS`), consistent HTTP 429 JSON + rate-limit headers, and sanitized unhandled error handler added to FastAPI.
- Replaced password-based signup/login with Auth.js v5 (`next-auth@5.0.0-beta.32`) using Resend magic links (15-min single-use SHA-256-hashed tokens, no Nodemailer) and Google OAuth (verified-email safe linking without duplicate user accounts).
- Integrated Next.js Auth.js sessions with FastAPI using short-lived HS256 JWTs (`BACKEND_TOKEN_SIGNING_KEY`) attached by `/api/proxy/[...path]` and `/api/auth/ws-token`.
- Added `/onboarding` first-login flow + wired `SettingsView` to `GET/PATCH /users/me/profile`.
- Added custom `not-found.tsx`, `error.tsx`, `global-error.tsx`, `dashboard/error.tsx`, `sitemap.ts`, `robots.ts`, canonical URLs, and OpenGraph/noindex metadata.
- Eliminated dashboard client-auth blocking waterfall (`DashboardLayout` server session -> `DashboardProvider`), eliminated `/login`/`/signup` client auth redirect CLS, code-split heavy WebRTC/dialog modules via `next/dynamic`, cached `/api/v1/health` status in `sessionStorage`, and removed unnecessary advisory locks on read-only backend endpoints. Also fixed `solo_sessions` PostgreSQL boolean binding in `sessions.py` and `LETSPEAK_DB_SCHEMA` pooled `search_path` handling in `postgres.py`.

Commands & tests executed:
- `alembic upgrade head` (applied `a4c9e2d1b708` cleanly)
- `ruff check .`, `mypy app` (34 source files, 0 issues)
- `LETSPEAK_RUN_DB_TESTS=1` full backend unittest suite (25 tests: 18 unit + 7 isolated PostgreSQL schema E2E tests — all passed)
- `tsc --noEmit`, `eslint .`, `next build` (all 21 routes built)
- Chrome CDP baseline & post-optimization measurements across all 11 routes (dashboard LCP improved from 524–640 ms to 48–100 ms; `/login`/`/signup` CLS 0.0243 -> 0; dashboard JS transfer 165.9 KB -> 143.9–148.2 KB)
- Headless Chrome E2E verification: Resend magic link dispatch (mock Resend HTTP server), first-login `/onboarding` -> `/dashboard` -> FastAPI `/auth/me` & `/api/auth/ws-token` identity consistency -> replayed link rejection (`error=Verification`, `/api/proxy/auth/me` 401) -> returning user direct `/dashboard` -> Google OAuth initiation redirect (`accounts.google.com/o/oauth2/v2/auth`) -> `sitemap.xml`, `robots.txt`, and `404`.
- CodeRabbit CLI: unavailable in this environment (`coderabbit not found`, `cr not found`); manual security and diff review performed.

Remaining issues / external credentials required:
- Live Resend email delivery requires `AUTH_RESEND_KEY` and a verified sender domain in `AUTH_EMAIL_FROM`.
- Live Google OAuth callback completion requires `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` configured with `/api/auth/callback/google` redirect URIs.
- Remote Prisma Postgres WAN latency remains the primary API latency contributor when running FastAPI locally against `pooled.db.prisma.io`.

## Date: 2026-12-15
Feature: Brand Logo & Favicon Update (`/Logo.png`)
Status: COMPLETED

Files created:
- `apps/web/src/components/BrandLogo.tsx`

Files modified:
- `apps/web/src/app/layout.tsx`
- `apps/web/src/app/globals.css`
- `apps/web/src/app/dashboard/dashboard.css`
- `apps/web/src/components/SiteNav.tsx`
- `apps/web/src/components/dashboard/DashboardSidebar.tsx`
- `apps/web/src/components/dashboard/DashboardShell.tsx`
- `apps/web/src/components/rooms/JoinRoomClient.tsx`
- `progress.md`

Files removed:
- `apps/web/src/app/icon.svg`

Implementation details:
- Verified `apps/web/public/Logo.png` (`991K`, `1536x1024`, RGBA PNG with transparent background and content bbox `858x604`).
- Created reusable `BrandLogo` (`next/image` rendering `/Logo.png`) with tight transparent-padding framing (`.brand-logo-frame`, `.brand-logo-frame.is-compact`, `.brand-logo-img`) on `#f4f0e8` paper surface in dark mode so dark icon/text strokes keep clear contrast, and transparent surface under `.ls-app[data-theme="paper"]`.
- Replaced previous `.brand-mark` / text lockups in `Brand` (`SiteNav`, `Footer`, `AuthShell`, `OnboardingFlow`, `error.tsx`, `not-found.tsx`, `DashboardClient`), `DashboardSidebar`, `DashboardShell` (loading, paused, and mobile header), and `JoinRoomClient`.
- Removed `apps/web/src/app/icon.svg` and configured `metadata.icons` (`icon`, `shortcut`, `apple` -> `/Logo.png`) in `apps/web/src/app/layout.tsx`.

Commands & tests executed:
- `tsc --noEmit` (passed, 0 errors after final edit)
- `eslint .` (passed, 0 errors/warnings after final edit)
- `NEXT_DIST_DIR=.next-verify ./node_modules/.bin/next build` (all 21 routes built)
- Live Next.js HTTP + headless Chrome check on port `3012`: `/Logo.png` returned `200 OK` (`image/png`), `/icon.svg` returned `404`, `/` and `/login` HTML emitted `<link rel="icon" href="/Logo.png" type="image/png"/>` and rendered `.brand-logo-frame`; screenshots visually verified clean framing with no clipping.
- CodeRabbit CLI: unavailable in this environment (`coderabbit` / `cr` not installed).

## Date: 2026-12-15 (Follow-up)
Feature: Transparent Brand Logo Simplification (No Wrapper File / No Background Box)
Status: COMPLETED

Files modified:
- `apps/web/src/components/SiteNav.tsx`
- `apps/web/src/components/dashboard/DashboardSidebar.tsx`
- `apps/web/src/components/dashboard/DashboardShell.tsx`
- `apps/web/src/components/rooms/JoinRoomClient.tsx`
- `apps/web/src/app/globals.css`
- `apps/web/src/app/dashboard/dashboard.css`
- `progress.md`

Files removed:
- `apps/web/src/components/BrandLogo.tsx`

Implementation details:
- Removed `BrandLogo.tsx` and moved `BrandMark` directly into `apps/web/src/components/SiteNav.tsx`.
- Removed the `#f4f0e8` background pill and border from `.brand-logo` in `globals.css` and `.ls-app[data-theme="paper"]` in `dashboard.css` so `/Logo.png` renders completely transparently.

Commands & tests executed:
- `tsc --noEmit` (passed, 0 errors after final edit)
- `eslint .` (passed, 0 errors/warnings after final edit)
- `NEXT_DIST_DIR=.next-verify ./node_modules/.bin/next build` (all 21 routes built)
- Live `/` render + headless Chrome screenshot verified transparent rendering with `/Logo.png` favicon links.

## Date: 2026-12-16
Feature: Delegate Passwordless Magic-Link Email Delivery from Auth.js to FastAPI Gmail SMTP
Status: COMPLETED

Files created:
- `apps/api/app/routers/internal_email.py`

Files modified:
- `apps/api/pyproject.toml`
- `apps/api/requirements.txt`
- `apps/api/app/core/config.py`
- `apps/api/app/main.py`
- `apps/api/tests/test_security_rate_limit.py`
- `apps/api/.env.example`
- `apps/api/.env`
- `apps/web/src/auth.ts`
- `apps/web/src/lib/server/auth-adapter.ts`
- `apps/web/src/lib/server/backend-token.ts`
- `apps/web/src/components/auth/PasswordlessAuthForm.tsx`
- `apps/web/.env.example`
- `apps/web/.env`
- `.env.example`
- `docs/security/authentication-architecture.md`
- `docs/setup/authentication-setup.md`
- `docs/security/rate-limiting.md`
- `progress.md`

Files removed:
- `apps/web/src/lib/server/resend-email.ts`

Implementation details:
- Added `email-validator==2.4.0` (`dnspython==2.9.2`) to `apps/api` for `EmailStr` validation.
- Created `POST /internal/send-magic-link` in `apps/api/app/routers/internal_email.py` and registered it in `apps/api/app/main.py`.
- Validated `x-internal-secret` against `BACKEND_TOKEN_SIGNING_KEY` via `hmac.compare_digest` (401 on missing/invalid secret), validated `to: EmailStr` and `url` (http/https, no control characters), and sent multipart `text/plain` + HTML magic-link emails via `smtplib.SMTP_SSL("smtp.gmail.com", 465)` inside `asyncio.to_thread`.
- Replaced `next-auth/providers/resend` with a custom Edge-compatible HTTP `email` provider (`id: "email"`, `type: "email"`) in `apps/web/src/auth.ts` that calls `${SERVER_API_KEY}/internal/send-magic-link` with `x-internal-secret` and throws explicitly when `!res.ok`.
- Moved `checkEmailRequestRateLimit` to `apps/web/src/lib/server/auth-adapter.ts`, updated `PasswordlessAuthForm.tsx` to invoke `signIn("email", ...)`, deleted `resend-email.ts`, and removed `AUTH_RESEND_KEY` across code and env files.

Commands & tests executed:
- `python -m compileall -q app`, `ruff check .`, `mypy app` (35 source files, 0 errors)
- `python -m unittest discover -s tests -p "test_*.py" -v`: 19 unit tests ran & passed (1 DB E2E class skipped without `LETSPEAK_RUN_DB_TESTS=1`; `LETSPEAK_RUN_DB_TESTS=1` hit `TimeoutError` and `db.prisma.io` DNS resolution failure in this environment)
- `tsc --noEmit` (passed, 0 errors), `eslint .` (passed, 0 errors/warnings), `NEXT_DIST_DIR=.next-verify ./node_modules/.bin/next build` (all 21 routes + 87.6 kB Edge Middleware compiled cleanly; temporary `.next-verify` cleaned)
- CodeRabbit CLI: unavailable in this environment; changes manually reviewed.


## Date: 2026-12-18
Feature: Email/Password + Google OAuth Authentication, Conflict Prevention, Explicit Account Linking, Rate Limiting & OpenRouter AI Usage Controls
Status: TESTED

Files created:
- `apps/api/alembic/versions/b7d4a1e9c302_enforce_normalized_email_and_oauth_uniqueness.py`
- `apps/web/src/app/api/auth/signup/route.ts`
- `apps/web/src/app/api/auth/link/google/route.ts`

Files modified:
- `apps/api/pyproject.toml`
- `apps/api/uv.lock`
- `apps/api/requirements.txt`
- `apps/api/app/models.py`
- `apps/api/app/core/config.py`
- `apps/api/app/core/security.py`
- `apps/api/app/core/rate_limit.py`
- `apps/api/app/auth.py`
- `apps/api/app/main.py`
- `apps/api/app/modules/assistant/schemas.py`
- `apps/api/app/modules/assistant/usage.py`
- `apps/api/app/modules/assistant/provider.py`
- `apps/api/app/modules/assistant/router.py`
- `apps/api/tests/test_security_rate_limit.py`
- `apps/api/tests/test_api_e2e.py`
- `apps/web/src/auth.config.ts`
- `apps/web/src/auth.ts`
- `apps/web/src/app/api/auth/[...nextauth]/route.ts`
- `apps/web/src/app/api/proxy/[...path]/route.ts`
- `apps/web/src/lib/server/auth-adapter.ts`
- `apps/web/src/lib/server/backend-token.ts`
- `apps/web/src/lib/auth.ts`
- `apps/web/src/components/auth/validation.ts`
- `apps/web/src/components/auth/LoginForm.tsx`
- `apps/web/src/components/auth/SignupForm.tsx`
- `apps/web/src/app/dashboard/settings/page.tsx`
- `apps/web/src/components/settings/SettingsView.tsx`
- `.env.example`
- `apps/api/.env.example`
- `progress.md`

Files removed:
- `apps/api/app/routers/internal_email.py`
- `apps/web/src/components/auth/PasswordlessAuthForm.tsx`

Implementation details:
- Removed SMTP magic-link delivery (`internal_email.py`, `PasswordlessAuthForm.tsx`, `SmtpEmailSettings`, and `AUTH_RESEND_KEY`/`SMTP_*` placeholders) and replaced it with immediate email+password registration/login alongside Google OAuth in Auth.js v5 (`Credentials` + `Google`).
- Added `argon2-cffi==25.1.0` for Argon2id password hashing (`Type.ID`, `hash_password`, `verify_password`, `verify_dummy_password` timing guard) and normalized all emails via `trim().toLowerCase()`.
- Added Alembic migration `b7d4a1e9c302` adding `uq_users_email_normalized` (`lower(btrim(email))` unique index), `ck_users_email_normalized` check constraint, and `uq_oauth_accounts_user_provider` (`(user_id, provider)` unique constraint).
- Blocked silent same-email linking between Google OAuth and email/password accounts (409 Conflict with clear instructions) and handled concurrent signup races cleanly via `IntegrityError` handling.
- Implemented explicit authenticated linking: Google-only users can add a password via `POST /auth/password` in Settings -> Account (and existing password users must supply `current_password`), and password users can explicitly link their matching verified Google account via `POST /api/auth/link/google` (signed `httpOnly` `letspeak_link_intent` cookie + session verification -> `POST /internal/auth/oauth/link`).
- Added env-configurable PostgreSQL-backed rate limits (`rate_limit_buckets` with single-round-trip multi-bucket batching) for signup (`AUTH_SIGNUP_PER_HOUR`), login IP/email (`AUTH_LOGIN_IP_LIMIT`, `AUTH_LOGIN_EMAIL_LIMIT`), Google OAuth callbacks (`AUTH_OAUTH_IP_LIMIT` in both FastAPI and `/api/auth/[...nextauth]`), password/link operations (`AUTH_PASSWORD_USER_LIMIT`), and OpenRouter AI requests per user & per IP (`AI_RATE_LIMIT_PER_MINUTE`, `AI_RATE_LIMIT_PER_HOUR`, `AI_IP_RATE_LIMIT_PER_MINUTE`, `AI_IP_RATE_LIMIT_PER_HOUR`, `AI_IP_DAILY_REQUEST_LIMIT`).
- Enhanced OpenRouter provider handling (`OPENROUTER_API_KEY` alias, `AssistantRateLimitError` -> 429 with `Retry-After`, `AssistantTimeoutError` -> 504, sanitized 503 errors) and added `GET /api/v1/assistant/usage`.

Commands & tests executed:
- `uv add argon2-cffi` & `uv export --frozen --no-dev --no-hashes --no-emit-project --no-header --no-annotate --format requirements-txt -o requirements.txt`: PASS
- `uv run --env-file .env alembic upgrade head`: PASS (`b7d4a1e9c302 (head)`)
- `ruff check .` & `mypy app`: PASS (0 errors across 34 source files)
- `python -m unittest discover -s tests -p "test_*.py" -v`: 19 unit tests PASS (1 DB E2E class skipped without flag)
- `LETSPEAK_RUN_DB_TESTS=1 uv run --env-file .env python -m unittest tests/test_api_e2e.py -v`: PASS (7/7 PostgreSQL isolated-schema E2E tests passed in 441.355s)
- `node --experimental-strip-types` frontend validation & link-intent token check: PASS
- `NEXT_DIST_DIR=.next-verify ./node_modules/.bin/next build`: PASS (22 routes + 87.6 kB Middleware)
- Live Next.js (`next start`) + FastAPI (`uvicorn`) full-stack integration test (isolated schema): PASS (`FULLSTACK_WEB_API_E2E_OK` covering protected `/dashboard`/`/onboarding` redirects, 401 API rejections, `/api/auth/signup`, duplicate 409, Auth.js credentials login + invalid password rejection, `/api/proxy/auth/me`, `/api/proxy/auth/methods`, `/api/auth/ws-token`, `/api/auth/link/google`, and 429 on `/api/auth/callback/google`)
- `tsc --noEmit` & `eslint .` after cleaning `.next-verify` and `tsconfig.json`: PASS (0 errors)
- CodeRabbit CLI: unavailable in this environment (`coderabbit not found`, `cr not found`); manual security and diff review completed.

Remaining issues / external credentials note:
- Live Google OAuth round-trip against Google's servers requires valid `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` configured in `apps/web/.env` with `/api/auth/callback/google` authorized redirect URIs; live OpenRouter calls require a valid `AI_API_KEY` (or `OPENROUTER_API_KEY`) in `apps/api/.env`.


## Date: 2026-12-19
Feature: Wider Brand Logo Resizing & Scrollable Home Navbar
Status: TESTED

Files modified:
- `apps/web/src/components/SiteNav.tsx`
- `apps/web/src/app/globals.css`
- `progress.md`

Implementation details:
- Updated `BrandMark` in `apps/web/src/components/SiteNav.tsx` to match the new wider `/Logo.png` intrinsic dimensions (`2688x1512`) with compact `sizes` (`84px` default, `68px` compact).
- Updated `.brand-logo` (`84px x 42px`), `.brand-logo.is-compact` (`68px x 34px`), and `.brand-logo-img` in `apps/web/src/app/globals.css`, removing the previous `scale(1.55)` crop transform so the cursive wordmark renders small and unclipped.
- Changed `.site-nav` from `position: fixed` to `position: absolute` in `apps/web/src/app/globals.css` and removed the scroll-state listener in `SiteNav.tsx`, so the home page navbar scrolls naturally with the page instead of staying fixed at the top.

Commands & tests executed:
- `NEXT_DIST_DIR=.next-verify ./node_modules/.bin/next build`: PASS (22 routes + 87.6 kB Middleware; `.next-verify` cleaned afterwards)
- `tsc --noEmit` & `eslint .`: PASS (0 errors)


## Date: 2026-12-19
Feature: Pre-Launch Security Hardening Fixes
Status: TESTED

Files modified:
- `apps/api/app/auth.py`
- `apps/api/app/core/rate_limit.py`
- `apps/api/app/main.py`
- `apps/api/app/modules/assistant/provider.py`
- `apps/api/tests/test_security_rate_limit.py`
- `apps/web/next.config.ts`
- `apps/web/package.json`
- `apps/web/src/app/api/proxy/[...path]/route.ts`
- `apps/web/src/auth.config.ts`
- `apps/web/src/auth.ts`
- `apps/web/src/middleware.ts`
- `pnpm-lock.yaml`
- `progress.md`

Implementation details:
- Moved user lookup and Argon2id password/dummy verification outside `immediate_transaction()` in `_verify_credentials_core` (`apps/api/app/auth.py`) so concurrent logins cannot hold the global PostgreSQL advisory write lock during CPU/memory-heavy hashing; also revoked existing opaque `sessions` rows on password change in `update_or_set_password`.
- Hardened proxy IP trust in `apps/api/app/core/rate_limit.py` (`_is_trusted_proxy_ip` fails closed outside Vercel when `TRUSTED_PROXY_CIDRS` is empty; `x-vercel-forwarded-for` is only trusted when `VERCEL` runtime env is set).
- Hardened `getClientIpFromHeaders()` in `apps/web/src/auth.ts` and header forwarding in `apps/web/src/app/api/proxy/[...path]/route.ts` to only trust/forward `x-vercel-forwarded-for` on Vercel, prefer `x-real-ip`, and fall back to the rightmost `x-forwarded-for` entry instead of the leftmost spoofable hop.
- Disabled FastAPI `/docs`, `/redoc`, and `/openapi.json` when `APP_ENV=production` in `apps/api/app/main.py`.
- Sanitized the unconfigured AI assistant error message in `apps/api/app/modules/assistant/provider.py` so env var names and file paths are not returned to clients.
- Hardened redirect validators in `apps/web/src/middleware.ts` and `apps/web/src/auth.config.ts` to reject backslash paths (`\`).
- Added HTTP security headers in `apps/web/next.config.ts` (`X-Content-Type-Options`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy` allowing `camera=(self), microphone=(self)`, baseline `Content-Security-Policy: frame-ancestors 'self'; base-uri 'self'; object-src 'none';`, and production `Strict-Transport-Security`).
- Removed unused runtime dependency `grapify` from `apps/web/package.json` and updated `pnpm-lock.yaml`.

Commands & tests executed:
- `uv --directory apps/api run ruff check .`: PASS
- `uv --directory apps/api run mypy app`: PASS (34 source files, 0 issues)
- `uv --directory apps/api run python -m unittest discover -s tests -p "test_*.py" -v`: PASS (19/19 unit tests passed including new proxy-spoofing assertions; 1 PostgreSQL E2E class skipped without `LETSPEAK_RUN_DB_TESTS=1`)
- `pnpm --filter @letspeak/web remove grapify`: PASS (-1 package in 4.2s)
- `./node_modules/.bin/tsc -p apps/web/tsconfig.json --noEmit` & `eslint .`: PASS (0 errors)
- `NEXT_DIST_DIR=.next-verify ./node_modules/.bin/next build`: PASS (22 routes + 87.6 kB Middleware; `.next-verify` removed and `tsconfig.json` restored afterwards)
- `pnpm audit --prod`: 4 transitive `postcss` advisories (2 high, 2 moderate) under `next@15.5.29` (patched in `postcss >=8.5.23`); 0 advisories in `next-auth`, `react`, or `@designcodeio/threeui`.
- CodeRabbit CLI: unavailable in this environment (`coderabbit not found`, `cr not found`).

Remaining issues / pre-launch reminders:
- Update `next` / transitive `postcss` (`>=8.5.23`) to clear the 4 build-time `postcss` advisories.
- Set `TRUST_PROXY_HEADERS=true` and `TRUSTED_PROXY_CIDRS` accurately for the production host, add TURN relay for WebRTC privacy/NAT reliability, deploy FastAPI on a WebSocket-capable persistent runtime (not serverless `@vercel/python`), add Privacy Policy / Terms pages, add abuse reporting, and add an `og:image` banner.

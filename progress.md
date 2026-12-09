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

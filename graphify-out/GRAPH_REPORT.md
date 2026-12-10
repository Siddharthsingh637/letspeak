# Graph Report - letspeak  (2026-12-09)

## Corpus Check
- 138 files · ~105,183 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 11 file(s) not represented in the graph (top: .example 3, (none) 1, .db 1)

## Summary
- 898 nodes · 2347 edges · 51 communities (39 shown, 12 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 110 edges (avg confidence: 0.93)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `7c115fb7`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- AppIcons.tsx
- auth.py
- matching_service.py
- topics.ts
- room_service.py
- auth.ts
- app/page.tsx
- ChatInterface.tsx
- web/package.json
- PeerChannelManager
- SpeakMatchView.tsx
- test_api_e2e.py
- MeetingWorkspace.tsx
- progress.ts
- compilerOptions
- package.json
- react
- VideoConversation.tsx
- UserOut
- tasks
- next
- scripts
- SharedTopicWheel.tsx
- pnpm-workspace.yaml
- letspeak-api
- topics.py
- OverviewView.tsx
- provider.py
- main.py
- assistant/router.py
- users/service.py
- MessagesView.tsx
- useDashboardContext.tsx
- RoomsDashboard.tsx
- postgres.py
- sessions.py
- DashboardSidebar.tsx
- get_engine
- room.py
- UserProfilePatch
- speak/TopicWheel.tsx
- DashboardContextValue
- SettingsView

## God Nodes (most connected - your core abstractions)
1. `UserOut` - 59 edges
2. `next` - 42 edges
3. `react` - 39 edges
4. `get_current_user()` - 34 edges
5. `IconBase()` - 28 edges
6. `apiRequest()` - 28 edges
7. `connect()` - 25 edges
8. `useDashboard()` - 25 edges
9. `ArrowRightIcon()` - 24 edges
10. `immediate_transaction()` - 23 edges

## Surprising Connections (you probably didn't know these)
- `me()` --uses--> `UserOut`  [INFERRED]
  apps/api/app/auth.py → apps/api/app/core/security.py
- `assistant_chat()` --uses--> `UserOut`  [INFERRED]
  apps/api/app/modules/assistant/router.py → apps/api/app/core/security.py
- `patch_profile()` --uses--> `UserOut`  [INFERRED]
  apps/api/app/modules/users/router.py → apps/api/app/core/security.py
- `read_profile()` --uses--> `UserOut`  [INFERRED]
  apps/api/app/modules/users/router.py → apps/api/app/core/security.py
- `get_profile()` --uses--> `UserOut`  [INFERRED]
  apps/api/app/modules/users/service.py → apps/api/app/core/security.py

## Import Cycles
- None detected.

## Communities (51 total, 12 thin omitted)

### Community 0 - "AppIcons.tsx"
Cohesion: 0.23
Nodes (21): CheckIcon(), CopyIcon(), IconBase(), IconProps, MicIcon(), MicOffIcon(), OverviewIcon(), PauseIcon() (+13 more)

### Community 1 - "auth.py"
Cohesion: 0.11
Nodes (14): _create_session(), _delete_session(), hash_password(), login(), LoginRequest, logout(), me(), _normalize_email() (+6 more)

### Community 2 - "matching_service.py"
Cohesion: 0.12
Nodes (30): block_user(), cancel_matching(), end_match(), get_match(), match_call_ws(), matching_queue_ws(), matching_status(), start_matching() (+22 more)

### Community 3 - "topics.ts"
Cohesion: 0.15
Nodes (17): metadata, SoloPracticePage(), SoloSessionPhase, SoloPracticeWorkspace(), handleEnd(), handleGenerateTopic(), handlePracticeAgain(), SoloSessionSummary() (+9 more)

### Community 4 - "room_service.py"
Cohesion: 0.18
Nodes (19): connect(), db_path(), immediate_transaction(), init_db(), RoomDetailOut, _build_room_detail(), _check_room_alive(), create_room() (+11 more)

### Community 5 - "auth.ts"
Cohesion: 0.07
Nodes (45): LoginPage(), metadata, metadata, SignupPage(), AuthShell(), Props, Errors, LoginForm() (+37 more)

### Community 6 - "app/page.tsx"
Cohesion: 0.10
Nodes (27): Home(), AiAssistant(), POINTS, Faq(), FAQS, FEATURES, Features(), FinalCta() (+19 more)

### Community 7 - "ChatInterface.tsx"
Cohesion: 0.14
Nodes (18): AssistantPage(), metadata, ChatInput(), CAPABILITIES, ChatInterface(), handleRetry(), submitPrompt(), ChatMessage() (+10 more)

### Community 8 - "web/package.json"
Cohesion: 0.07
Nodes (34): compat, dependencies, @designcodeio/threeui@1.2.0, grapify@^1.0.7, next@^15.5.6, react@^19.1.1, react-dom@^19.1.1, devDependencies (+26 more)

### Community 9 - "PeerChannelManager"
Cohesion: 0.13
Nodes (4): ConnectedPeer, MatchingSocketManager, PeerChannelManager, PeerMediaState

### Community 10 - "SpeakMatchView.tsx"
Cohesion: 0.12
Nodes (25): metadata, SpeakPage(), ClockIcon(), MatchingPhase, MatchingStatus(), polar(), slicePath(), SpeakMatchView() (+17 more)

### Community 11 - "test_api_e2e.py"
Cohesion: 0.09
Nodes (5): ApiClient, _free_port(), LetspeakApiTests, ws_flow(), block_active_call()

### Community 12 - "MeetingWorkspace.tsx"
Cohesion: 0.15
Nodes (25): metadata, RoomDetailPage(), InviteFriends(), JoinRoomClient(), handleJoin(), MeetingWorkspace(), handleEndMeeting(), handleJoinMeeting() (+17 more)

### Community 13 - "progress.ts"
Cohesion: 0.20
Nodes (13): metadata, ProgressPage(), ActivityChart(), ProgressOverview(), ProgressView(), ApiProgressResponse, DailyPracticePoint, EMPTY_WEEKLY_ACTIVITY (+5 more)

### Community 14 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 15 - "package.json"
Cohesion: 0.16
Nodes (13): devDependencies, turbo@^2.6.1, typescript@^5.9.3, name, packageManager, private, scripts, build (+5 more)

### Community 16 - "react"
Cohesion: 0.47
Nodes (5): CameraPreview(), MatchFound(), ActiveMatch, MediaPermissionState, react

### Community 17 - "VideoConversation.tsx"
Cohesion: 0.30
Nodes (9): GridParticipant, VideoParticipantGrid(), formatTimer(), VideoConversation(), handleBlock(), handleEnd(), blockSpeakingUser(), endSpeakingMatch() (+1 more)

### Community 18 - "UserOut"
Cohesion: 0.23
Nodes (16): get_current_user(), get_optional_current_user(), get_user_from_token(), _user_out(), UserOut, create_room(), end_room(), enter_meeting() (+8 more)

### Community 19 - "tasks"
Cohesion: 0.18
Nodes (10): dependsOn, outputs, cache, persistent, $schema, tasks, build, dev (+2 more)

### Community 20 - "next"
Cohesion: 0.11
Nodes (14): nextConfig, DashboardLayout(), metadata, JoinRoomPage(), metadata, instrumentSerif, metadata, onest (+6 more)

### Community 21 - "scripts"
Cohesion: 0.22
Nodes (8): name, private, scripts, build, dev, lint, typecheck, version

### Community 22 - "SharedTopicWheel.tsx"
Cohesion: 0.29
Nodes (7): polar(), SharedSpinEvent, SharedTopicWheel(), slicePath(), truncateLabel(), WHEEL_FILLS, RoomTopic

### Community 27 - "topics.py"
Cohesion: 0.17
Nodes (12): list_topics(), pick_random_topic(), _to_out(), TopicOut, WheelTopicsOut, get_topic_by_id(), get_topics_for_categories(), get_wheel_topics() (+4 more)

### Community 28 - "OverviewView.tsx"
Cohesion: 0.19
Nodes (14): DashboardPage(), metadata, OverviewContextPanel(), OverviewView(), RecentConversations(), SpeakingStats(), WelcomeSection(), ArrowRightIcon() (+6 more)

### Community 29 - "provider.py"
Cohesion: 0.20
Nodes (8): assistant_settings(), AssistantSettings, AssistantUnavailableError, complete_chat(), _request_completion(), HistoryMessage, AssistantProviderTests, mock_async_client()

### Community 30 - "main.py"
Cohesion: 0.17
Nodes (9): api_v1_prefix(), app_environment(), app_name(), cookie_secure(), cors_origins(), debug_enabled(), health(), versioned_health() (+1 more)

### Community 31 - "assistant/router.py"
Cohesion: 0.19
Nodes (6): assistant_chat(), assistant_status(), AssistantStatus, ChatRequest, ChatResponse, chat()

### Community 32 - "users/service.py"
Cohesion: 0.19
Nodes (7): patch_profile(), read_profile(), UserProfileOut, _ensure_profile(), get_profile(), _load_profile(), update_profile()

### Community 33 - "MessagesView.tsx"
Cohesion: 0.20
Nodes (14): MessagesPage(), metadata, MessagesIcon(), SearchIcon(), ConversationList(), ConversationPanel(), MessagesView(), handleSend() (+6 more)

### Community 34 - "useDashboardContext.tsx"
Cohesion: 0.22
Nodes (14): SettingsTab, TABS, TOPIC_CATEGORIES, TopicCategory, DashboardContext, DashboardProvider(), AVATAR_COLORS, DEFAULT_PREFERENCES (+6 more)

### Community 35 - "RoomsDashboard.tsx"
Cohesion: 0.18
Nodes (12): metadata, RoomsPage(), CloseIcon(), CreateRoomDialog(), handleSubmit(), extractInviteToken(), RoomsDashboard(), handleJoinSubmit() (+4 more)

### Community 36 - "postgres.py"
Cohesion: 0.18
Nodes (4): run_migrations_offline(), run_migrations_online(), Base, database_url()

### Community 37 - "sessions.py"
Cohesion: 0.25
Nodes (7): DailyPracticePointOut, get_progress(), ProgressSummaryOut, RecentSessionOut, record_solo_session(), RecordSoloSessionRequest, SoloSessionOut

### Community 38 - "DashboardSidebar.tsx"
Cohesion: 0.27
Nodes (8): DashboardSidebar(), PRIMARY_NAV, getInitials(), UserProfileMenu(), HelpIcon(), LogoutIcon(), SettingsIcon(), SidebarToggleIcon()

### Community 39 - "get_engine"
Cohesion: 0.20
Nodes (5): lifespan(), close_database_connections(), get_engine(), get_session(), get_session_factory()

### Community 40 - "room.py"
Cohesion: 0.27
Nodes (6): CreateRoomRequest, InvitePreviewOut, RoomParticipantOut, RoomSummaryOut, SpinResultOut, SpinWheelRequest

### Community 42 - "speak/TopicWheel.tsx"
Cohesion: 0.46
Nodes (7): polar(), slicePath(), TopicWheel(), handleSpin(), truncateLabel(), WHEEL_FILLS, pickRandomTopicIndex()

### Community 44 - "SettingsView"
Cohesion: 0.33
Nodes (3): metadata, SettingsPage(), SettingsView()

## Knowledge Gaps
- **1 isolated node(s):** `letspeak-api`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 260 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **12 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `react` to `AppIcons.tsx`, `MessagesView.tsx`, `useDashboardContext.tsx`, `RoomsDashboard.tsx`, `topics.ts`, `auth.ts`, `DashboardSidebar.tsx`, `ChatInterface.tsx`, `web/package.json`, `app/page.tsx`, `SpeakMatchView.tsx`, `speak/TopicWheel.tsx`, `MeetingWorkspace.tsx`, `progress.ts`, `VideoConversation.tsx`, `next`, `SharedTopicWheel.tsx`, `OverviewView.tsx`?**
  _High betweenness centrality (0.080) - this node is a cross-community bridge._
- **Are the 42 inferred relationships involving `UserOut` (e.g. with `me()` and `assistant_chat()`) actually correct?**
  _`UserOut` has 42 INFERRED edges - model-reasoned connections that need verification._
- **What connects `letspeak-api` to the rest of the system?**
  _1 weakly-connected nodes found - possible missing edges._
- **Should `auth.py` be split into smaller, more focused modules?**
  _Cohesion score 0.11051693404634581 - nodes in this community are weakly interconnected._
- **Why does `next` connect `next` to `MessagesView.tsx`, `useDashboardContext.tsx`, `RoomsDashboard.tsx`, `topics.ts`, `auth.ts`, `DashboardSidebar.tsx`, `ChatInterface.tsx`, `web/package.json`, `app/page.tsx`, `SpeakMatchView.tsx`, `MeetingWorkspace.tsx`, `progress.ts`, `SettingsView`, `OverviewView.tsx`?**
  _High betweenness centrality (0.071) - this node is a cross-community bridge._
- **Should `matching_service.py` be split into smaller, more focused modules?**
  _Cohesion score 0.12367149758454106 - nodes in this community are weakly interconnected._
- **Why does `UserOut` connect `UserOut` to `users/service.py`, `auth.py`, `matching_service.py`, `room_service.py`, `sessions.py`, `topics.py`, `assistant/router.py`?**
  _High betweenness centrality (0.031) - this node is a cross-community bridge._
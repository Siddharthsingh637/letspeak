# Graph Report - letspeak  (2026-12-08)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 769 nodes · 2032 edges · 27 communities (23 shown, 4 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 85 edges (avg confidence: 0.93)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `ba368136`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11
- Community 12
- Community 13
- Community 14
- Community 15
- Community 16
- Community 17
- Community 18
- Community 19
- Community 20
- Community 21
- Community 22
- Community 24
- Community 26

## God Nodes (most connected - your core abstractions)
1. `UserOut` - 49 edges
2. `next` - 42 edges
3. `react` - 39 edges
4. `IconBase()` - 28 edges
5. `useDashboard()` - 25 edges
6. `connect()` - 24 edges
7. `ArrowRightIcon()` - 24 edges
8. `SpeakMatchView()` - 23 edges
9. `apiRequest()` - 23 edges
10. `MeetingWorkspace()` - 22 edges

## Surprising Connections (you probably didn't know these)
- `block_user()` --uses--> `UserOut`  [INFERRED]
  apps/api/app/routers/matching.py → apps/api/app/auth.py
- `cancel_matching()` --uses--> `UserOut`  [INFERRED]
  apps/api/app/routers/matching.py → apps/api/app/auth.py
- `end_match()` --uses--> `UserOut`  [INFERRED]
  apps/api/app/routers/matching.py → apps/api/app/auth.py
- `get_match()` --uses--> `UserOut`  [INFERRED]
  apps/api/app/routers/matching.py → apps/api/app/auth.py
- `matching_status()` --uses--> `UserOut`  [INFERRED]
  apps/api/app/routers/matching.py → apps/api/app/auth.py

## Import Cycles
- None detected.

## Communities (27 total, 4 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.06
Nodes (62): DashboardLayout(), metadata, DashboardPage(), metadata, metadata, RoomsPage(), DashboardShell(), DashboardShellFrame() (+54 more)

### Community 1 - "Community 1"
Cohesion: 0.06
Nodes (30): _cookie_secure(), _create_session(), _delete_session(), _get_current_user(), get_optional_current_user(), get_user_from_token(), hash_password(), login() (+22 more)

### Community 2 - "Community 2"
Cohesion: 0.08
Nodes (39): block_user(), cancel_matching(), end_match(), get_match(), match_call_ws(), matching_queue_ws(), matching_status(), start_matching() (+31 more)

### Community 3 - "Community 3"
Cohesion: 0.06
Nodes (41): metadata, SettingsPage(), metadata, SoloPracticePage(), SettingsTab, SettingsView(), TABS, SoloPracticeWorkspace() (+33 more)

### Community 4 - "Community 4"
Cohesion: 0.13
Nodes (35): UserOut, immediate_transaction(), create_room(), end_room(), enter_meeting(), get_room(), join_invite(), leave_room() (+27 more)

### Community 5 - "Community 5"
Cohesion: 0.09
Nodes (40): LoginPage(), metadata, metadata, SignupPage(), AuthShell(), Props, Errors, LoginForm() (+32 more)

### Community 6 - "Community 6"
Cohesion: 0.08
Nodes (32): nextConfig, instrumentSerif, metadata, onest, Home(), AiAssistant(), POINTS, Faq() (+24 more)

### Community 7 - "Community 7"
Cohesion: 0.10
Nodes (29): AssistantPage(), metadata, MessagesPage(), metadata, ChatInput(), CAPABILITIES, ChatInterface(), handleRetry() (+21 more)

### Community 8 - "Community 8"
Cohesion: 0.07
Nodes (34): compat, dependencies, @designcodeio/threeui@1.2.0, grapify@^1.0.7, next@^15.5.6, react@^19.1.1, react-dom@^19.1.1, devDependencies (+26 more)

### Community 9 - "Community 9"
Cohesion: 0.12
Nodes (5): ConnectedPeer, handle_webrtc_message(), MatchingSocketManager, PeerChannelManager, PeerMediaState

### Community 10 - "Community 10"
Cohesion: 0.13
Nodes (22): metadata, SpeakPage(), ClockIcon(), MatchingPhase, MatchingStatus(), polar(), slicePath(), SpeakMatchView() (+14 more)

### Community 11 - "Community 11"
Cohesion: 0.10
Nodes (4): ApiClient, _free_port(), LetspeakApiTests, ws_flow()

### Community 12 - "Community 12"
Cohesion: 0.15
Nodes (21): metadata, RoomDetailPage(), MeetingWorkspace(), handleEndMeeting(), handleJoinMeeting(), handleLeave(), handleSpin(), handleStartSession() (+13 more)

### Community 13 - "Community 13"
Cohesion: 0.18
Nodes (14): metadata, ProgressPage(), ActivityChart(), ProgressOverview(), ProgressView(), ApiProgressResponse, DailyPracticePoint, EMPTY_WEEKLY_ACTIVITY (+6 more)

### Community 14 - "Community 14"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 15 - "Community 15"
Cohesion: 0.16
Nodes (13): devDependencies, turbo@^2.6.1, typescript@^5.9.3, name, packageManager, private, scripts, build (+5 more)

### Community 16 - "Community 16"
Cohesion: 0.31
Nodes (6): ShareIcon(), InviteFriends(), RoomLobby(), CameraPreview(), MatchFound(), MediaPermissionState

### Community 17 - "Community 17"
Cohesion: 0.29
Nodes (9): GridParticipant, VideoParticipantGrid(), handleLeaveMatch(), VideoConversation(), handleBlock(), handleEnd(), blockSpeakingUser(), endSpeakingMatch() (+1 more)

### Community 18 - "Community 18"
Cohesion: 0.20
Nodes (8): ApiError, WS_BASE_URL, API_BASE_URL, ICE_SERVERS, PeerSnapshotInfo, RemotePeer, RemotePeerMedia, SignalingConnectionState

### Community 19 - "Community 19"
Cohesion: 0.18
Nodes (10): dependsOn, outputs, cache, persistent, $schema, tasks, build, dev (+2 more)

### Community 20 - "Community 20"
Cohesion: 0.33
Nodes (7): JoinRoomPage(), metadata, JoinRoomClient(), handleJoin(), joinRoomByInvite(), previewRoomInvite(), useMediaPreview()

### Community 21 - "Community 21"
Cohesion: 0.22
Nodes (8): name, private, scripts, build, dev, lint, typecheck, version

### Community 22 - "Community 22"
Cohesion: 0.33
Nodes (6): polar(), SharedSpinEvent, SharedTopicWheel(), slicePath(), truncateLabel(), WHEEL_FILLS

## Knowledge Gaps
- **1 isolated node(s):** `letspeak-api`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 210 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **4 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `Community 5` to `Community 0`, `Community 3`, `Community 6`, `Community 7`, `Community 8`, `Community 10`, `Community 13`, `Community 16`, `Community 17`, `Community 18`, `Community 20`, `Community 22`?**
  _High betweenness centrality (0.110) - this node is a cross-community bridge._
- **Are the 36 inferred relationships involving `UserOut` (e.g. with `block_user()` and `cancel_matching()`) actually correct?**
  _`UserOut` has 36 INFERRED edges - model-reasoned connections that need verification._
- **What connects `letspeak-api` to the rest of the system?**
  _1 weakly-connected nodes found - possible missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.061156235069278544 - nodes in this community are weakly interconnected._
- **Why does `next` connect `Community 6` to `Community 0`, `Community 3`, `Community 5`, `Community 7`, `Community 8`, `Community 10`, `Community 12`, `Community 13`, `Community 17`, `Community 20`?**
  _High betweenness centrality (0.097) - this node is a cross-community bridge._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.056338028169014086 - nodes in this community are weakly interconnected._
- **Why does `UserOut` connect `Community 4` to `Community 1`, `Community 2`?**
  _High betweenness centrality (0.020) - this node is a cross-community bridge._
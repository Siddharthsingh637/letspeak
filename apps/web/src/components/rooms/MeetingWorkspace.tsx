"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  endPracticeRoom,
  enterPracticeMeeting,
  getPracticeRoom,
  leavePracticeRoom,
  spinRoomWheel,
  startPracticeSession,
  type RoomDetail,
  type RoomTopic,
} from "@/lib/api/rooms";
import type { TopicCategory } from "@/lib/api/topics";
import { useDashboard } from "@/lib/hooks/useDashboardContext";
import { useMediaPreview } from "@/lib/hooks/useMediaPreview";
import { useWebRTC } from "@/lib/hooks/useWebRTC";
import { RoomLobby } from "./RoomLobby";
import type { SharedSpinEvent } from "./SharedTopicWheel";
import type { GridParticipant } from "./VideoParticipantGrid";

const InviteFriends = dynamic(
  () => import("./InviteFriends").then((mod) => mod.InviteFriends),
  { ssr: false },
);
const MeetingControls = dynamic(
  () => import("./MeetingControls").then((mod) => mod.MeetingControls),
  { ssr: false },
);
const SharedTopicWheel = dynamic(
  () => import("./SharedTopicWheel").then((mod) => mod.SharedTopicWheel),
  { ssr: false },
);
const VideoParticipantGrid = dynamic(
  () => import("./VideoParticipantGrid").then((mod) => mod.VideoParticipantGrid),
  { ssr: false },
);

export function MeetingWorkspace({ roomId }: { roomId: string }) {
  const router = useRouter();
  const { user, displayName, preferences } = useDashboard();
  const media = useMediaPreview();

  const [room, setRoom] = useState<RoomDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [entering, setEntering] = useState(false);
  const [startingMeeting, setStartingMeeting] = useState(false);
  const [spinError, setSpinError] = useState<string | null>(null);
  const [spinEvent, setSpinEvent] = useState<SharedSpinEvent | null>(null);
  const [sidePanelOpen, setSidePanelOpen] = useState(true);
  const spinNonceRef = useRef(0);

  const refreshRoom = useCallback(async () => {
    try {
      const detail = await getPracticeRoom(roomId);
      setRoom(detail);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load practice room.");
    } finally {
      setLoading(false);
    }
  }, [roomId]);

  useEffect(() => {
    void refreshRoom();
  }, [refreshRoom]);

  const viewerParticipant = room?.participants.find((p) => p.user_id === user?.id);
  const inMeeting = viewerParticipant?.status === "in_meeting";

  const handleServerEvent = useCallback(
    (evt: Record<string, unknown>) => {
      const type = evt.type;
      if (type === "room_snapshot" && evt.room) {
        setRoom(evt.room as RoomDetail);
        return;
      }
      if (type === "room_updated") {
        void refreshRoom();
        return;
      }
      if (type === "room_started") {
        setRoom((prev) =>
          prev
            ? {
                ...prev,
                status: "active",
                started_at:
                  typeof evt.started_at === "string" ? evt.started_at : prev.started_at,
              }
            : prev,
        );
        return;
      }
      if (type === "room_ended") {
        media.stopAll();
        setRoom((prev) =>
          prev
            ? {
                ...prev,
                status: "ended",
                ended_at: typeof evt.ended_at === "string" ? evt.ended_at : prev.ended_at,
              }
            : prev,
        );
        return;
      }
      if (type === "wheel_spin_started") {
        spinNonceRef.current += 1;
        const wheelTopics = (evt.wheel_topics as RoomTopic[] | undefined) ?? [];
        const selectedTopic = evt.selected_topic as RoomTopic | undefined;
        const durationMs = typeof evt.spin_duration_ms === "number" ? evt.spin_duration_ms : 3200;
        const initiatedByName =
          typeof evt.initiated_by_name === "string" ? evt.initiated_by_name : "Participant";
        if (selectedTopic) {
          setSpinError(null);
          setSpinEvent({
            nonce: spinNonceRef.current,
            wheelTopics,
            selectedTopic,
            durationMs,
            initiatedByName,
          });
          setRoom((prev) =>
            prev ? { ...prev, selected_topic: selectedTopic, wheel_topics: wheelTopics } : prev,
          );
        }
      }
    },
    [media, refreshRoom],
  );

  const rtc = useWebRTC({
    wsPath: `/ws/rooms/${encodeURIComponent(roomId)}`,
    enabled: Boolean(user && room && room.status !== "ended"),
    currentUserId: user?.id ?? 0,
    localStream: inMeeting ? media.stream : null,
    screenStream: inMeeting ? media.screenStream : null,
    audioEnabled: media.micEnabled && media.hasAudioTrack,
    videoEnabled: media.cameraEnabled && media.hasVideoTrack,
    onServerEvent: handleServerEvent,
  });

  async function handleJoinMeeting() {
    if (!room || entering) return;
    setEntering(true);
    try {
      const updated = await enterPracticeMeeting(room.public_id);
      setRoom(updated);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not enter meeting.");
    } finally {
      setEntering(false);
    }
  }

  async function handleStartSession() {
    if (!room || startingMeeting) return;
    setStartingMeeting(true);
    try {
      const updated = await startPracticeSession(room.public_id);
      setRoom(updated);
    } catch (err) {
      setSpinError(err instanceof Error ? err.message : "Could not start session.");
    } finally {
      setStartingMeeting(false);
    }
  }

  async function handleSpin(categories: TopicCategory[]) {
    if (!room) return;
    setSpinError(null);
    try {
      await spinRoomWheel(room.public_id, categories);
    } catch (err) {
      setSpinError(err instanceof Error ? err.message : "Could not spin the shared wheel.");
    }
  }

  async function handleLeave() {
    if (!room) return;
    media.stopAll();
    try {
      await leavePracticeRoom(room.public_id);
    } finally {
      router.push("/dashboard/rooms");
    }
  }

  async function handleEndMeeting() {
    if (!room) return;
    media.stopAll();
    try {
      const ended = await endPracticeRoom(room.public_id);
      setRoom(ended);
    } catch (err) {
      setSpinError(err instanceof Error ? err.message : "Could not end room.");
    }
  }

  if (loading) {
    return (
      <div className="ls-page">
        <div className="ls-panel">
          <h1>Loading practice room…</h1>
          <div className="ls-skeleton" style={{ width: "60%" }} />
        </div>
      </div>
    );
  }

  if (loadError || !room) {
    return (
      <div className="ls-page">
        <div className="ls-panel">
          <p className="ls-eyebrow">Practice rooms</p>
          <h1>Room unavailable</h1>
          <p className="ls-muted-copy" role="alert">
            {loadError ?? "This room could not be accessed."}
          </p>
          <div className="ls-state-actions">
            <Link href="/dashboard/rooms" className="ls-btn ls-btn-primary">
              Back to Practice Rooms
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (room.status === "ended") {
    return (
      <div className="ls-page">
        <section className="ls-panel">
          <p className="ls-eyebrow">Meeting ended</p>
          <h1>{room.name} has ended</h1>
          <p className="ls-muted-copy">
            The host closed this practice room. Any completed speaking time has been
            saved to your progress history.
          </p>
          {room.selected_topic ? (
            <p className="ls-muted-note">
              Last topic discussed: <strong>{room.selected_topic.label}</strong>
            </p>
          ) : null}
          <div className="ls-state-actions">
            <Link href="/dashboard/rooms" className="ls-btn ls-btn-primary">
              Back to Practice Rooms
            </Link>
            <Link href="/dashboard/progress" className="ls-btn ls-btn-ghost">
              View My Progress
            </Link>
          </div>
        </section>
      </div>
    );
  }

  const initials = (displayName || user?.full_name || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  if (!inMeeting) {
    return (
      <RoomLobby
        room={room}
        userInitials={initials || "?"}
        avatarColor={preferences.avatarColor}
        stream={media.stream}
        permissionState={media.permissionState}
        errorMessage={media.errorMessage}
        cameraEnabled={media.cameraEnabled}
        micEnabled={media.micEnabled}
        hasVideoTrack={media.hasVideoTrack}
        hasAudioTrack={media.hasAudioTrack}
        joining={entering}
        onEnableMedia={() => void media.enableMedia({ video: true, audio: true })}
        onToggleCamera={() => void media.toggleCamera()}
        onToggleMic={() => void media.toggleMicrophone()}
        onJoinMeeting={() => void handleJoinMeeting()}
      />
    );
  }

  const localTile: GridParticipant = {
    id: user?.id ?? 0,
    name: displayName || user?.full_name || "You",
    stream: media.screenStream ?? media.stream,
    videoEnabled: media.cameraEnabled && media.hasVideoTrack,
    audioEnabled: media.micEnabled && media.hasAudioTrack,
    screenSharing: Boolean(media.screenStream),
    isLocal: true,
    isCreator: room.is_creator,
    connectionState: "connected",
    avatarColor: preferences.avatarColor,
  };

  const remoteTiles: GridParticipant[] = rtc.remotePeers.map((peer) => ({
    id: peer.userId,
    name: peer.fullName,
    stream: peer.stream,
    videoEnabled: peer.media.video_enabled,
    audioEnabled: peer.media.audio_enabled,
    screenSharing: peer.media.screen_sharing,
    isLocal: false,
    isCreator: peer.userId === room.creator_id,
    connectionState: peer.connectionState,
  }));

  const allTiles = [localTile, ...remoteTiles].slice(0, 4);

  return (
    <div className="ls-meeting-shell">
      <header className="ls-meeting-topbar">
        <div>
          <span className="ls-eyebrow">
            {room.status === "active" ? "Practice in progress" : "Meeting lobby"}
          </span>
          <h1>{room.name}</h1>
        </div>

        <div className="ls-meeting-top-actions">
          <span className="ls-service-pill">
            {rtc.connectionState === "connected" ? "Live" : rtc.connectionState}
          </span>
          <button
            type="button"
            className="ls-btn ls-btn-ghost ls-btn-sm"
            onClick={() => setSidePanelOpen((v) => !v)}
          >
            {sidePanelOpen ? "Hide topic & invite" : "Topic wheel & invite"}
          </button>
        </div>
      </header>

      <div className={`ls-meeting-stage${sidePanelOpen ? " with-side" : ""}`}>
        <div className="ls-meeting-video-col">
          {room.selected_topic ? (
            <div className="ls-topic-banner" aria-live="polite">
              <span className="ls-tag">{room.selected_topic.category}</span>
              <strong>{room.selected_topic.label}:</strong>
              <span>{room.selected_topic.prompt}</span>
            </div>
          ) : null}

          <VideoParticipantGrid participants={allTiles} />
        </div>

        {sidePanelOpen ? (
          <aside className="ls-meeting-side" aria-label="Shared topic wheel and room details">
            <SharedTopicWheel
              roomStatus={room.status}
              isCreator={room.is_creator}
              initialWheelTopics={room.wheel_topics}
              persistedTopic={room.selected_topic}
              spinEvent={spinEvent}
              startingMeeting={startingMeeting}
              spinError={spinError}
              onStartMeeting={() => void handleStartSession()}
              onRequestSpin={handleSpin}
            />

            <InviteFriends
              inviteToken={room.invite_token}
              participantCount={room.participants.length}
              maxParticipants={room.max_participants}
              compact
            />

            <div className="ls-control-card">
              <span className="ls-field-label">
                In room ({room.participants.length} / {room.max_participants})
              </span>
              <ul className="ls-participant-list">
                {room.participants.map((p) => (
                  <li key={p.user_id} className="ls-participant-row">
                    <span className="ls-session-avatar" aria-hidden="true">
                      {p.full_name.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="ls-participant-meta">
                      <strong>{p.full_name}</strong>
                      <span>
                        {p.role === "creator" ? "Host" : "Participant"} ·{" "}
                        {p.status === "in_meeting" ? "In call" : "In lobby"}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        ) : null}
      </div>

      <MeetingControls
        micEnabled={media.micEnabled && media.hasAudioTrack}
        cameraEnabled={media.cameraEnabled && media.hasVideoTrack}
        screenSharing={Boolean(media.screenStream)}
        supportsScreenShare={media.supportsScreenShare}
        participantCount={room.participants.length}
        maxParticipants={room.max_participants}
        inviteToken={room.invite_token}
        isCreator={room.is_creator}
        onToggleMic={() => void media.toggleMicrophone()}
        onToggleCamera={() => void media.toggleCamera()}
        onToggleScreenShare={() => void media.toggleScreenShare()}
        onToggleParticipants={() => setSidePanelOpen((v) => !v)}
        onLeave={() => void handleLeave()}
        onEndMeeting={() => void handleEndMeeting()}
      />
    </div>
  );
}

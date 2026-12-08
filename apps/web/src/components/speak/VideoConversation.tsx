"use client";

import { useCallback, useEffect, useState } from "react";
import { ClockIcon } from "@/components/icons/AppIcons";
import { MeetingControls } from "@/components/rooms/MeetingControls";
import {
  VideoParticipantGrid,
  type GridParticipant,
} from "@/components/rooms/VideoParticipantGrid";
import { formatTimer } from "@/components/solo/SoloPracticeControls";
import {
  blockSpeakingUser,
  endSpeakingMatch,
  type ActiveMatch,
} from "@/lib/api/matching";
import { useDashboard } from "@/lib/hooks/useDashboardContext";
import { useMediaPreview } from "@/lib/hooks/useMediaPreview";
import { useWebRTC } from "@/lib/hooks/useWebRTC";

export function VideoConversation({
  match,
  media,
  onSessionFinished,
}: {
  match: ActiveMatch;
  media: ReturnType<typeof useMediaPreview>;
  onSessionFinished: (reason: string) => void;
}) {
  const { user, displayName, preferences } = useDashboard();
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [confirmBlock, setConfirmBlock] = useState(false);

  useEffect(() => {
    const interval = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const handleServerEvent = useCallback(
    (evt: Record<string, unknown>) => {
      if (evt.type === "match_ended") {
        media.stopAll();
        onSessionFinished("Your speaking partner ended the conversation.");
      }
    },
    [media, onSessionFinished],
  );

  const rtc = useWebRTC({
    wsPath: `/ws/matches/${encodeURIComponent(match.match_id)}`,
    enabled: Boolean(user),
    currentUserId: user?.id ?? 0,
    localStream: media.stream,
    screenStream: media.screenStream,
    audioEnabled: media.micEnabled && media.hasAudioTrack,
    videoEnabled: media.cameraEnabled && media.hasVideoTrack,
    onServerEvent: handleServerEvent,
  });

  async function handleEnd() {
    media.stopAll();
    try {
      await endSpeakingMatch(match.match_id);
    } finally {
      onSessionFinished("Speaking session saved to your progress.");
    }
  }

  async function handleBlock() {
    media.stopAll();
    try {
      await blockSpeakingUser(match.partner.user_id);
    } finally {
      setConfirmBlock(false);
      onSessionFinished("User blocked and conversation closed.");
    }
  }

  const localTile: GridParticipant = {
    id: user?.id ?? 0,
    name: displayName || user?.full_name || "You",
    stream: media.screenStream ?? media.stream,
    videoEnabled: media.cameraEnabled && media.hasVideoTrack,
    audioEnabled: media.micEnabled && media.hasAudioTrack,
    screenSharing: Boolean(media.screenStream),
    isLocal: true,
    connectionState: "connected",
    avatarColor: preferences.avatarColor,
  };

  const remotePeer = rtc.remotePeers[0];
  const remoteTile: GridParticipant = remotePeer
    ? {
        id: remotePeer.userId,
        name: remotePeer.fullName || match.partner.full_name,
        stream: remotePeer.stream,
        videoEnabled: remotePeer.media.video_enabled,
        audioEnabled: remotePeer.media.audio_enabled,
        screenSharing: remotePeer.media.screen_sharing,
        isLocal: false,
        connectionState: remotePeer.connectionState,
      }
    : {
        id: match.partner.user_id,
        name: match.partner.full_name,
        stream: null,
        videoEnabled: false,
        audioEnabled: false,
        isLocal: false,
        connectionState: "connecting",
        avatarColor: "#2e394d",
      };

  return (
    <div className="ls-meeting-shell">
      <header className="ls-meeting-topbar">
        <div>
          <span className="ls-eyebrow">1-on-1 conversation</span>
          <h1>Speaking with {match.partner.full_name}</h1>
        </div>

        <div className="ls-meeting-top-actions">
          <span className="ls-service-pill ls-inline-flex">
            <ClockIcon width={13} height={13} />
            <span>
              {formatTimer(elapsedSeconds)} / {match.duration_minutes}m
            </span>
          </span>
          <button
            type="button"
            className="ls-btn ls-btn-ghost ls-btn-xs"
            onClick={() => setConfirmBlock(true)}
          >
            Block partner
          </button>
        </div>
      </header>

      <div className="ls-topic-banner" aria-live="polite">
        <span className="ls-tag">{match.topic.category}</span>
        <strong>{match.topic.label}:</strong>
        <span>{match.topic.prompt}</span>
      </div>

      <VideoParticipantGrid participants={[localTile, remoteTile]} />

      <MeetingControls
        micEnabled={media.micEnabled && media.hasAudioTrack}
        cameraEnabled={media.cameraEnabled && media.hasVideoTrack}
        screenSharing={Boolean(media.screenStream)}
        supportsScreenShare={media.supportsScreenShare}
        participantCount={2}
        onToggleMic={() => void media.toggleMicrophone()}
        onToggleCamera={() => void media.toggleCamera()}
        onToggleScreenShare={() => void media.toggleScreenShare()}
        onLeave={() => void handleEnd()}
        isCreator
        onEndMeeting={() => void handleEnd()}
      />

      {confirmBlock ? (
        <div
          className="ls-modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmBlock(false);
          }}
        >
          <div className="ls-modal" role="dialog" aria-modal="true" aria-labelledby="block-title">
            <h2 id="block-title">Block {match.partner.full_name}?</h2>
            <p className="ls-muted-copy">
              This ends the conversation immediately and ensures you will not be
              matched with this user again.
            </p>
            <div className="ls-modal-foot">
              <button
                type="button"
                className="ls-btn ls-btn-ghost"
                onClick={() => setConfirmBlock(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ls-btn ls-btn-primary"
                onClick={() => void handleBlock()}
              >
                Block &amp; leave
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

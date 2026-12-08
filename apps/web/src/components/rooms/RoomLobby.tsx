"use client";

import { CameraPreview } from "@/components/solo/CameraPreview";
import type { RoomDetail } from "@/lib/api/rooms";
import type { MediaPermissionState } from "@/lib/hooks/useMediaPreview";
import { InviteFriends } from "./InviteFriends";

export function RoomLobby({
  room,
  userInitials,
  avatarColor,
  stream,
  permissionState,
  errorMessage,
  cameraEnabled,
  micEnabled,
  hasVideoTrack,
  hasAudioTrack,
  joining,
  onEnableMedia,
  onToggleCamera,
  onToggleMic,
  onJoinMeeting,
}: {
  room: RoomDetail;
  userInitials: string;
  avatarColor: string;
  stream: MediaStream | null;
  permissionState: MediaPermissionState;
  errorMessage: string | null;
  cameraEnabled: boolean;
  micEnabled: boolean;
  hasVideoTrack: boolean;
  hasAudioTrack: boolean;
  joining: boolean;
  onEnableMedia: () => void;
  onToggleCamera: () => void;
  onToggleMic: () => void;
  onJoinMeeting: () => void;
}) {
  return (
    <div className="ls-page">
      <header className="ls-page-head">
        <div>
          <p className="ls-eyebrow">Practice room lobby</p>
          <h1>{room.name}</h1>
          <p className="ls-page-sub">
            Hosted by <strong>{room.creator_name}</strong> ·{" "}
            {room.participants.length} / {room.max_participants} participants
          </p>
        </div>
      </header>

      <div className="ls-lobby-grid">
        <div className="ls-lobby-preview">
          <CameraPreview
            stream={stream}
            permissionState={permissionState}
            errorMessage={errorMessage}
            cameraEnabled={cameraEnabled}
            micEnabled={micEnabled}
            hasVideoTrack={hasVideoTrack}
            hasAudioTrack={hasAudioTrack}
            userInitials={userInitials}
            avatarColor={avatarColor}
            onEnableMedia={onEnableMedia}
          />

          <div className="ls-lobby-actions">
            <button
              type="button"
              className="ls-btn ls-btn-ghost ls-btn-sm"
              onClick={onToggleCamera}
            >
              {cameraEnabled ? "Turn camera off" : "Turn camera on"}
            </button>
            <button
              type="button"
              className="ls-btn ls-btn-ghost ls-btn-sm"
              onClick={onToggleMic}
            >
              {micEnabled ? "Mute mic" : "Unmute mic"}
            </button>
            <button
              type="button"
              className="ls-btn ls-btn-primary"
              disabled={joining}
              onClick={onJoinMeeting}
            >
              {joining ? "Joining meeting…" : "Join Meeting"}
            </button>
          </div>
        </div>

        <aside className="ls-lobby-side">
          <InviteFriends
            inviteToken={room.invite_token}
            participantCount={room.participants.length}
            maxParticipants={room.max_participants}
          />

          <div className="ls-control-card">
            <span className="ls-field-label">
              Participants ({room.participants.length} / {room.max_participants})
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
                      {p.role === "creator" ? "Host" : "Guest"} ·{" "}
                      {p.status === "in_meeting" ? "In meeting" : "In lobby"}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}

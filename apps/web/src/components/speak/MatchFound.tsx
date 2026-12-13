"use client";

import { ArrowRightIcon } from "@/components/icons/AppIcons";
import { CameraPreview } from "@/components/solo/CameraPreview";
import type { ActiveMatch } from "@/lib/api/matching";
import type { MediaPermissionState } from "@/lib/hooks/useMediaPreview";

export function MatchFound({
  match,
  userInitials,
  avatarColor,
  stream,
  permissionState,
  errorMessage,
  cameraEnabled,
  micEnabled,
  hasVideoTrack,
  hasAudioTrack,
  onEnableMedia,
  onEnterConversation,
  onEndMatch,
}: {
  match: ActiveMatch;
  userInitials: string;
  avatarColor: string;
  stream: MediaStream | null;
  permissionState: MediaPermissionState;
  errorMessage: string | null;
  cameraEnabled: boolean;
  micEnabled: boolean;
  hasVideoTrack: boolean;
  hasAudioTrack: boolean;
  onEnableMedia: () => void;
  onEnterConversation: () => void;
  onEndMatch: () => void;
}) {
  return (
    <section className="ls-match-found-grid" aria-live="polite">
      <div className="ls-panel">
        <p className="ls-eyebrow">Match found</p>
        <h2>
          Meet <span className="accent-word">{match.partner.full_name}.</span>
        </h2>
        <p className="ls-muted-copy">
          Proficiency: <strong>{match.partner.proficiency}</strong> · Planned length:{" "}
          <strong>{match.duration_minutes} minutes</strong>
        </p>

        <div className="ls-topic-banner">
          <span className="ls-tag">{match.topic.category}</span>
          <strong>{match.topic.label}:</strong>
          <span>{match.topic.prompt}</span>
        </div>

        <div className="ls-state-actions">
          <button
            type="button"
            className="ls-btn ls-btn-primary"
            onClick={onEnterConversation}
          >
            <span>Enter Conversation</span>
            <ArrowRightIcon width={16} height={16} />
          </button>
          <button type="button" className="ls-btn ls-btn-ghost" onClick={onEndMatch}>
            Cancel &amp; leave
          </button>
        </div>
      </div>

      <div>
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
      </div>
    </section>
  );
}

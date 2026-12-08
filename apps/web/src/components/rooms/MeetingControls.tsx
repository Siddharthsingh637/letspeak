"use client";

import { useState } from "react";
import {
  CheckIcon,
  CopyIcon,
  MicIcon,
  MicOffIcon,
  PhoneOffIcon,
  ScreenShareIcon,
  UsersIcon,
  VideoIcon,
  VideoOffIcon,
} from "@/components/icons/AppIcons";

export function MeetingControls({
  micEnabled,
  cameraEnabled,
  screenSharing,
  supportsScreenShare,
  participantCount,
  maxParticipants,
  inviteToken,
  isCreator,
  onToggleMic,
  onToggleCamera,
  onToggleScreenShare,
  onToggleParticipants,
  onLeave,
  onEndMeeting,
}: {
  micEnabled: boolean;
  cameraEnabled: boolean;
  screenSharing: boolean;
  supportsScreenShare: boolean;
  participantCount: number;
  maxParticipants?: number;
  inviteToken?: string;
  isCreator?: boolean;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onToggleScreenShare: () => void;
  onToggleParticipants?: () => void;
  onLeave: () => void;
  onEndMeeting?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);

  async function handleCopyInvite() {
    if (!inviteToken || typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/join/${inviteToken}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard permission errors.
    }
  }

  return (
    <>
      <div className="ls-meeting-bar" role="toolbar" aria-label="Meeting controls">
        <div className="ls-meeting-bar-group">
          <button
            type="button"
            className={`ls-ctrl-btn${!micEnabled ? " is-off" : ""}`}
            aria-pressed={micEnabled}
            onClick={onToggleMic}
          >
            {micEnabled ? <MicIcon width={18} height={18} /> : <MicOffIcon width={18} height={18} />}
            <span>{micEnabled ? "Mute" : "Unmute"}</span>
          </button>

          <button
            type="button"
            className={`ls-ctrl-btn${!cameraEnabled ? " is-off" : ""}`}
            aria-pressed={cameraEnabled}
            onClick={onToggleCamera}
          >
            {cameraEnabled ? <VideoIcon width={18} height={18} /> : <VideoOffIcon width={18} height={18} />}
            <span>{cameraEnabled ? "Stop cam" : "Start cam"}</span>
          </button>

          {supportsScreenShare ? (
            <button
              type="button"
              className={`ls-ctrl-btn${screenSharing ? " is-highlight" : ""}`}
              aria-pressed={screenSharing}
              onClick={onToggleScreenShare}
            >
              <ScreenShareIcon width={18} height={18} />
              <span>{screenSharing ? "Stop share" : "Share"}</span>
            </button>
          ) : null}
        </div>

        <div className="ls-meeting-bar-group">
          {onToggleParticipants ? (
            <button type="button" className="ls-ctrl-btn" onClick={onToggleParticipants}>
              <UsersIcon width={18} height={18} />
              <span>
                {maxParticipants ? `${participantCount}/${maxParticipants}` : participantCount}
              </span>
            </button>
          ) : null}

          {inviteToken ? (
            <button
              type="button"
              className="ls-ctrl-btn"
              onClick={() => void handleCopyInvite()}
            >
              {copied ? <CheckIcon width={18} height={18} /> : <CopyIcon width={18} height={18} />}
              <span>{copied ? "Copied" : "Copy invite"}</span>
            </button>
          ) : null}

          <button type="button" className="ls-ctrl-btn is-leave" onClick={onLeave}>
            <PhoneOffIcon width={18} height={18} />
            <span>Leave</span>
          </button>

          {isCreator && onEndMeeting ? (
            <button
              type="button"
              className="ls-btn ls-btn-danger ls-btn-sm"
              onClick={() => setConfirmEnd(true)}
            >
              End meeting
            </button>
          ) : null}
        </div>
      </div>

      {confirmEnd && onEndMeeting ? (
        <div
          className="ls-modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmEnd(false);
          }}
        >
          <div className="ls-modal" role="dialog" aria-modal="true" aria-labelledby="end-meeting-title">
            <h2 id="end-meeting-title">End meeting for everyone?</h2>
            <p className="ls-muted-copy">
              Ending the meeting closes this practice room for all participants. If
              you only want to step out while others keep speaking, choose Leave
              instead.
            </p>
            <div className="ls-modal-foot">
              <button
                type="button"
                className="ls-btn ls-btn-ghost"
                onClick={() => setConfirmEnd(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ls-btn ls-btn-primary"
                onClick={() => {
                  setConfirmEnd(false);
                  onEndMeeting();
                }}
              >
                End meeting for all
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

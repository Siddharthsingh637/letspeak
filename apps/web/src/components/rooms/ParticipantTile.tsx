"use client";

import { useEffect, useRef } from "react";
import { MicIcon, MicOffIcon } from "@/components/icons/AppIcons";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function ParticipantTile({
  name,
  stream,
  videoEnabled,
  audioEnabled,
  screenSharing = false,
  isLocal = false,
  isCreator = false,
  connectionState = "connected",
  avatarColor = "#e0231c",
}: {
  name: string;
  stream: MediaStream | null;
  videoEnabled: boolean;
  audioEnabled: boolean;
  screenSharing?: boolean;
  isLocal?: boolean;
  isCreator?: boolean;
  connectionState?: "connecting" | "connected" | "reconnecting";
  avatarColor?: string;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hasLiveVideoTrack = Boolean(
    stream && stream.getVideoTracks().some((t) => t.readyState === "live"),
  );
  const showVideo = Boolean(stream && (videoEnabled || screenSharing) && hasLiveVideoTrack);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (stream && (showVideo || !isLocal)) {
      el.srcObject = stream;
    } else {
      el.srcObject = null;
    }
  }, [stream, showVideo, isLocal]);

  return (
    <article className="ls-video-tile" aria-label={`${name} video tile`}>
      {showVideo ? (
        <video
          ref={videoRef}
          className={`ls-tile-video${isLocal && !screenSharing ? " is-mirrored" : ""}`}
          autoPlay
          playsInline
          muted={isLocal}
        />
      ) : (
        <>
          {/* Keep audio playback active for remote audio-only peers */}
          {!isLocal && stream ? (
            <video
              ref={videoRef}
              className="ls-sr-only"
              autoPlay
              playsInline
              muted={false}
            />
          ) : null}
          <div className="ls-tile-avatar-wrap">
            <span
              className="ls-avatar ls-avatar-lg"
              style={{ backgroundColor: avatarColor }}
              aria-hidden="true"
            >
              {getInitials(name)}
            </span>
          </div>
        </>
      )}

      <div className="ls-tile-overlay">
        <div className="ls-tile-name">
          <span>
            {name}
            {isLocal ? " (You)" : ""}
          </span>
          {isCreator ? <span className="ls-host-tag">Host</span> : null}
          {screenSharing ? <span className="ls-host-tag">Screen</span> : null}
        </div>

        <div className="ls-tile-status">
          {!isLocal && connectionState !== "connected" ? (
            <span className="ls-conn-pill">
              {connectionState === "reconnecting" ? "Reconnecting…" : "Connecting…"}
            </span>
          ) : null}
          <span
            className={`ls-mic-badge${audioEnabled ? " is-on" : " is-muted"}`}
            title={audioEnabled ? "Microphone on" : "Microphone muted"}
          >
            {audioEnabled ? <MicIcon width={13} height={13} /> : <MicOffIcon width={13} height={13} />}
          </span>
        </div>
      </div>
    </article>
  );
}

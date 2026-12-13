"use client";

import { useEffect, useRef } from "react";
import {
  MicIcon,
  MicOffIcon,
  VideoIcon,
  VideoOffIcon,
} from "@/components/icons/AppIcons";
import type { MediaPermissionState } from "@/lib/hooks/useMediaPreview";

export function CameraPreview({
  stream,
  permissionState,
  errorMessage,
  cameraEnabled,
  micEnabled,
  hasVideoTrack,
  hasAudioTrack,
  userInitials,
  avatarColor,
  onEnableMedia,
}: {
  stream: MediaStream | null;
  permissionState: MediaPermissionState;
  errorMessage: string | null;
  cameraEnabled: boolean;
  micEnabled: boolean;
  hasVideoTrack: boolean;
  hasAudioTrack: boolean;
  userInitials: string;
  avatarColor: string;
  onEnableMedia: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (stream && cameraEnabled && hasVideoTrack) {
      video.srcObject = stream;
    } else {
      video.srcObject = null;
    }
  }, [stream, cameraEnabled, hasVideoTrack]);

  const showingLiveVideo = Boolean(stream && cameraEnabled && hasVideoTrack);

  return (
    <div className="ls-studio-stage">
      <div className="ls-studio-video-frame">
        {showingLiveVideo ? (
          <video
            ref={videoRef}
            className="ls-studio-video is-mirrored"
            autoPlay
            playsInline
            muted
          />
        ) : (
          <div className="ls-studio-placeholder">
            <span
              className="ls-avatar ls-avatar-lg"
              style={{ backgroundColor: avatarColor }}
              aria-hidden="true"
            >
              {userInitials}
            </span>

            {permissionState === "idle" ? (
              <>
                <h3>Your camera is off</h3>
                <p>
                  Enable your camera and microphone when you are ready to practice.
                  Preview stays private on your device.
                </p>
                <button
                  type="button"
                  className="ls-btn ls-btn-primary"
                  onClick={onEnableMedia}
                >
                  <VideoIcon width={16} height={16} />
                  <span>Enable Camera &amp; Microphone</span>
                </button>
              </>
            ) : permissionState === "requesting" ? (
              <>
                <h3>Waiting for browser permission…</h3>
                <p>Allow camera and microphone access in your browser prompt.</p>
              </>
            ) : permissionState === "ready" ? (
              <>
                <h3>Camera paused</h3>
                <p>
                  {hasVideoTrack
                    ? "Your camera is turned off. Toggle camera on anytime."
                    : "Audio-only mode — no video device detected."}
                </p>
              </>
            ) : (
              <>
                <h3>Camera or mic unavailable</h3>
                <p>{errorMessage}</p>
                <button
                  type="button"
                  className="ls-btn ls-btn-ghost"
                  onClick={onEnableMedia}
                >
                  Try again
                </button>
              </>
            )}
          </div>
        )}

        {permissionState === "ready" ? (
          <div className="ls-studio-badges">
            <span className={`ls-media-pill${cameraEnabled && hasVideoTrack ? " is-on" : ""}`}>
              {cameraEnabled && hasVideoTrack ? (
                <VideoIcon width={13} height={13} />
              ) : (
                <VideoOffIcon width={13} height={13} />
              )}
              <span>{cameraEnabled && hasVideoTrack ? "Camera on" : "Camera off"}</span>
            </span>
            <span className={`ls-media-pill${micEnabled && hasAudioTrack ? " is-on" : ""}`}>
              {micEnabled && hasAudioTrack ? (
                <MicIcon width={13} height={13} />
              ) : (
                <MicOffIcon width={13} height={13} />
              )}
              <span>{micEnabled && hasAudioTrack ? "Mic active" : "Mic muted"}</span>
            </span>
          </div>
        ) : null}
      </div>

      {errorMessage && permissionState === "ready" ? (
        <p className="ls-inline-note" role="status">
          {errorMessage}
        </p>
      ) : (
        <p className="ls-inline-note">
          Private live preview only — letspeak does not record or upload video here.
        </p>
      )}
    </div>
  );
}

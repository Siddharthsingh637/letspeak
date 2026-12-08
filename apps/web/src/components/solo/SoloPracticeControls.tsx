"use client";

import {
  ClockIcon,
  MicIcon,
  MicOffIcon,
  PauseIcon,
  PlayIcon,
  VideoIcon,
  VideoOffIcon,
} from "@/components/icons/AppIcons";

export type SoloSessionPhase = "ready" | "active" | "paused";

export function formatTimer(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function SoloPracticeControls({
  phase,
  elapsedSeconds,
  cameraEnabled,
  micEnabled,
  hasTopic,
  saving,
  onToggleCamera,
  onToggleMic,
  onStart,
  onPause,
  onResume,
  onEnd,
}: {
  phase: SoloSessionPhase;
  elapsedSeconds: number;
  cameraEnabled: boolean;
  micEnabled: boolean;
  hasTopic: boolean;
  saving: boolean;
  onToggleCamera: () => void;
  onToggleMic: () => void;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onEnd: () => void;
}) {
  return (
    <div className="ls-solo-controls-bar">
      <div className="ls-solo-timer-group">
        <span className={`ls-session-dot is-${phase}`} aria-hidden="true" />
        <span className="ls-inline-flex ls-timer-readout">
          <ClockIcon width={16} height={16} />
          <strong>{formatTimer(elapsedSeconds)}</strong>
        </span>
        <span className="ls-meta-sub">
          {phase === "ready"
            ? "Ready"
            : phase === "active"
              ? "Speaking in progress"
              : "Paused"}
        </span>
      </div>

      <div className="ls-solo-btn-row">
        <button
          type="button"
          className={`ls-btn ${cameraEnabled ? "ls-btn-ghost" : "ls-btn-muted"} ls-btn-sm`}
          aria-pressed={cameraEnabled}
          onClick={onToggleCamera}
        >
          {cameraEnabled ? <VideoIcon width={15} height={15} /> : <VideoOffIcon width={15} height={15} />}
          <span>{cameraEnabled ? "Cam on" : "Cam off"}</span>
        </button>

        <button
          type="button"
          className={`ls-btn ${micEnabled ? "ls-btn-ghost" : "ls-btn-muted"} ls-btn-sm`}
          aria-pressed={micEnabled}
          onClick={onToggleMic}
        >
          {micEnabled ? <MicIcon width={15} height={15} /> : <MicOffIcon width={15} height={15} />}
          <span>{micEnabled ? "Mic on" : "Muted"}</span>
        </button>

        {phase === "ready" ? (
          <button
            type="button"
            className="ls-btn ls-btn-primary"
            disabled={!hasTopic}
            onClick={onStart}
          >
            <PlayIcon width={15} height={15} />
            <span>Start Practice</span>
          </button>
        ) : (
          <>
            {phase === "active" ? (
              <button type="button" className="ls-btn ls-btn-ghost" onClick={onPause}>
                <PauseIcon width={15} height={15} />
                <span>Pause</span>
              </button>
            ) : (
              <button type="button" className="ls-btn ls-btn-primary" onClick={onResume}>
                <PlayIcon width={15} height={15} />
                <span>Resume</span>
              </button>
            )}

            <button
              type="button"
              className="ls-btn ls-btn-danger"
              disabled={saving}
              onClick={onEnd}
            >
              {saving ? "Finishing…" : "End Session"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

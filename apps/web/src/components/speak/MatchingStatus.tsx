"use client";

import { ClockIcon } from "@/components/icons/AppIcons";
import type { ConversationDuration } from "@/lib/api/matching";
import type { TopicItem } from "@/lib/api/topics";

export type MatchingPhase = "searching" | "unavailable";

export function MatchingStatus({
  phase,
  topic,
  proficiency,
  durationMinutes,
  statusMessage,
  onCancel,
  onRetry,
}: {
  phase: MatchingPhase;
  topic: TopicItem;
  proficiency: string;
  durationMinutes: ConversationDuration;
  statusMessage: string;
  onCancel: () => void;
  onRetry: () => void;
}) {
  return (
    <section className="ls-matching-panel" aria-live="polite">
      <div className="ls-matching-visual">
        <div
          className={`ls-pulse-ring${phase === "searching" ? " is-animating" : ""}`}
          aria-hidden="true"
        >
          <span className="ls-pulse-core" />
        </div>
      </div>

      <p className="ls-eyebrow">
        {phase === "searching" ? "Finding a partner" : "Matching service status"}
      </p>

      <h2>
        {phase === "searching"
          ? "Looking for a compatible speaker…"
          : "Live matching isn\u2019t connected yet"}
      </h2>

      <p className="ls-matching-copy">{statusMessage}</p>

      <div className="ls-matching-summary">
        <div>
          <span className="ls-meta-label">Topic</span>
          <strong>{topic.label}</strong>
          <span className="ls-meta-sub">{topic.category}</span>
        </div>
        <div>
          <span className="ls-meta-label">Proficiency</span>
          <strong>{proficiency || "Any level"}</strong>
        </div>
        <div>
          <span className="ls-meta-label">Duration</span>
          <strong className="ls-inline-flex">
            <ClockIcon width={15} height={15} />
            <span>{durationMinutes} minutes</span>
          </strong>
        </div>
      </div>

      <div className="ls-matching-actions">
        {phase === "unavailable" ? (
          <button type="button" className="ls-btn ls-btn-primary" onClick={onRetry}>
            Check availability again
          </button>
        ) : null}
        <button type="button" className="ls-btn ls-btn-ghost" onClick={onCancel}>
          Cancel matching
        </button>
      </div>
    </section>
  );
}

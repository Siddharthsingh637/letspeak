"use client";

import { ArrowRightIcon } from "@/components/icons/AppIcons";
import type { TopicItem } from "@/lib/api/topics";

export function SelectedTopic({
  topic,
  spinning,
  primaryActionLabel,
  onPrimaryAction,
  primaryDisabled = false,
  secondaryNote,
}: {
  topic: TopicItem | null;
  spinning: boolean;
  primaryActionLabel: string;
  onPrimaryAction: () => void;
  primaryDisabled?: boolean;
  secondaryNote?: string;
}) {
  return (
    <div className="ls-selected-topic" aria-live="polite">
      {topic ? (
        <>
          <div className="ls-selected-meta">
            <span className="ls-tag">{topic.category}</span>
            <span className="ls-selected-caption">Selected topic</span>
          </div>
          <h3 className="ls-selected-title">{topic.label}</h3>
          <p className="ls-selected-prompt">{topic.prompt}</p>
          <p className="ls-selected-tip">
            <strong>Warm-up tip:</strong> {topic.starterTip}
          </p>
          <div className="ls-selected-actions">
            <button
              type="button"
              className="ls-btn ls-btn-primary"
              disabled={primaryDisabled || spinning}
              onClick={onPrimaryAction}
            >
              <span>{primaryActionLabel}</span>
              <ArrowRightIcon width={16} height={16} />
            </button>
          </div>
          {secondaryNote ? <p className="ls-inline-note">{secondaryNote}</p> : null}
        </>
      ) : (
        <div className="ls-selected-empty">
          <span className="ls-selected-caption">
            {spinning ? "Selecting a topic…" : "Ready to spin"}
          </span>
          <p>
            {spinning
              ? "Drawing one conversation starter from your selected interest categories."
              : "Spin the selector to pick a topic exclusively from your active interests."}
          </p>
        </div>
      )}
    </div>
  );
}

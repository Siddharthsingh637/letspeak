"use client";

import { TOPIC_CATEGORIES, type TopicCategory, type TopicItem } from "@/lib/api/topics";

export function SoloTopicSelector({
  selectedCategories,
  onToggleCategory,
  topic,
  generating,
  onGenerateTopic,
  disabled = false,
  notice,
}: {
  selectedCategories: TopicCategory[];
  onToggleCategory: (category: TopicCategory) => void;
  topic: TopicItem | null;
  generating: boolean;
  onGenerateTopic: () => void;
  disabled?: boolean;
  notice?: string | null;
}) {
  return (
    <section className="ls-control-card" aria-label="Solo practice topic">
      <div className="ls-interest-head">
        <span className="ls-field-label">Topic categories</span>
        <span className="ls-interest-count">{selectedCategories.length} active</span>
      </div>

      <div className="ls-chip-group" role="group" aria-label="Select topic categories">
        {TOPIC_CATEGORIES.map((category) => {
          const active = selectedCategories.includes(category);
          return (
            <button
              key={category}
              type="button"
              className={`ls-chip ls-chip-dark${active ? " is-active" : ""}`}
              aria-pressed={active}
              disabled={disabled}
              onClick={() => onToggleCategory(category)}
            >
              {category}
            </button>
          );
        })}
      </div>

      {notice ? (
        <p className="ls-inline-note" role="status">
          {notice}
        </p>
      ) : null}

      <div className="ls-solo-topic-box" aria-live="polite">
        <div className="ls-solo-topic-head">
          <span className="ls-field-label">Speaking prompt</span>
          <button
            type="button"
            className="ls-btn ls-btn-ghost ls-btn-xs"
            disabled={generating || disabled}
            onClick={onGenerateTopic}
          >
            {generating ? "Picking…" : topic ? "New topic" : "Generate Topic"}
          </button>
        </div>

        {topic ? (
          <>
            <span className="ls-tag">{topic.category}</span>
            <h3>{topic.label}</h3>
            <p className="ls-solo-prompt-copy">{topic.prompt}</p>
            {topic.starterTip ? (
              <p className="ls-muted-note">
                <strong>Tip:</strong> {topic.starterTip}
              </p>
            ) : null}
          </>
        ) : (
          <p className="ls-muted-note">
            Generate a random topic from your selected interests before starting your
            speaking session.
          </p>
        )}
      </div>
    </section>
  );
}

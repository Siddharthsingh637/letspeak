"use client";

import { TOPIC_CATEGORIES, type TopicCategory } from "@/lib/api/topics";

export function InterestSelector({
  selected,
  onToggle,
  disabled = false,
  notice,
}: {
  selected: TopicCategory[];
  onToggle: (category: TopicCategory) => void;
  disabled?: boolean;
  notice?: string | null;
}) {
  return (
    <div className="ls-interest-block">
      <div className="ls-interest-head">
        <span className="ls-field-label">Your interest categories</span>
        <span className="ls-interest-count">{selected.length} selected</span>
      </div>

      <div className="ls-chip-group" role="group" aria-label="Select interest categories">
        {TOPIC_CATEGORIES.map((category) => {
          const isSelected = selected.includes(category);
          return (
            <button
              key={category}
              type="button"
              className={`ls-chip${isSelected ? " is-active" : ""}`}
              aria-pressed={isSelected}
              disabled={disabled}
              onClick={() => onToggle(category)}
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
    </div>
  );
}

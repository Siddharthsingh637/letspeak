import { SUGGESTED_PROMPTS } from "@/lib/api/assistant";

export function SuggestedPrompts({
  onSelect,
  disabled = false,
}: {
  onSelect: (prompt: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="ls-prompt-suggestions">
      <span className="ls-field-label">Suggested prompts</span>
      <div className="ls-prompt-grid">
        {SUGGESTED_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            className="ls-prompt-btn"
            disabled={disabled}
            onClick={() => onSelect(prompt)}
          >
            {prompt}
          </button>
        ))}
      </div>
    </div>
  );
}

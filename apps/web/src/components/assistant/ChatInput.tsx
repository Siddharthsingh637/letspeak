"use client";

import { SendIcon } from "@/components/icons/AppIcons";

export function ChatInput({
  value,
  onChange,
  onSubmit,
  sending,
}: {
  value: string;
  onChange: (next: string) => void;
  onSubmit: () => void;
  sending: boolean;
}) {
  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (value.trim() && !sending) {
        onSubmit();
      }
    }
  }

  return (
    <form
      className="ls-chat-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim() && !sending) onSubmit();
      }}
    >
      <label htmlFor="assistant-input" className="ls-sr-only">
        Ask your English companion
      </label>
      <textarea
        id="assistant-input"
        className="ls-chat-textarea"
        rows={2}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Ask about a word, test a sentence, or prepare for your next topic…"
        disabled={sending}
      />
      <button
        type="submit"
        className="ls-btn ls-btn-primary ls-chat-send"
        disabled={sending || !value.trim()}
        aria-label="Send message"
      >
        {sending ? (
          <span className="spinner" aria-hidden="true" />
        ) : (
          <SendIcon width={16} height={16} />
        )}
        <span>{sending ? "Sending…" : "Send"}</span>
      </button>
    </form>
  );
}

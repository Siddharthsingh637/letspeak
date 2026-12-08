import { MessagesIcon, SendIcon } from "@/components/icons/AppIcons";
import type { ConversationThread } from "@/lib/api/messages";

export function ConversationPanel({
  thread,
  available,
  notice,
  draft,
  onDraftChange,
  onSend,
  sending,
  sendError,
  onBack,
}: {
  thread: ConversationThread | null;
  available: boolean;
  notice: string;
  draft: string;
  onDraftChange: (val: string) => void;
  onSend: () => void;
  sending: boolean;
  sendError: string | null;
  onBack?: () => void;
}) {
  return (
    <section className="ls-messages-thread-pane" aria-label="Conversation detail">
      {thread ? (
        <>
          <header className="ls-thread-header">
            {onBack ? (
              <button type="button" className="ls-btn ls-btn-ghost ls-btn-xs" onClick={onBack}>
                Back
              </button>
            ) : null}
            <div>
              <h2>{thread.partnerName}</h2>
              <p>
                {thread.partnerLevel} · Topic: {thread.lastTopic}
              </p>
            </div>
          </header>

          <div className="ls-thread-messages">
            {thread.messages.map((msg) => (
              <div key={msg.id} className="ls-chat-msg is-assistant">
                <p className="ls-chat-msg-body">{msg.text}</p>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="ls-thread-placeholder">
          <div className="ls-placeholder-icon" aria-hidden="true">
            <MessagesIcon width={24} height={24} />
          </div>
          <h2>Partner messaging</h2>
          <p>{notice}</p>
          <span className="ls-service-pill">
            {available ? "Select a thread" : "Real-time messaging offline"}
          </span>
        </div>
      )}

      {sendError ? (
        <p className="ls-inline-alert" role="alert">
          {sendError}
        </p>
      ) : null}

      <form
        className="ls-thread-composer"
        onSubmit={(e) => {
          e.preventDefault();
          if (available && thread && draft.trim() && !sending) onSend();
        }}
      >
        <label htmlFor="dm-input" className="ls-sr-only">
          Message input
        </label>
        <input
          id="dm-input"
          type="text"
          className="ls-text-input"
          value={draft}
          onChange={(e) => onDraftChange(e.target.value)}
          placeholder={
            available && thread
              ? `Message ${thread.partnerName}…`
              : "Messaging activates once a partner conversation exists"
          }
          disabled={!available || !thread || sending}
        />
        <button
          type="submit"
          className="ls-btn ls-btn-primary"
          disabled={!available || !thread || !draft.trim() || sending}
        >
          <SendIcon width={15} height={15} />
          <span>Send</span>
        </button>
      </form>
    </section>
  );
}

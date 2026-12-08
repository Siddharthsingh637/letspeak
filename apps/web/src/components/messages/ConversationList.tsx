import Link from "next/link";
import { CloseIcon, SearchIcon } from "@/components/icons/AppIcons";
import type { ConversationThread } from "@/lib/api/messages";

export function ConversationList({
  threads,
  selectedId,
  onSelect,
  searchQuery,
  onSearchChange,
  loading,
}: {
  threads: ConversationThread[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  loading: boolean;
}) {
  const normalized = searchQuery.trim().toLowerCase();
  const filtered = normalized
    ? threads.filter(
        (t) =>
          t.partnerName.toLowerCase().includes(normalized) ||
          t.lastTopic.toLowerCase().includes(normalized) ||
          t.lastMessagePreview.toLowerCase().includes(normalized),
      )
    : threads;

  return (
    <section className="ls-messages-list-pane" aria-label="Conversations">
      <div className="ls-search-box">
        <SearchIcon className="ls-search-icon" width={16} height={16} />
        <label htmlFor="messages-search" className="ls-sr-only">
          Search conversations
        </label>
        <input
          id="messages-search"
          type="search"
          className="ls-search-input"
          placeholder="Search conversations"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
        />
        {searchQuery ? (
          <button
            type="button"
            className="ls-icon-btn ls-search-clear"
            aria-label="Clear search"
            onClick={() => onSearchChange("")}
          >
            <CloseIcon width={14} height={14} />
          </button>
        ) : null}
      </div>

      <div className="ls-threads-scroll">
        {loading ? (
          <div className="ls-threads-empty">
            <div className="ls-skeleton" style={{ width: "75%" }} />
            <div className="ls-skeleton" style={{ width: "55%" }} />
          </div>
        ) : filtered.length === 0 ? (
          <div className="ls-threads-empty">
            <h3>{normalized ? "No matching conversations" : "No partner messages yet"}</h3>
            <p>
              {normalized
                ? `No conversations matched “${searchQuery.trim()}”.`
                : "After you talk with a speaking partner, your conversation thread will appear here so you can stay in touch."}
            </p>
            {!normalized ? (
              <Link href="/dashboard/speak" className="ls-btn ls-btn-ghost ls-btn-sm">
                Go to Speak &amp; Match
              </Link>
            ) : null}
          </div>
        ) : (
          <ul className="ls-thread-list">
            {filtered.map((thread) => {
              const active = thread.id === selectedId;
              return (
                <li key={thread.id}>
                  <button
                    type="button"
                    className={`ls-thread-item${active ? " is-active" : ""}`}
                    onClick={() => onSelect(thread.id)}
                  >
                    <span className="ls-thread-avatar" aria-hidden="true">
                      {thread.partnerName.slice(0, 2).toUpperCase()}
                    </span>
                    <span className="ls-thread-meta">
                      <span className="ls-thread-top">
                        <strong>{thread.partnerName}</strong>
                        <time>{thread.lastActivityAt}</time>
                      </span>
                      <span className="ls-thread-preview">{thread.lastMessagePreview}</span>
                    </span>
                    {thread.unreadCount > 0 ? (
                      <span className="ls-unread-badge">{thread.unreadCount}</span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

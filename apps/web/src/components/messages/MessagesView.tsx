"use client";

import { useEffect, useState } from "react";
import { ConversationList } from "@/components/messages/ConversationList";
import { ConversationPanel } from "@/components/messages/ConversationPanel";
import {
  fetchConversations,
  sendDirectMessage,
  type ConversationThread,
} from "@/lib/api/messages";

export function MessagesView() {
  const [threads, setThreads] = useState<ConversationThread[]>([]);
  const [available, setAvailable] = useState(false);
  const [notice, setNotice] = useState(
    "Partner messaging is not connected yet. After your first live speaking session, past partners will appear here.",
  );
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchConversations()
      .then((res) => {
        if (cancelled) return;
        setThreads(res.threads);
        setAvailable(res.available);
        setNotice(res.notice);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedThread = threads.find((t) => t.id === selectedId) ?? null;

  async function handleSend() {
    if (!selectedThread || !draft.trim() || sending) return;
    setSending(true);
    setSendError(null);
    try {
      await sendDirectMessage(selectedThread.id, draft.trim());
      setDraft("");
    } catch (err) {
      setSendError(
        err instanceof Error ? err.message : "Could not deliver message right now.",
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="ls-page">
      <header className="ls-page-head">
        <div>
          <p className="ls-eyebrow">Messages</p>
          <h1>
            Stay in <span className="accent-word">conversation.</span>
          </h1>
          <p className="ls-page-sub">
            Follow up with partners you have spoken with and share new topics to
            discuss next time.
          </p>
        </div>
      </header>

      <div className={`ls-messages-shell${selectedThread ? " has-selection" : ""}`}>
        <ConversationList
          threads={threads}
          selectedId={selectedId}
          onSelect={(id) => {
            setSelectedId(id);
            setSendError(null);
          }}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          loading={loading}
        />

        <ConversationPanel
          thread={selectedThread}
          available={available}
          notice={notice}
          draft={draft}
          onDraftChange={setDraft}
          onSend={() => void handleSend()}
          sending={sending}
          sendError={sendError}
          onBack={selectedThread ? () => setSelectedId(null) : undefined}
        />
      </div>
    </div>
  );
}

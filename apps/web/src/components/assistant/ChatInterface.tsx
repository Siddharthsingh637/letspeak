"use client";

import { useEffect, useRef, useState } from "react";
import { AssistantIcon } from "@/components/icons/AppIcons";
import { sendAssistantPrompt, type AssistantMessage } from "@/lib/api/assistant";
import { ApiError } from "@/lib/api/client";
import { fetchAssistantStatus } from "@/lib/api/health";
import { ChatInput } from "./ChatInput";
import { ChatMessage } from "./ChatMessage";
import { SuggestedPrompts } from "./SuggestedPrompts";

const CAPABILITIES = [
  "Understand unfamiliar words in context",
  "Improve sentence construction and tone",
  "Practice grammar without textbook drills",
  "Discover and rehearse conversation topics",
  "Learn natural everyday expressions",
] as const;

export function ChatInterface() {
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [lastPrompt, setLastPrompt] = useState<string | null>(null);
  const [assistantConfigured, setAssistantConfigured] = useState<boolean | null>(null);
  const [apiUnavailable, setApiUnavailable] = useState(false);
  const conversationId = useRef<string | undefined>(undefined);
  const sendingRef = useRef(false);

  useEffect(() => {
    let active = true;
    fetchAssistantStatus()
      .then((status) => {
        if (active) {
          setAssistantConfigured(status.configured);
          setApiUnavailable(false);
        }
      })
      .catch(() => {
        if (active) setApiUnavailable(true);
      });
    return () => {
      active = false;
    };
  }, []);

  async function submitPrompt(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || sendingRef.current) return;

    const userMsg: AssistantMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: trimmed,
      createdAt: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setDraft("");
    setErrorBanner(null);
    setLastPrompt(trimmed);
    setSending(true);
    sendingRef.current = true;

    try {
      const reply = await sendAssistantPrompt(messages, trimmed, conversationId.current);
      conversationId.current = reply.conversationId;
      setMessages((prev) => [...prev, reply]);
      setLastPrompt(null);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorBanner(err.message);
      } else {
        setErrorBanner("Could not reach the AI assistant right now. Please try again.");
      }
    } finally {
      setSending(false);
      sendingRef.current = false;
    }
  }

  async function handleRetry() {
    if (!lastPrompt || sendingRef.current) return;
    setErrorBanner(null);
    setSending(true);
    sendingRef.current = true;
    try {
      const reply = await sendAssistantPrompt(
        messages.slice(0, -1),
        lastPrompt,
        conversationId.current,
      );
      conversationId.current = reply.conversationId;
      setMessages((prev) => [...prev, reply]);
      setLastPrompt(null);
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : "Could not reach the AI assistant right now.",
      );
    } finally {
      setSending(false);
      sendingRef.current = false;
    }
  }

  return (
    <div className="ls-assistant-layout">
      <section className="ls-assistant-thread-card" aria-label="AI conversation">
        <div className="ls-assistant-topbar">
          <div className="ls-inline-flex">
            <AssistantIcon width={16} height={16} />
            <span>letspeak AI companion</span>
          </div>
          <div className="ls-inline-flex">
            <span className="ls-service-pill" role="status">
              {apiUnavailable
                ? "API unavailable"
                : assistantConfigured === null
                  ? "Checking assistant"
                  : assistantConfigured
                    ? "Assistant configured"
                    : "Assistant setup needed"}
            </span>
            {messages.length > 0 ? (
              <button
                type="button"
                className="ls-text-btn"
                onClick={() => {
                  setMessages([]);
                  setErrorBanner(null);
                  setLastPrompt(null);
                  conversationId.current = undefined;
                }}
              >
                Clear
              </button>
            ) : null}
          </div>
        </div>

        <div className="ls-chat-scroll">
          {messages.length === 0 ? (
            <div className="ls-chat-welcome">
              <p className="ls-eyebrow">Practice space</p>
              <h2>Ask anything before or after you speak.</h2>
              <p>
                Use this space to test phrasing, explore vocabulary, or warm up for
                your next partner session. Choose a prompt below or write your own
                message.
              </p>
              <SuggestedPrompts
                disabled={sending}
                onSelect={(prompt) => void submitPrompt(prompt)}
              />
            </div>
          ) : (
            <div className="ls-chat-list">
              {messages.map((msg) => (
                <ChatMessage key={msg.id} message={msg} />
              ))}

              {sending ? (
                <div className="ls-chat-loading" role="status" aria-live="polite">
                  <span className="spinner" aria-hidden="true" />
                  <span>Thinking…</span>
                </div>
              ) : null}

              {errorBanner ? (
                <div className="ls-inline-alert" role="alert">
                  <p>{errorBanner}</p>
                  <div className="ls-inline-alert-actions">
                    {lastPrompt ? (
                      <button
                        type="button"
                        className="ls-btn ls-btn-ghost ls-btn-xs"
                        onClick={() => void handleRetry()}
                      >
                        Retry
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="ls-text-btn"
                      onClick={() => setErrorBanner(null)}
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>

        <div className="ls-chat-composer-wrap">
          {messages.length > 0 ? (
            <div className="ls-compact-prompts">
              <SuggestedPrompts
                disabled={sending}
                onSelect={(prompt) => void submitPrompt(prompt)}
              />
            </div>
          ) : null}

          <ChatInput
            value={draft}
            onChange={setDraft}
            onSubmit={() => void submitPrompt(draft)}
            sending={sending}
          />
        </div>
      </section>

      <aside className="ls-assistant-guide" aria-label="What your companion helps with">
        <span className="ls-eyebrow">How to use it</span>
        <h3>Built for spoken fluency</h3>
        <ul className="ls-guide-list">
          {CAPABILITIES.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p className="ls-muted-note">
          {assistantConfigured === false
            ? "Live responses require an AI provider configured in FastAPI. "
            : "Responses are sent securely through the FastAPI service. "}
          Text chat does not evaluate pronunciation, accent, or spoken fluency.
        </p>
      </aside>
    </div>
  );
}

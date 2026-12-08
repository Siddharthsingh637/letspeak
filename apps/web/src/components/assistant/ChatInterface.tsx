"use client";

import { useState } from "react";
import { AssistantIcon } from "@/components/icons/AppIcons";
import { sendAssistantPrompt, type AssistantMessage } from "@/lib/api/assistant";
import { ServiceUnavailableError } from "@/lib/api/capabilities";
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

  async function submitPrompt(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || sending) return;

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

    try {
      const reply = await sendAssistantPrompt(nextHistory, trimmed);
      setMessages((prev) => [...prev, reply]);
      setLastPrompt(null);
    } catch (err) {
      if (err instanceof ServiceUnavailableError) {
        setErrorBanner(err.message);
      } else {
        setErrorBanner("Could not reach the AI assistant right now. Please try again.");
      }
    } finally {
      setSending(false);
    }
  }

  async function handleRetry() {
    if (!lastPrompt || sending) return;
    setErrorBanner(null);
    setSending(true);
    try {
      const reply = await sendAssistantPrompt(messages, lastPrompt);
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
            <span className="ls-service-pill">Backend pending</span>
            {messages.length > 0 ? (
              <button
                type="button"
                className="ls-text-btn"
                onClick={() => {
                  setMessages([]);
                  setErrorBanner(null);
                  setLastPrompt(null);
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
          Responses require a live FastAPI AI integration. Until connected, prompts
          show a clear service notice instead of simulated replies.
        </p>
      </aside>
    </div>
  );
}

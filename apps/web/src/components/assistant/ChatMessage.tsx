import type { AssistantMessage } from "@/lib/api/assistant";

export function ChatMessage({ message }: { message: AssistantMessage }) {
  const isUser = message.role === "user";
  return (
    <article className={`ls-chat-msg${isUser ? " is-user" : " is-assistant"}`}>
      <header className="ls-chat-msg-meta">
        <span>{isUser ? "You" : "letspeak companion"}</span>
        <time dateTime={message.createdAt}>
          {new Date(message.createdAt).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </time>
      </header>
      <p className="ls-chat-msg-body">{message.content}</p>
    </article>
  );
}

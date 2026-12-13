import type { Metadata } from "next";
import { ChatInterface } from "@/components/assistant/ChatInterface";

export const metadata: Metadata = {
  title: "AI Assistant",
};

export default function AssistantPage() {
  return (
    <div className="ls-page">
      <header className="ls-page-head">
        <div>
          <p className="ls-eyebrow">AI companion</p>
          <h1>
            Your English <span className="accent-word">companion.</span>
          </h1>
          <p className="ls-page-sub">
            Prepare for live speaking sessions, check natural phrasing, and build
            vocabulary at your own pace.
          </p>
        </div>
      </header>

      <ChatInterface />
    </div>
  );
}

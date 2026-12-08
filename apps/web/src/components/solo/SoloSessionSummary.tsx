import Link from "next/link";
import { ArrowRightIcon, CheckIcon } from "@/components/icons/AppIcons";
import { BACKEND_CAPABILITIES } from "@/lib/api/capabilities";
import type { TopicItem } from "@/lib/api/topics";
import { formatTimer } from "./SoloPracticeControls";

export function SoloSessionSummary({
  topic,
  durationSeconds,
  usedCamera,
  usedMic,
  savedOk,
  saveError,
  onPracticeAgain,
}: {
  topic: TopicItem;
  durationSeconds: number;
  usedCamera: boolean;
  usedMic: boolean;
  savedOk: boolean;
  saveError: string | null;
  onPracticeAgain: () => void;
}) {
  return (
    <section className="ls-panel ls-solo-summary" aria-label="Session summary">
      <div className="ls-panel-head">
        <div>
          <p className="ls-eyebrow">Session complete</p>
          <h2>Nice work speaking through your topic.</h2>
        </div>
        {savedOk ? (
          <span className="ls-inline-flex ls-saved-pill">
            <CheckIcon width={14} height={14} />
            <span>Saved to your progress</span>
          </span>
        ) : null}
      </div>

      {saveError ? (
        <p className="ls-inline-alert" role="alert">
          {saveError}
        </p>
      ) : null}

      <div className="ls-matching-summary">
        <div>
          <span className="ls-meta-label">Topic discussed</span>
          <strong>{topic.label}</strong>
          <span className="ls-meta-sub">{topic.category}</span>
        </div>
        <div>
          <span className="ls-meta-label">Speaking duration</span>
          <strong>{formatTimer(durationSeconds)}</strong>
          <span className="ls-meta-sub">Measured session time</span>
        </div>
        <div>
          <span className="ls-meta-label">Devices used</span>
          <strong>
            {usedCamera ? "Camera" : "No video"} · {usedMic ? "Mic active" : "Mic muted"}
          </strong>
          <span className="ls-meta-sub">Media tracks stopped</span>
        </div>
      </div>

      <div className="ls-empty-box">
        <h3>AI speaking feedback</h3>
        <p>
          {BACKEND_CAPABILITIES.aiFeedback
            ? "Session feedback is ready."
            : "Detailed pronunciation, grammar, filler-word, and fluency feedback is not available yet because speech transcription and audio analysis are not connected on the backend. Your real speaking time and topic history have been logged."}
        </p>
      </div>

      <div className="ls-state-actions">
        <button type="button" className="ls-btn ls-btn-primary" onClick={onPracticeAgain}>
          Practice another topic
        </button>
        <Link href="/dashboard/progress" className="ls-btn ls-btn-ghost">
          <span>View My Progress</span>
          <ArrowRightIcon width={15} height={15} />
        </Link>
      </div>
    </section>
  );
}

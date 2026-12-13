"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ActivityChart } from "@/components/progress/ActivityChart";
import { ProgressOverview } from "@/components/progress/ProgressOverview";
import { fetchProgressSummary, type ProgressSummary } from "@/lib/api/progress";

export function ProgressView() {
  const [summary, setSummary] = useState<ProgressSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetchProgressSummary()
      .then((data) => {
        if (!cancelled) setSummary(data);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const vocabulary = summary?.vocabulary ?? [];
  const feedback = summary?.feedbackHistory ?? [];

  return (
    <div className="ls-page">
      <header className="ls-page-head">
        <div>
          <p className="ls-eyebrow">My progress</p>
          <h1>
            Your English <span className="accent-word">journey.</span>
          </h1>
          <p className="ls-page-sub">
            Speaking consistency, topics explored, vocabulary collected, and
            post-session feedback over time.
          </p>
        </div>
        <Link href="/dashboard/speak" className="ls-btn ls-btn-primary">
          Start a session
        </Link>
      </header>

      <ProgressOverview summary={summary} loading={loading} />

      <ActivityChart points={summary?.weeklyActivity ?? []} loading={loading} />

      <div className="ls-progress-columns">
        <section className="ls-panel" aria-labelledby="vocab-heading">
          <div className="ls-panel-head">
            <div>
              <p className="ls-eyebrow">Words &amp; phrases</p>
              <h2 id="vocab-heading">Vocabulary learned</h2>
            </div>
          </div>

          {vocabulary.length === 0 ? (
            <div className="ls-empty-box">
              <h3>No saved vocabulary yet</h3>
              <p>
                New phrases and expressions you explore with the AI companion or save
                from live conversations will gather here.
              </p>
              <Link href="/dashboard/assistant" className="ls-btn ls-btn-ghost ls-btn-sm">
                Practice with AI Assistant
              </Link>
            </div>
          ) : (
            <ul className="ls-vocab-list">
              {vocabulary.map((item) => (
                <li key={item.id}>
                  <strong>{item.term}</strong>
                  <span>{item.meaning}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="ls-panel" aria-labelledby="feedback-heading">
          <div className="ls-panel-head">
            <div>
              <p className="ls-eyebrow">Reflections</p>
              <h2 id="feedback-heading">AI feedback history</h2>
            </div>
          </div>

          {feedback.length === 0 ? (
            <div className="ls-empty-box">
              <h3>No feedback reports yet</h3>
              <p>
                After a speaking session ends, letspeak summarizes natural phrasing
                alternatives and gentle next focus areas — never arbitrary grades.
              </p>
            </div>
          ) : (
            <ul className="ls-feedback-list">
              {feedback.map((entry) => (
                <li key={entry.id}>
                  <span className="ls-meta-sub">{entry.sessionDate}</span>
                  <strong>{entry.topic}</strong>
                  <p>{entry.summary}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

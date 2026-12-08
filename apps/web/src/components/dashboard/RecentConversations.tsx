import Link from "next/link";
import { ArrowRightIcon, ClockIcon } from "@/components/icons/AppIcons";
import type { RecentSessionEntry } from "@/lib/api/progress";

export function RecentConversations({
  sessions,
  loading,
}: {
  sessions: RecentSessionEntry[];
  loading: boolean;
}) {
  return (
    <section className="ls-panel" aria-labelledby="recent-conversations-heading">
      <div className="ls-panel-head">
        <div>
          <p className="ls-eyebrow">History</p>
          <h2 id="recent-conversations-heading">Recent conversations</h2>
        </div>
        <Link href="/dashboard/progress" className="ls-text-link">
          <span>View progress</span>
          <ArrowRightIcon width={14} height={14} />
        </Link>
      </div>

      {loading ? (
        <div className="ls-empty-box">
          <div className="ls-skeleton" style={{ width: "60%" }} />
          <div className="ls-skeleton" style={{ width: "42%" }} />
        </div>
      ) : sessions.length === 0 ? (
        <div className="ls-empty-box">
          <h3>No conversations yet</h3>
          <p>
            Once you complete your first live session, your speaking partners,
            topics, and conversation durations will appear here so you can
            reconnect anytime.
          </p>
          <Link href="/dashboard/speak" className="ls-btn ls-btn-ghost">
            Find your first topic
          </Link>
        </div>
      ) : (
        <ul className="ls-session-list">
          {sessions.map((session) => (
            <li key={session.id} className="ls-session-row">
              <div className="ls-session-avatar" aria-hidden="true">
                {session.partnerName.slice(0, 2).toUpperCase()}
              </div>
              <div className="ls-session-main">
                <strong>{session.partnerName}</strong>
                <span>{session.topic}</span>
              </div>
              <div className="ls-session-meta">
                <span>{session.dateLabel}</span>
                <span className="ls-inline-flex">
                  <ClockIcon width={13} height={13} />
                  <span>{session.durationMinutes} min</span>
                </span>
              </div>
              <Link href="/dashboard/messages" className="ls-btn ls-btn-ghost ls-btn-xs">
                Message
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

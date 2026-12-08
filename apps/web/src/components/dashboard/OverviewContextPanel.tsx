"use client";

import Link from "next/link";
import { ArrowRightIcon, AssistantIcon } from "@/components/icons/AppIcons";
import { getDailyTip } from "@/lib/api/assistant";
import { useDashboard } from "@/lib/hooks/useDashboardContext";

export function OverviewContextPanel() {
  const { preferences } = useDashboard();
  const tip = getDailyTip();

  return (
    <aside className="ls-context-col" aria-label="Companion and preferences">
      <div className="ls-context-block">
        <span className="ls-eyebrow">Ways to practice</span>
        <h3>Solo, 1-on-1, or with friends</h3>
        <div className="ls-context-links">
          <Link href="/dashboard/solo-practice" className="ls-text-link">
            <span>Solo Camera Practice</span>
            <ArrowRightIcon width={14} height={14} />
          </Link>
          <Link href="/dashboard/rooms" className="ls-text-link">
            <span>Private Practice Rooms (up to 4)</span>
            <ArrowRightIcon width={14} height={14} />
          </Link>
        </div>
      </div>

      <div className="ls-context-block">
        <div className="ls-context-head">
          <span className="ls-eyebrow">AI companion</span>
          <AssistantIcon width={16} height={16} />
        </div>
        <h3>Warm up before you match</h3>
        <p>
          Practice your opening sentences, test a phrasing idea, or collect quick
          conversation prompts before meeting a partner.
        </p>
        <Link href="/dashboard/assistant" className="ls-btn ls-btn-ghost ls-btn-sm">
          <span>Open AI Assistant</span>
          <ArrowRightIcon width={15} height={15} />
        </Link>
      </div>

      <div className="ls-context-block">
        <span className="ls-eyebrow">Daily speaking tip</span>
        <h3>{tip.title}</h3>
        <p>{tip.body}</p>
      </div>

      <div className="ls-context-block">
        <span className="ls-eyebrow">Your setup</span>
        <dl className="ls-setup-list">
          <div>
            <dt>Proficiency</dt>
            <dd>{preferences.proficiency || "Not set yet"}</dd>
          </div>
          <div>
            <dt>Interests</dt>
            <dd>{preferences.interests.length} selected</dd>
          </div>
          <div>
            <dt>Session length</dt>
            <dd>{preferences.preferredDuration} minutes</dd>
          </div>
        </dl>
        <Link href="/dashboard/settings" className="ls-text-link">
          <span>Adjust preferences</span>
          <ArrowRightIcon width={14} height={14} />
        </Link>
      </div>
    </aside>
  );
}

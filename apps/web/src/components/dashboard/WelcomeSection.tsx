"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRightIcon } from "@/components/icons/AppIcons";
import { useDashboard } from "@/lib/hooks/useDashboardContext";

export function WelcomeSection() {
  const { displayName } = useDashboard();
  const [dateLabel, setDateLabel] = useState("");

  useEffect(() => {
    setDateLabel(
      new Intl.DateTimeFormat("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
      }).format(new Date()),
    );
  }, []);

  const firstName = displayName.trim().split(/\s+/)[0] || "";

  return (
    <header className="ls-welcome">
      <div className="ls-welcome-copy">
        <p className="ls-date">{dateLabel || "Today"}</p>
        <h1>
          {firstName ? (
            <>
              Hey {firstName}, <span className="accent-word">ready to speak today?</span>
            </>
          ) : (
            <>
              Hey, <span className="accent-word">ready to speak today?</span>
            </>
          )}
        </h1>
        <p className="ls-welcome-sub">
          Every conversation brings you one step closer to confidence.
        </p>
      </div>

      <div className="ls-welcome-cta">
        <Link href="/dashboard/speak" className="ls-btn ls-btn-primary">
          <span>Start Speaking</span>
          <ArrowRightIcon width={16} height={16} />
        </Link>
      </div>
    </header>
  );
}

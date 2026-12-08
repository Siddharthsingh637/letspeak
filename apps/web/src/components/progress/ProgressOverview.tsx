import type { ProgressSummary } from "@/lib/api/progress";

export function ProgressOverview({
  summary,
  loading,
}: {
  summary: ProgressSummary | null;
  loading: boolean;
}) {
  const stats = [
    {
      label: "Speaking time",
      value: loading ? "—" : `${summary?.totalMinutes ?? 0} min`,
      detail: "Total spoken minutes",
    },
    {
      label: "Completed sessions",
      value: loading ? "—" : String(summary?.totalSessions ?? 0),
      detail: "1-on-1 conversations",
    },
    {
      label: "Speaking streak",
      value: loading ? "—" : `${summary?.currentStreakDays ?? 0} days`,
      detail: "Current daily streak",
    },
    {
      label: "Topics discussed",
      value: loading ? "—" : String(summary?.topicsExplored ?? 0),
      detail: "Distinct prompts covered",
    },
  ];

  return (
    <section className="ls-stats-strip" aria-label="Progress summary">
      {stats.map((stat) => (
        <div key={stat.label} className="ls-stat-cell">
          <span className="ls-stat-label">{stat.label}</span>
          <strong className="ls-stat-value">{stat.value}</strong>
          <span className="ls-stat-hint">{stat.detail}</span>
        </div>
      ))}
    </section>
  );
}

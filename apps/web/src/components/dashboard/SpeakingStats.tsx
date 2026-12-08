import type { ProgressSummary } from "@/lib/api/progress";

export function SpeakingStats({
  summary,
  loading,
}: {
  summary: ProgressSummary | null;
  loading: boolean;
}) {
  const items = [
    {
      label: "Speaking sessions",
      value: loading ? "—" : String(summary?.totalSessions ?? 0),
      hint: summary?.backendConnected ? "Completed calls" : "No sessions recorded",
    },
    {
      label: "Minutes practiced",
      value: loading ? "—" : `${summary?.totalMinutes ?? 0} min`,
      hint: summary?.backendConnected ? "Total conversation time" : "Starts after first call",
    },
    {
      label: "Current streak",
      value: loading ? "—" : `${summary?.currentStreakDays ?? 0} days`,
      hint: "Consecutive active days",
    },
    {
      label: "Topics explored",
      value: loading ? "—" : String(summary?.topicsExplored ?? 0),
      hint: "Unique conversation starters",
    },
  ];

  return (
    <section className="ls-stats-strip" aria-label="Speaking overview">
      {items.map((item) => (
        <div key={item.label} className="ls-stat-cell">
          <span className="ls-stat-label">{item.label}</span>
          <strong className="ls-stat-value">{item.value}</strong>
          <span className="ls-stat-hint">{item.hint}</span>
        </div>
      ))}
    </section>
  );
}

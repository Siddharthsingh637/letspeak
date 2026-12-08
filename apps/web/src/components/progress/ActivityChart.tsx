import type { DailyPracticePoint } from "@/lib/api/progress";

export function ActivityChart({
  points,
  loading,
}: {
  points: DailyPracticePoint[];
  loading: boolean;
}) {
  const maxMinutes = Math.max(...points.map((p) => p.minutes), 0);

  return (
    <section className="ls-panel" aria-labelledby="weekly-activity-heading">
      <div className="ls-panel-head">
        <div>
          <p className="ls-eyebrow">Weekly rhythm</p>
          <h2 id="weekly-activity-heading">Weekly practice activity</h2>
        </div>
        <span className="ls-meta-sub">
          {maxMinutes === 0 ? "0 min this week" : `${points.reduce((a, b) => a + b.minutes, 0)} min total`}
        </span>
      </div>

      {loading ? (
        <div className="ls-empty-box">
          <div className="ls-skeleton" style={{ width: "100%", height: 120 }} />
        </div>
      ) : (
        <>
          <div className="ls-activity-bars" role="img" aria-label="Weekly practice minutes by day">
            {points.map((point) => {
              const heightPct =
                maxMinutes > 0 ? Math.max((point.minutes / maxMinutes) * 100, 6) : 0;
              return (
                <div key={point.day} className="ls-activity-col">
                  <div className="ls-activity-track">
                    <div
                      className={`ls-activity-fill${point.minutes > 0 ? " has-data" : ""}`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className="ls-activity-min">{point.minutes}m</span>
                  <span className="ls-activity-day">{point.day}</span>
                </div>
              );
            })}
          </div>

          {maxMinutes === 0 ? (
            <p className="ls-inline-note">
              No practice minutes recorded yet. Your daily speaking bars will fill in
              automatically after completed conversations.
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}

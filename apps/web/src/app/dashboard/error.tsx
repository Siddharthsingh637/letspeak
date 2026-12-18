"use client";

import Link from "next/link";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="ls-page">
      <section className="ls-panel" role="alert">
        <p className="ls-eyebrow">Workspace notice</p>
        <h1>Something went wrong in this view.</h1>
        <p className="ls-muted-copy">
          We couldn&rsquo;t finish loading this section. Retry below or return to your
          speaking overview.
        </p>
        {error.digest ? (
          <p className="ls-meta-sub">Reference: {error.digest}</p>
        ) : null}
        <div className="ls-state-actions">
          <button type="button" className="ls-btn ls-btn-primary" onClick={reset}>
            Try again
          </button>
          <Link href="/dashboard" className="ls-btn ls-btn-ghost">
            Back to overview
          </Link>
        </div>
      </section>
    </div>
  );
}

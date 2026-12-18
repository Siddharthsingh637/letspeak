"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Brand } from "@/components/SiteNav";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log only non-sensitive error metadata in development/client telemetry.
    if (error.digest) {
      console.error("Application error boundary triggered:", error.digest);
    }
  }, [error]);

  return (
    <div className="status-page">
      <header className="status-header">
        <div className="container status-header-inner">
          <Brand href="/" />
        </div>
      </header>

      <main className="status-main">
        <div className="container status-card" role="alert">
          <p className="eyebrow">Something went wrong</p>
          <h1 className="display-2">
            We hit an unexpected <span className="accent-word">pause.</span>
          </h1>
          <p className="status-copy">
            Your conversation space ran into a temporary issue. Try reloading this
            view, or return home if the problem continues.
          </p>
          {error.digest ? (
            <p className="status-ref">Reference: {error.digest}</p>
          ) : null}
          <div className="status-actions">
            <button type="button" className="btn btn-primary" onClick={reset}>
              Try again
            </button>
            <Link href="/" className="btn btn-ghost">
              Return home
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}

"use client";

import Link from "next/link";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          background: "#06080b",
          color: "#e3eae4",
          fontFamily: 'system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif',
          minHeight: "100svh",
          display: "grid",
          placeItems: "center",
          padding: "24px",
        }}
      >
        <main style={{ maxWidth: "520px", width: "100%" }} role="alert">
          <p
            style={{
              fontSize: "11px",
              letterSpacing: "0.22em",
              textTransform: "uppercase",
              color: "#aeb8b0",
              marginBottom: "14px",
            }}
          >
            letspeak
          </p>
          <h1 style={{ fontSize: "2rem", fontWeight: 500, margin: "0 0 14px" }}>
            Something unexpected happened.
          </h1>
          <p style={{ color: "#aeb8b0", lineHeight: 1.65, margin: "0 0 24px" }}>
            Please try again. Your account and practice history remain safe.
          </p>
          {error.digest ? (
            <p style={{ color: "#7f8b84", fontSize: "13px", marginBottom: "20px" }}>
              Reference: {error.digest}
            </p>
          ) : null}
          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={reset}
              style={{
                background: "#e0231c",
                color: "#fff",
                border: "none",
                borderRadius: "4px",
                padding: "12px 22px",
                fontSize: "14.5px",
                fontWeight: 500,
                cursor: "pointer",
              }}
            >
              Try again
            </button>
            <Link
              href="/"
              style={{
                color: "#e3eae4",
                border: "1px solid rgba(227, 234, 228, 0.28)",
                borderRadius: "4px",
                padding: "12px 22px",
                fontSize: "14.5px",
                textDecoration: "none",
              }}
            >
              Return home
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}

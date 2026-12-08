"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Brand } from "./SiteNav";
import { fetchMe, logout, type AuthUser } from "@/lib/auth";

export function DashboardClient() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchMe()
      .then((me) => {
        if (!cancelled) setUser(me);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const status =
          err && typeof err === "object" && "status" in err
            ? (err as { status: number }).status
            : 0;
        if (status === 401) {
          router.replace("/login");
        } else {
          setError(
            "We couldn't verify your session right now. Make sure the API is running, then refresh — or log in again.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function onLogout() {
    setLoggingOut(true);
    try {
      await logout();
    } catch {
      // Even if the API call fails, drop the local view back to home.
    } finally {
      router.push("/");
      router.refresh();
    }
  }

  return (
    <>
      <header className="site-nav is-scrolled">
        <div className="container nav-inner">
          <Brand href="/" />
          <div className="nav-actions">
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={onLogout}
              disabled={loggingOut}
            >
              {loggingOut ? "Logging out…" : "Log out"}
            </button>
          </div>
        </div>
      </header>

      <main className="dashboard">
        <div className="container dashboard-box">
          <p className="eyebrow">Your account</p>
          {loading ? (
            <>
              <h1>Checking your session…</h1>
              <div className="skeleton-line" style={{ width: "70%" }} />
              <div className="skeleton-line" style={{ width: "50%" }} />
              <div className="skeleton-line" style={{ width: "60%" }} />
            </>
          ) : error ? (
            <>
              <h1>One moment.</h1>
              <p className="dashboard-next" role="alert">
                {error}{" "}
                <Link href="/login">Go to log in</Link>
              </p>
            </>
          ) : user ? (
            <>
              <h1>
                Welcome, <span className="serif-i">{user.full_name.split(" ")[0]}.</span>
              </h1>
              <div className="account-card">
                <dl>
                  <div>
                    <dt>Full name</dt>
                    <dd>{user.full_name}</dd>
                  </div>
                  <div>
                    <dt>Email</dt>
                    <dd>{user.email}</dd>
                  </div>
                  <div>
                    <dt>Status</dt>
                    <dd>Signed in</dd>
                  </div>
                </dl>
              </div>
              <p className="dashboard-next">
                Your speaking journey starts with your interests. Head back to{" "}
                <Link href="/#how-it-works">how Let&rsquo;sSpeak works</Link>,
                try the topic wheel, and your matched conversations, history
                and AI feedback will gather here as the platform grows.
              </p>
              <div style={{ display: "flex", gap: 12, marginTop: 28, flexWrap: "wrap" }}>
                <Link href="/#how-it-works" className="btn btn-primary">
                  See how it works
                </Link>
                <Link href="/" className="btn btn-ghost">
                  Back to home
                </Link>
              </div>
            </>
          ) : null}
        </div>
      </main>
    </>
  );
}

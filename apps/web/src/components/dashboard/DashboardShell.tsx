"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowRightIcon, MenuIcon } from "@/components/icons/AppIcons";
import { fetchApiHealth } from "@/lib/api/health";
import type { AuthUser } from "@/lib/auth";
import { DashboardProvider, useDashboard } from "@/lib/hooks/useDashboardContext";
import { DashboardSidebar } from "./DashboardSidebar";
import { BrandMark } from "@/components/SiteNav";
import { HelpSupportDialog } from "./HelpSupportDialog";

function DashboardShellFrame({ children }: { children: ReactNode }) {
  const [apiStatus, setApiStatus] = useState<"checking" | "online" | "offline">("checking");
  const {
    user,
    loading,
    authError,
    retryAuth,
    preferences,
    sidebarCollapsed,
    mobileNavOpen,
    setMobileNavOpen,
  } = useDashboard();

  useEffect(() => {
    if (!mobileNavOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const mq = window.matchMedia("(min-width: 1024px)");
    const onBreakpoint = () => {
      if (mq.matches) setMobileNavOpen(false);
    };
    if (mq.matches) setMobileNavOpen(false);
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMobileNavOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    mq.addEventListener("change", onBreakpoint);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
      mq.removeEventListener("change", onBreakpoint);
    };
  }, [mobileNavOpen, setMobileNavOpen]);

  useEffect(() => {
    let active = true;
    try {
      const cached = window.sessionStorage.getItem("letspeak.api.health");
      if (cached) {
        const parsed = JSON.parse(cached) as { status?: string; ts?: number };
        if (parsed.status === "online" && typeof parsed.ts === "number" && Date.now() - parsed.ts < 60_000) {
          setApiStatus("online");
          return;
        }
      }
    } catch {
      // Ignore storage errors.
    }
    fetchApiHealth()
      .then(() => {
        if (active) {
          setApiStatus("online");
          try {
            window.sessionStorage.setItem(
              "letspeak.api.health",
              JSON.stringify({ status: "online", ts: Date.now() }),
            );
          } catch {
            // Ignore storage errors.
          }
        }
      })
      .catch(() => {
        if (active) setApiStatus("offline");
      });
    return () => {
      active = false;
    };
  }, []);

  const themeAttr = preferences.theme;
  const motionAttr = preferences.reducedMotion ? "true" : "false";

  if (loading) {
    return (
      <div className="ls-app ls-state-screen" data-theme={themeAttr}>
        <div className="ls-state-card">
          <div className="ls-brand">
            <BrandMark priority />
          </div>
          <h1>Verifying your session…</h1>
          <div className="ls-skeleton" style={{ width: "80%" }} />
          <div className="ls-skeleton" style={{ width: "55%" }} />
        </div>
      </div>
    );
  }

  if (authError || !user) {
    return (
      <div className="ls-app ls-state-screen" data-theme={themeAttr}>
        <div className="ls-state-card">
          <div className="ls-brand">
            <BrandMark priority />
          </div>
          <h1>Session check paused</h1>
          <p className="ls-muted-copy" role="alert">
            {authError ?? "Your session is not active."}
          </p>
          <div className="ls-state-actions">
            <button type="button" className="ls-btn ls-btn-primary" onClick={retryAuth}>
              Retry connection
            </button>
            <Link href="/login" className="ls-btn ls-btn-ghost">
              Go to log in
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`ls-app${sidebarCollapsed ? " is-sidebar-collapsed" : ""}`}
      data-theme={themeAttr}
      data-reduced-motion={motionAttr}
    >
      <header className="ls-mobile-bar">
        <button
          type="button"
          className="ls-icon-btn"
          aria-label="Open navigation menu"
          aria-expanded={mobileNavOpen}
          onClick={() => setMobileNavOpen(true)}
        >
          <MenuIcon />
        </button>

        <Link href="/dashboard" className="ls-brand" aria-label="letspeak overview">
          <BrandMark compact decorative priority />
        </Link>

        <Link href="/dashboard/speak" className="ls-btn ls-btn-primary ls-btn-xs">
          <span>Speak</span>
          <ArrowRightIcon width={14} height={14} />
        </Link>
      </header>

      <DashboardSidebar apiStatus={apiStatus} />

      <main className="ls-main">
        <div className="ls-main-inner">{children}</div>
      </main>

      <HelpSupportDialog />
    </div>
  );
}

export function DashboardShell({
  children,
  initialUser,
}: {
  children: ReactNode;
  initialUser?: AuthUser | null;
}) {
  return (
    <DashboardProvider initialUser={initialUser}>
      <DashboardShellFrame>{children}</DashboardShellFrame>
    </DashboardProvider>
  );
}

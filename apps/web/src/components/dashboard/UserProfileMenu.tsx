"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { LogoutIcon, SettingsIcon } from "@/components/icons/AppIcons";
import { useDashboard } from "@/lib/hooks/useDashboardContext";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function UserProfileMenu({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const { user, displayName, preferences, loggingOut, onLogout } = useDashboard();
  const [menuOpen, setMenuOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuOpen(false);
    }
    function onClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("mousedown", onClickOutside);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("mousedown", onClickOutside);
    };
  }, [menuOpen]);

  if (!user) return null;

  const initials = getInitials(displayName || user.full_name);
  const levelLabel = preferences.proficiency || "Level not set";
  const statusLabel = preferences.privacyShowOnlineStatus ? "Online" : "Signed in";

  return (
    <div className="ls-user-wrap" ref={containerRef}>
      {menuOpen ? (
        <div className="ls-user-popover" role="menu" aria-label="Account menu">
          <div className="ls-user-popover-meta">
            <span className="ls-user-popover-email">{user.email}</span>
            <span className="ls-user-popover-status">
              <span
                className={`ls-status-dot${preferences.privacyShowOnlineStatus ? " is-online" : ""}`}
                aria-hidden="true"
              />
              {statusLabel}
            </span>
          </div>
          <Link
            href="/dashboard/settings"
            className="ls-user-popover-item"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              onNavigate?.();
            }}
          >
            <SettingsIcon width={15} height={15} />
            <span>Profile &amp; preferences</span>
          </Link>
          <button
            type="button"
            className="ls-user-popover-item is-danger"
            role="menuitem"
            disabled={loggingOut}
            onClick={() => {
              setMenuOpen(false);
              void onLogout();
            }}
          >
            <LogoutIcon width={15} height={15} />
            <span>{loggingOut ? "Logging out…" : "Log out"}</span>
          </button>
        </div>
      ) : null}

      <button
        type="button"
        className={`ls-user-trigger${collapsed ? " is-collapsed" : ""}`}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        aria-label={collapsed ? `${displayName} account menu` : undefined}
        title={collapsed ? `${displayName} (${levelLabel})` : undefined}
        onClick={() => setMenuOpen((prev) => !prev)}
      >
        <span
          className="ls-avatar"
          style={{ backgroundColor: preferences.avatarColor }}
          aria-hidden="true"
        >
          {initials}
          <span
            className={`ls-avatar-dot${preferences.privacyShowOnlineStatus ? " is-online" : ""}`}
          />
        </span>
        {!collapsed ? (
          <span className="ls-user-info">
            <span className="ls-user-name">{displayName}</span>
            <span className="ls-user-sub">
              {levelLabel} · {statusLabel}
            </span>
          </span>
        ) : null}
      </button>
    </div>
  );
}

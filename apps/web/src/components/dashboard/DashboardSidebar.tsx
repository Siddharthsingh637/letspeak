"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AssistantIcon,
  CloseIcon,
  HelpIcon,
  MessagesIcon,
  OverviewIcon,
  ProgressIcon,
  SettingsIcon,
  SidebarToggleIcon,
  SpeakIcon,
  UsersIcon,
  VideoIcon,
} from "@/components/icons/AppIcons";
import { useDashboard } from "@/lib/hooks/useDashboardContext";
import { UserProfileMenu } from "./UserProfileMenu";

const PRIMARY_NAV = [
  { href: "/dashboard", label: "Overview", icon: OverviewIcon },
  { href: "/dashboard/speak", label: "Speak & Match", icon: SpeakIcon },
  { href: "/dashboard/solo-practice", label: "Solo Practice", icon: VideoIcon },
  { href: "/dashboard/rooms", label: "Practice Rooms", icon: UsersIcon },
  { href: "/dashboard/assistant", label: "AI Assistant", icon: AssistantIcon },
  { href: "/dashboard/messages", label: "Messages", icon: MessagesIcon },
  { href: "/dashboard/progress", label: "My Progress", icon: ProgressIcon },
] as const;

export function DashboardSidebar({
  apiStatus = "checking",
}: {
  apiStatus?: "checking" | "online" | "offline";
}) {
  const pathname = usePathname();
  const {
    sidebarCollapsed,
    toggleSidebarCollapsed,
    mobileNavOpen,
    setMobileNavOpen,
    setHelpOpen,
  } = useDashboard();

  function isActive(href: string): boolean {
    if (href === "/dashboard") return pathname === "/dashboard";
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <>
      <div
        className={`ls-drawer-backdrop${mobileNavOpen ? " is-open" : ""}`}
        aria-hidden="true"
        onClick={() => setMobileNavOpen(false)}
      />

      <aside
        className={`ls-sidebar${sidebarCollapsed ? " is-collapsed" : ""}${
          mobileNavOpen ? " is-mobile-open" : ""
        }`}
        aria-label="Dashboard navigation"
      >
        <div className="ls-sidebar-top">
          <Link
            href="/dashboard"
            className="ls-brand"
            aria-label="letspeak overview"
            onClick={() => setMobileNavOpen(false)}
          >
            <span className="brand-mark" aria-hidden="true" />
            <span className="ls-brand-word">letspeak</span>
          </Link>

          <button
            type="button"
            className="ls-icon-btn ls-collapse-btn"
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={toggleSidebarCollapsed}
          >
            <SidebarToggleIcon collapsed={sidebarCollapsed} />
          </button>

          <button
            type="button"
            className="ls-icon-btn ls-mobile-close"
            aria-label="Close navigation menu"
            onClick={() => setMobileNavOpen(false)}
          >
            <CloseIcon />
          </button>
        </div>

        <nav className="ls-nav-group" aria-label="Main">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`ls-nav-link${active ? " is-active" : ""}`}
                aria-current={active ? "page" : undefined}
                title={sidebarCollapsed ? item.label : undefined}
                onClick={() => setMobileNavOpen(false)}
              >
                <Icon className="ls-nav-icon" />
                <span className="ls-nav-label">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="ls-sidebar-bottom">
          <nav className="ls-nav-group ls-nav-secondary" aria-label="Support and settings">
            <Link
              href="/dashboard/settings"
              className={`ls-nav-link${isActive("/dashboard/settings") ? " is-active" : ""}`}
              aria-current={isActive("/dashboard/settings") ? "page" : undefined}
              title={sidebarCollapsed ? "Settings" : undefined}
              onClick={() => setMobileNavOpen(false)}
            >
              <SettingsIcon className="ls-nav-icon" />
              <span className="ls-nav-label">Settings</span>
            </Link>

            <button
              type="button"
              className="ls-nav-link ls-nav-btn"
              title={sidebarCollapsed ? "Help & Support" : undefined}
              onClick={() => {
                setMobileNavOpen(false);
                setHelpOpen(true);
              }}
            >
              <HelpIcon className="ls-nav-icon" />
              <span className="ls-nav-label">Help &amp; Support</span>
            </button>
          </nav>

          <UserProfileMenu
            collapsed={sidebarCollapsed}
            onNavigate={() => setMobileNavOpen(false)}
          />

          <p
            className="ls-api-status"
            role="status"
            aria-live="polite"
            title={`API ${apiStatus}`}
          >
            <span className={`ls-status-dot is-api-${apiStatus}`} aria-hidden="true" />
            <span className="ls-nav-label">
              API{" "}
              {apiStatus === "online"
                ? "connected"
                : apiStatus === "offline"
                  ? "unavailable"
                  : "checking"}
            </span>
          </p>
        </div>
      </aside>
    </>
  );
}

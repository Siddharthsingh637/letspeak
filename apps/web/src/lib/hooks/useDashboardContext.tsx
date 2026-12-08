"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { fetchMe, logout, type AuthUser } from "@/lib/auth";
import {
  DEFAULT_PREFERENCES,
  loadPreferences,
  savePreferences,
  type UserPreferences,
} from "@/lib/storage/preferences";

type DashboardContextValue = {
  user: AuthUser | null;
  displayName: string;
  loading: boolean;
  authError: string | null;
  retryAuth: () => void;
  loggingOut: boolean;
  onLogout: () => Promise<void>;
  preferences: UserPreferences;
  updatePreferences: (patch: Partial<UserPreferences>) => void;
  replacePreferences: (next: UserPreferences) => void;
  sidebarCollapsed: boolean;
  toggleSidebarCollapsed: () => void;
  mobileNavOpen: boolean;
  setMobileNavOpen: (open: boolean) => void;
  helpOpen: boolean;
  setHelpOpen: (open: boolean) => void;
};

const DashboardContext = createContext<DashboardContextValue | null>(null);

const SIDEBAR_STORAGE_KEY = "letspeak.sidebar.collapsed";

export function DashboardProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authAttempt, setAuthAttempt] = useState(0);
  const [loggingOut, setLoggingOut] = useState(false);

  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    try {
      const savedCollapse = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (savedCollapse === "true") {
        setSidebarCollapsed(true);
      }
    } catch {
      // Ignore storage errors.
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setAuthError(null);

    fetchMe()
      .then((me) => {
        if (cancelled) return;
        setUser(me);
        setPreferences(loadPreferences(me.id));
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const status =
          err && typeof err === "object" && "status" in err
            ? (err as { status: number }).status
            : 0;
        if (status === 401) {
          router.replace("/login");
          return;
        }
        setAuthError(
          "Could not verify your session with the letspeak server. Check that apps/api is running on port 8000, then retry.",
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [router, authAttempt]);

  const retryAuth = useCallback(() => {
    setAuthAttempt((n) => n + 1);
  }, []);

  const onLogout = useCallback(async () => {
    setLoggingOut(true);
    try {
      await logout();
    } catch {
      // Drop client state even if server call fails.
    } finally {
      router.push("/login");
      router.refresh();
    }
  }, [router]);

  const updatePreferences = useCallback(
    (patch: Partial<UserPreferences>) => {
      setPreferences((prev) => {
        const next = { ...prev, ...patch };
        savePreferences(next, user?.id);
        return next;
      });
    },
    [user?.id],
  );

  const replacePreferences = useCallback(
    (next: UserPreferences) => {
      setPreferences(next);
      savePreferences(next, user?.id);
    },
    [user?.id],
  );

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors.
      }
      return next;
    });
  }, []);

  const displayName = useMemo(() => {
    const override = preferences.displayNameOverride.trim();
    if (override.length >= 2) return override;
    return user?.full_name ?? "";
  }, [preferences.displayNameOverride, user?.full_name]);

  const value = useMemo<DashboardContextValue>(
    () => ({
      user,
      displayName,
      loading,
      authError,
      retryAuth,
      loggingOut,
      onLogout,
      preferences,
      updatePreferences,
      replacePreferences,
      sidebarCollapsed,
      toggleSidebarCollapsed,
      mobileNavOpen,
      setMobileNavOpen,
      helpOpen,
      setHelpOpen,
    }),
    [
      user,
      displayName,
      loading,
      authError,
      retryAuth,
      loggingOut,
      onLogout,
      preferences,
      updatePreferences,
      replacePreferences,
      sidebarCollapsed,
      toggleSidebarCollapsed,
      mobileNavOpen,
      helpOpen,
    ],
  );

  return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>;
}

export function useDashboard() {
  const ctx = useContext(DashboardContext);
  if (!ctx) {
    throw new Error("useDashboard must be used within a DashboardProvider.");
  }
  return ctx;
}

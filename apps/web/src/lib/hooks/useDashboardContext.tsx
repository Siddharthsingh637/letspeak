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
import { fetchUserProfile, updateUserProfile } from "@/lib/api/profile";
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
  saveProfileToServer: (
    patch: Partial<UserPreferences> & { fullName?: string },
  ) => Promise<void>;
  sidebarCollapsed: boolean;
  toggleSidebarCollapsed: () => void;
  mobileNavOpen: boolean;
  setMobileNavOpen: (open: boolean) => void;
  helpOpen: boolean;
  setHelpOpen: (open: boolean) => void;
};

const DashboardContext = createContext<DashboardContextValue | null>(null);

const SIDEBAR_STORAGE_KEY = "letspeak.sidebar.collapsed";

export function DashboardProvider({
  children,
  initialUser,
}: {
  children: ReactNode;
  initialUser?: AuthUser | null;
}) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(initialUser ?? null);
  const [loading, setLoading] = useState(!initialUser);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authAttempt, setAuthAttempt] = useState(0);
  const [loggingOut, setLoggingOut] = useState(false);

  const [preferences, setPreferences] = useState<UserPreferences>(() =>
    initialUser ? loadPreferences(initialUser.id) : DEFAULT_PREFERENCES,
  );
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
    if (!initialUser || authAttempt > 0) {
      setLoading(true);
      setAuthError(null);
      fetchMe()
        .then((me) => {
          if (cancelled) return;
          if (!me.onboarding_completed) {
            router.replace("/onboarding");
            return;
          }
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
            "Could not verify your session with the letspeak server. Please retry.",
          );
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }

    // Hydrate durable profile settings from PostgreSQL in the background without blocking render.
    const activeUserId = initialUser?.id;
    fetchUserProfile()
      .then((profile) => {
        if (cancelled) return;
        setUser((prev) =>
          prev
            ? {
                ...prev,
                full_name: profile.full_name,
                email: profile.email,
                onboarding_completed: profile.onboarding_completed,
              }
            : prev,
        );
        setPreferences((prev) => {
          const merged: UserPreferences = {
            ...prev,
            displayNameOverride: "",
            bio: profile.bio,
            proficiency: profile.proficiency,
            speakingGoals: profile.speaking_goals,
            interests: profile.interests.length > 0 ? profile.interests : prev.interests,
            preferredDuration: profile.preferred_duration,
            notifySessionReminders: profile.notify_session_reminders,
            notifyPartnerMessages: profile.notify_partner_messages,
            notifyWeeklySummary: profile.notify_weekly_summary,
            privacyShowOnlineStatus: profile.privacy_show_online_status,
            privacyShareProficiency: profile.privacy_share_proficiency,
          };
          savePreferences(merged, activeUserId);
          return merged;
        });
      })
      .catch(() => {
        // Keep local UI preferences if profile request fails transiently.
      });

    return () => {
      cancelled = true;
    };
  }, [initialUser, router, authAttempt]);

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

  const saveProfileToServer = useCallback(
    async (patch: Partial<UserPreferences> & { fullName?: string }) => {
      const updated = await updateUserProfile({
        ...(patch.fullName ? { full_name: patch.fullName } : {}),
        ...(patch.bio !== undefined ? { bio: patch.bio } : {}),
        ...(patch.proficiency ? { proficiency: patch.proficiency } : {}),
        ...(patch.speakingGoals ? { speaking_goals: patch.speakingGoals } : {}),
        ...(patch.interests ? { interests: patch.interests } : {}),
        ...(patch.preferredDuration ? { preferred_duration: patch.preferredDuration } : {}),
        ...(patch.notifySessionReminders !== undefined
          ? { notify_session_reminders: patch.notifySessionReminders }
          : {}),
        ...(patch.notifyPartnerMessages !== undefined
          ? { notify_partner_messages: patch.notifyPartnerMessages }
          : {}),
        ...(patch.notifyWeeklySummary !== undefined
          ? { notify_weekly_summary: patch.notifyWeeklySummary }
          : {}),
        ...(patch.privacyShowOnlineStatus !== undefined
          ? { privacy_show_online_status: patch.privacyShowOnlineStatus }
          : {}),
        ...(patch.privacyShareProficiency !== undefined
          ? { privacy_share_proficiency: patch.privacyShareProficiency }
          : {}),
      });
      setUser((prev) => (prev ? { ...prev, full_name: updated.full_name } : prev));
    },
    [],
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
      saveProfileToServer,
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
      saveProfileToServer,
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

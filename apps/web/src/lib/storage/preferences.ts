import type { ConversationDuration } from "@/lib/api/matching";
import { TOPIC_CATEGORIES, type TopicCategory } from "@/lib/api/topics";

export type ThemePreference = "dark" | "paper";

export type UserPreferences = {
  displayNameOverride: string;
  bio: string;
  avatarColor: string;
  proficiency: string;
  speakingGoals: string[];
  interests: TopicCategory[];
  preferredDuration: ConversationDuration;
  notifySessionReminders: boolean;
  notifyPartnerMessages: boolean;
  notifyWeeklySummary: boolean;
  privacyShowOnlineStatus: boolean;
  privacyShareProficiency: boolean;
  theme: ThemePreference;
  reducedMotion: boolean;
};

export const SPEAKING_GOAL_OPTIONS = [
  "Build speaking confidence",
  "Think faster in English",
  "Improve pronunciation",
  "Natural everyday expressions",
  "Workplace & career fluency",
  "Travel & cultural exchange",
] as const;

export const AVATAR_COLORS = [
  "#e0231c",
  "#264236",
  "#2e394d",
  "#5c3d2e",
  "#3d3556",
] as const;

export const DEFAULT_PREFERENCES: UserPreferences = {
  displayNameOverride: "",
  bio: "",
  avatarColor: AVATAR_COLORS[0],
  proficiency: "",
  speakingGoals: ["Build speaking confidence"],
  interests: ["Technology", "Travel", "Lifestyle"],
  preferredDuration: 15,
  notifySessionReminders: true,
  notifyPartnerMessages: true,
  notifyWeeklySummary: false,
  privacyShowOnlineStatus: true,
  privacyShareProficiency: true,
  theme: "dark",
  reducedMotion: false,
};

function storageKey(userId?: number): string {
  return userId ? `letspeak.prefs.v1.${userId}` : "letspeak.prefs.v1";
}

export function loadPreferences(userId?: number): UserPreferences {
  if (typeof window === "undefined") return DEFAULT_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    const validInterests = Array.isArray(parsed.interests)
      ? parsed.interests.filter((item): item is TopicCategory =>
          (TOPIC_CATEGORIES as readonly string[]).includes(item),
        )
      : DEFAULT_PREFERENCES.interests;

    return {
      ...DEFAULT_PREFERENCES,
      ...parsed,
      interests:
        validInterests.length > 0 ? validInterests : DEFAULT_PREFERENCES.interests,
      preferredDuration:
        parsed.preferredDuration === 10 ||
        parsed.preferredDuration === 15 ||
        parsed.preferredDuration === 20 ||
        parsed.preferredDuration === 30
          ? parsed.preferredDuration
          : DEFAULT_PREFERENCES.preferredDuration,
      theme: parsed.theme === "paper" ? "paper" : "dark",
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: UserPreferences, userId?: number): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(prefs));
  } catch {
    // Ignore storage quota / private mode failures cleanly.
  }
}

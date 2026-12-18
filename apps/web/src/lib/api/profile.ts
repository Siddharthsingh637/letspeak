import type { ConversationDuration } from "./matching";
import { apiRequest } from "./client";
import type { TopicCategory } from "./topics";

export type UserProfile = {
  full_name: string;
  email: string;
  bio: string;
  proficiency: string;
  speaking_goals: string[];
  interests: TopicCategory[];
  preferred_duration: ConversationDuration;
  notify_session_reminders: boolean;
  notify_partner_messages: boolean;
  notify_weekly_summary: boolean;
  privacy_show_online_status: boolean;
  privacy_share_proficiency: boolean;
  onboarding_completed: boolean;
};

export type UserProfilePatch = {
  full_name?: string;
  bio?: string;
  proficiency?: string;
  speaking_goals?: string[];
  interests?: TopicCategory[];
  preferred_duration?: ConversationDuration;
  notify_session_reminders?: boolean;
  notify_partner_messages?: boolean;
  notify_weekly_summary?: boolean;
  privacy_show_online_status?: boolean;
  privacy_share_proficiency?: boolean;
  complete_onboarding?: boolean;
};

export function fetchUserProfile(): Promise<UserProfile> {
  return apiRequest<UserProfile>("/users/me/profile", { method: "GET" });
}

export function updateUserProfile(patch: UserProfilePatch): Promise<UserProfile> {
  return apiRequest<UserProfile>("/users/me/profile", {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

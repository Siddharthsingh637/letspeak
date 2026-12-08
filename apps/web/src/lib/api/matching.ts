import { apiRequest } from "./client";
import type { RoomTopic } from "./rooms";
import type { TopicCategory } from "./topics";

export const PROFICIENCY_LEVELS = [
  "Beginner (A1–A2)",
  "Intermediate (B1–B2)",
  "Upper-Intermediate (B2+)",
  "Advanced (C1–C2)",
] as const;

export type ProficiencyLevel = (typeof PROFICIENCY_LEVELS)[number];

export const DURATION_OPTIONS = [10, 15, 20, 30] as const;
export type ConversationDuration = (typeof DURATION_OPTIONS)[number];

export type MatchPartner = {
  user_id: number;
  full_name: string;
  proficiency: string;
};

export type ActiveMatch = {
  match_id: string;
  partner: MatchPartner;
  topic: RoomTopic;
  duration_minutes: number;
  status: string;
  created_at: string;
};

export type MatchingState = {
  status: "idle" | "searching" | "matched" | "cancelled" | "expired";
  ticket_id: string | null;
  wheel_topics: RoomTopic[];
  selected_topic: RoomTopic | null;
  expires_at: string | null;
  timeout_seconds: number;
  match: ActiveMatch | null;
};

export function startPartnerMatching(payload: {
  interests: TopicCategory[];
  proficiency: string;
  durationMinutes: ConversationDuration;
}): Promise<MatchingState> {
  return apiRequest<MatchingState>("/matching/start", {
    method: "POST",
    body: JSON.stringify({
      interests: payload.interests,
      proficiency: payload.proficiency || "Intermediate (B1–B2)",
      duration_minutes: payload.durationMinutes,
    }),
  });
}

export function fetchMatchingStatus(): Promise<MatchingState> {
  return apiRequest<MatchingState>("/matching/status");
}

export function cancelPartnerMatching(): Promise<void> {
  return apiRequest<void>("/matching/cancel", { method: "POST" });
}

export function fetchMatchDetail(matchId: string): Promise<ActiveMatch> {
  return apiRequest<ActiveMatch>(`/matching/matches/${encodeURIComponent(matchId)}`);
}

export function endSpeakingMatch(matchId: string): Promise<ActiveMatch> {
  return apiRequest<ActiveMatch>(`/matching/matches/${encodeURIComponent(matchId)}/end`, {
    method: "POST",
  });
}

export function blockSpeakingUser(blockedUserId: number): Promise<void> {
  return apiRequest<void>("/matching/block", {
    method: "POST",
    body: JSON.stringify({ blocked_user_id: blockedUserId }),
  });
}

import { BACKEND_CAPABILITIES } from "./capabilities";
import { apiRequest } from "./client";

export type DailyPracticePoint = {
  day: string;
  minutes: number;
};

export type VocabularyEntry = {
  id: string;
  term: string;
  meaning: string;
  context: string;
  learnedAt: string;
};

export type FeedbackEntry = {
  id: string;
  sessionDate: string;
  topic: string;
  summary: string;
  focusArea: string;
};

export type RecentSessionEntry = {
  id: string;
  sessionType: string;
  partnerName: string;
  topic: string;
  category: string;
  dateLabel: string;
  durationMinutes: number;
};

export type ProgressSummary = {
  backendConnected: boolean;
  totalSessions: number;
  totalMinutes: number;
  currentStreakDays: number;
  topicsExplored: number;
  weeklyActivity: DailyPracticePoint[];
  recentSessions: RecentSessionEntry[];
  vocabulary: VocabularyEntry[];
  feedbackHistory: FeedbackEntry[];
};

type ApiProgressResponse = {
  backend_connected: boolean;
  total_sessions: number;
  total_minutes: number;
  current_streak_days: number;
  topics_explored: number;
  weekly_activity: { day: string; minutes: number }[];
  recent_sessions: {
    id: string;
    session_type: string;
    partner_name: string;
    topic: string;
    category: string;
    date_label: string;
    duration_minutes: number;
  }[];
};

const EMPTY_WEEKLY_ACTIVITY: DailyPracticePoint[] = [
  { day: "Mon", minutes: 0 },
  { day: "Tue", minutes: 0 },
  { day: "Wed", minutes: 0 },
  { day: "Thu", minutes: 0 },
  { day: "Fri", minutes: 0 },
  { day: "Sat", minutes: 0 },
  { day: "Sun", minutes: 0 },
];

export type SoloSessionResult = {
  id: number;
  topic_label: string;
  topic_category: string;
  duration_seconds: number;
  used_camera: boolean;
  used_mic: boolean;
  created_at: string;
};

export async function recordSoloSession(payload: {
  topicId: string;
  topicLabel: string;
  topicCategory: string;
  topicPrompt: string;
  durationSeconds: number;
  usedCamera: boolean;
  usedMic: boolean;
}): Promise<SoloSessionResult> {
  return apiRequest<SoloSessionResult>("/sessions/solo", {
    method: "POST",
    body: JSON.stringify({
      topic_id: payload.topicId,
      topic_label: payload.topicLabel,
      topic_category: payload.topicCategory,
      topic_prompt: payload.topicPrompt,
      duration_seconds: Math.max(1, Math.round(payload.durationSeconds)),
      used_camera: payload.usedCamera,
      used_mic: payload.usedMic,
    }),
  });
}

export async function fetchProgressSummary(): Promise<ProgressSummary> {
  if (!BACKEND_CAPABILITIES.progress) {
    return {
      backendConnected: false,
      totalSessions: 0,
      totalMinutes: 0,
      currentStreakDays: 0,
      topicsExplored: 0,
      weeklyActivity: EMPTY_WEEKLY_ACTIVITY,
      recentSessions: [],
      vocabulary: [],
      feedbackHistory: [],
    };
  }

  try {
    const data = await apiRequest<ApiProgressResponse>("/sessions/progress");
    return {
      backendConnected: data.backend_connected,
      totalSessions: data.total_sessions,
      totalMinutes: data.total_minutes,
      currentStreakDays: data.current_streak_days,
      topicsExplored: data.topics_explored,
      weeklyActivity: data.weekly_activity,
      recentSessions: data.recent_sessions.map((s) => ({
        id: s.id,
        sessionType: s.session_type,
        partnerName: s.partner_name,
        topic: s.topic,
        category: s.category,
        dateLabel: s.date_label,
        durationMinutes: s.duration_minutes,
      })),
      vocabulary: [],
      feedbackHistory: [],
    };
  } catch {
    return {
      backendConnected: false,
      totalSessions: 0,
      totalMinutes: 0,
      currentStreakDays: 0,
      topicsExplored: 0,
      weeklyActivity: EMPTY_WEEKLY_ACTIVITY,
      recentSessions: [],
      vocabulary: [],
      feedbackHistory: [],
    };
  }
}

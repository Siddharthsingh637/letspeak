import { apiRequest } from "./client";
import type { TopicCategory, TopicItem } from "./topics";

export type RoomParticipant = {
  user_id: number;
  full_name: string;
  role: "creator" | "member";
  status: "lobby" | "in_meeting" | "left";
  joined_at: string;
};

export type RoomTopic = {
  id: string;
  label: string;
  category: TopicCategory | string;
  prompt: string;
  starter_tip: string;
};

export type RoomDetail = {
  public_id: string;
  name: string;
  invite_token: string;
  creator_id: number;
  creator_name: string;
  is_creator: boolean;
  max_participants: number;
  status: "lobby" | "active" | "ended";
  participants: RoomParticipant[];
  selected_topic: RoomTopic | null;
  wheel_topics: RoomTopic[];
  wheel_spinning_until: string | null;
  created_at: string;
  started_at: string | null;
  ended_at: string | null;
};

export type RoomSummary = {
  public_id: string;
  name: string;
  invite_token: string;
  is_creator: boolean;
  status: "lobby" | "active" | "ended";
  participant_count: number;
  max_participants: number;
  created_at: string;
};

export type InvitePreview = {
  name: string;
  creator_name: string;
  participant_count: number;
  max_participants: number;
  status: string;
  already_member: boolean;
  can_join: boolean;
  room_public_id: string | null;
};

export type SpinWheelResponse = {
  wheel_topics: RoomTopic[];
  selected_topic: RoomTopic;
  spin_duration_ms: number;
  initiated_by_id: number;
  initiated_by_name: string;
};

export function toTopicItem(topic: RoomTopic): TopicItem {
  return {
    id: topic.id,
    label: topic.label,
    category: topic.category as TopicCategory,
    prompt: topic.prompt,
    starterTip: topic.starter_tip || "",
  };
}

export function createPracticeRoom(name: string): Promise<RoomDetail> {
  return apiRequest<RoomDetail>("/rooms", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
}

export function listPracticeRooms(): Promise<RoomSummary[]> {
  return apiRequest<RoomSummary[]>("/rooms");
}

export function previewRoomInvite(inviteToken: string): Promise<InvitePreview> {
  return apiRequest<InvitePreview>(`/rooms/invite/${encodeURIComponent(inviteToken)}`);
}

export function joinRoomByInvite(inviteToken: string): Promise<RoomDetail> {
  return apiRequest<RoomDetail>(`/rooms/invite/${encodeURIComponent(inviteToken)}/join`, {
    method: "POST",
  });
}

export function getPracticeRoom(publicId: string): Promise<RoomDetail> {
  return apiRequest<RoomDetail>(`/rooms/${encodeURIComponent(publicId)}`);
}

export function enterPracticeMeeting(publicId: string): Promise<RoomDetail> {
  return apiRequest<RoomDetail>(`/rooms/${encodeURIComponent(publicId)}/enter`, {
    method: "POST",
  });
}

export function startPracticeSession(publicId: string): Promise<RoomDetail> {
  return apiRequest<RoomDetail>(`/rooms/${encodeURIComponent(publicId)}/start`, {
    method: "POST",
  });
}

export function spinRoomWheel(
  publicId: string,
  categories?: TopicCategory[],
): Promise<SpinWheelResponse> {
  return apiRequest<SpinWheelResponse>(`/rooms/${encodeURIComponent(publicId)}/spin`, {
    method: "POST",
    body: JSON.stringify(categories ? { categories } : {}),
  });
}

export function leavePracticeRoom(publicId: string): Promise<void> {
  return apiRequest<void>(`/rooms/${encodeURIComponent(publicId)}/leave`, {
    method: "POST",
  });
}

export function endPracticeRoom(publicId: string): Promise<RoomDetail> {
  return apiRequest<RoomDetail>(`/rooms/${encodeURIComponent(publicId)}/end`, {
    method: "POST",
  });
}

import { apiRequest } from "./client";

export type ApiHealth = { status: "ok" };
export type AssistantStatus = { configured: boolean };

export function fetchApiHealth(): Promise<ApiHealth> {
  return apiRequest<ApiHealth>("/api/v1/health");
}

export function fetchAssistantStatus(): Promise<AssistantStatus> {
  return apiRequest<AssistantStatus>("/api/v1/assistant/status");
}

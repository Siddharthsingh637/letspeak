import { API_BASE_URL } from "@/lib/auth";

export const WS_BASE_URL = API_BASE_URL.replace(/^http/i, "ws");

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...init.headers,
      },
    });
  } catch {
    throw new ApiError(
      0,
      "Cannot reach the letspeak server right now. Make sure apps/api is running on port 8000.",
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    let message = "Something went wrong. Please try again.";
    if (data && typeof data === "object" && "detail" in data) {
      const detail = (data as { detail: unknown }).detail;
      if (typeof detail === "string") {
        message = detail;
      } else if (Array.isArray(detail) && detail[0] && typeof detail[0] === "object") {
        const msg = (detail[0] as { msg?: unknown }).msg;
        if (typeof msg === "string") message = msg;
      }
    }
    throw new ApiError(response.status, message);
  }

  return data as T;
}

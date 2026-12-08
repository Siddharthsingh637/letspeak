/**
 * Client for the Let'sSpeak auth API (FastAPI, apps/api).
 *
 * The session lives in an httpOnly cookie set by the API — this module never
 * sees or stores a token, and passwords are never persisted client-side.
 */

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

export type AuthUser = {
  id: number;
  full_name: string;
  email: string;
};

export type SignupInput = {
  full_name: string;
  email: string;
  password: string;
};

export type LoginInput = {
  email: string;
  password: string;
};

export class AuthError extends Error {
  readonly status: number;
  /** Per-field messages keyed by field name, when the API returned any. */
  readonly fieldErrors: Record<string, string>;

  constructor(
    status: number,
    message: string,
    fieldErrors: Record<string, string> = {},
  ) {
    super(message);
    this.name = "AuthError";
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

type FastApiDetailItem = { loc?: unknown; msg?: unknown };

function parseDetail(data: unknown): {
  message: string;
  fieldErrors: Record<string, string>;
} {
  const fallback = "Something went wrong. Please try again.";
  if (!data || typeof data !== "object" || !("detail" in data)) {
    return { message: fallback, fieldErrors: {} };
  }
  const detail = (data as { detail: unknown }).detail;
  if (typeof detail === "string") {
    return { message: detail, fieldErrors: {} };
  }
  if (Array.isArray(detail)) {
    const fieldErrors: Record<string, string> = {};
    const messages: string[] = [];
    for (const item of detail as FastApiDetailItem[]) {
      const msg = typeof item?.msg === "string" ? item.msg : "Invalid value.";
      messages.push(msg);
      const loc = Array.isArray(item?.loc) ? item.loc : [];
      const field = loc[loc.length - 1];
      if (typeof field === "string") fieldErrors[field] = msg;
    }
    return {
      message: messages[0] ?? fallback,
      fieldErrors,
    };
  }
  return { message: fallback, fieldErrors: {} };
}

export function friendlyValidationMessage(field: string, fallback: string): string {
  if (field === "password") return "Use at least 8 characters.";
  if (field === "email") return "Enter a valid email address.";
  if (field === "full_name") return "Please enter your full name.";
  return fallback;
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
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
    throw new AuthError(
      0,
      "Can't reach the Let'sSpeak server right now. Make sure the API is running (apps/api on port 8000), then try again.",
    );
  }

  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const { message, fieldErrors } = parseDetail(data);
    const mapped: Record<string, string> = {};
    for (const [field, msg] of Object.entries(fieldErrors)) {
      mapped[field] = friendlyValidationMessage(field, msg);
    }
    throw new AuthError(
      response.status,
      response.status === 422
        ? "Please check the highlighted fields and try again."
        : message,
      mapped,
    );
  }

  return data as T;
}

export function signup(input: SignupInput): Promise<AuthUser> {
  return request<AuthUser>("/auth/signup", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function login(input: LoginInput): Promise<AuthUser> {
  return request<AuthUser>("/auth/login", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function fetchMe(): Promise<AuthUser> {
  return request<AuthUser>("/auth/me", { method: "GET" });
}

export async function logout(): Promise<void> {
  await request<unknown>("/auth/logout", { method: "POST" });
}

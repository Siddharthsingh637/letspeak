/** Cookie-session auth client. Tokens remain in the browser's httpOnly cookie. */

import { ApiError, apiRequest } from "@/lib/api/client";
export { API_BASE_URL } from "@/lib/api/config";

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
  readonly fieldErrors: Record<string, string>;

  constructor(status: number, message: string, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.name = "AuthError";
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

export function friendlyValidationMessage(field: string, fallback: string): string {
  if (field === "password") return "Use at least 8 characters.";
  if (field === "email") return "Enter a valid email address.";
  if (field === "full_name") return "Please enter your full name.";
  return fallback;
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  try {
    return await apiRequest<T>(path, init);
  } catch (error) {
    if (error instanceof ApiError) {
      const fieldErrors = Object.fromEntries(
        Object.entries(error.fieldErrors).map(([field, message]) => [
          field,
          friendlyValidationMessage(field, message),
        ]),
      );
      throw new AuthError(
        error.status,
        error.status === 422
          ? "Please check the highlighted fields and try again."
          : error.message,
        fieldErrors,
      );
    }
    throw new AuthError(0, "Cannot reach the Let'sSpeak server right now. Please try again.");
  }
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

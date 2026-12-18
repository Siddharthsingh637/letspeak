/** Session & Auth.js client helpers. Backend API calls use server-minted short-lived JWTs. */

import { signOut } from "next-auth/react";
import { ApiError, apiRequest } from "@/lib/api/client";

export type AuthUser = {
  id: number;
  full_name: string;
  email: string;
  onboarding_completed: boolean;
};

export type AuthMethods = {
  email: string;
  has_password: boolean;
  providers: string[];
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

export async function fetchMe(): Promise<AuthUser> {
  try {
    return await apiRequest<AuthUser>("/auth/me", { method: "GET" });
  } catch (error) {
    if (error instanceof ApiError) {
      throw new AuthError(error.status, error.message, error.fieldErrors);
    }
    throw new AuthError(0, "Cannot reach the letspeak server right now. Please try again.");
  }
}

export async function fetchWsToken(): Promise<string> {
  const res = await fetch("/api/auth/ws-token", {
    method: "GET",
    credentials: "include",
    cache: "no-store",
  });
  if (!res.ok) {
    throw new AuthError(res.status, "Could not obtain a real-time session token.");
  }
  const data = (await res.json()) as { token?: unknown };
  if (typeof data.token !== "string" || !data.token) {
    throw new AuthError(500, "Invalid real-time session token response.");
  }
  return data.token;
}

export async function fetchAuthMethods(): Promise<AuthMethods> {
  try {
    return await apiRequest<AuthMethods>("/auth/methods", { method: "GET" });
  } catch (error) {
    if (error instanceof ApiError) {
      throw new AuthError(error.status, error.message, error.fieldErrors);
    }
    throw new AuthError(0, "Cannot reach the letspeak server right now. Please try again.");
  }
}

export async function updateAccountPassword(payload: {
  current_password?: string;
  new_password: string;
}): Promise<AuthMethods> {
  try {
    return await apiRequest<AuthMethods>("/auth/password", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  } catch (error) {
    if (error instanceof ApiError) {
      throw new AuthError(error.status, error.message, error.fieldErrors);
    }
    throw new AuthError(0, "Cannot reach the letspeak server right now. Please try again.");
  }
}

export async function logout(): Promise<void> {
  await Promise.allSettled([
    apiRequest<unknown>("/auth/logout", { method: "POST" }),
    signOut({ redirect: false }),
  ]);
}

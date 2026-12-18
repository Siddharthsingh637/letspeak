/** Auth.js v5 adapter backed by FastAPI's internal PostgreSQL auth bridge. */

import type { Adapter, AdapterAccount, AdapterUser } from "next-auth/adapters";
import { getServerApiBaseUrl } from "./backend";
import { signInternalAuthToken } from "./backend-token";

export type InternalUserRecord = {
  id: number;
  full_name: string;
  email: string;
  email_verified_at: string | null;
  avatar_url: string | null;
  onboarding_completed: boolean;
};

export type LetspeakAdapterUser = AdapterUser & {
  onboardingCompleted: boolean;
};

function toAdapterUser(record: InternalUserRecord): LetspeakAdapterUser {
  return {
    id: String(record.id),
    name: record.full_name,
    email: record.email,
    emailVerified: record.email_verified_at ? new Date(record.email_verified_at) : null,
    image: record.avatar_url,
    onboardingCompleted: Boolean(record.onboarding_completed),
  };
}

export class InternalAuthApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "InternalAuthApiError";
    this.status = status;
  }
}

export async function internalAuthFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const base = getServerApiBaseUrl();
  const target = new URL(path, base);
  const internalToken = await signInternalAuthToken();
  const res = await fetch(target, {
    ...init,
    cache: "no-store",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${internalToken}`,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const data = (await res.json().catch(() => null)) as { detail?: unknown } | null;
  if (!res.ok) {
    let message = "Authentication service error.";
    if (data && typeof data.detail === "string") {
      message = data.detail;
    } else if (
      data &&
      Array.isArray(data.detail) &&
      data.detail[0] &&
      typeof data.detail[0] === "object" &&
      "msg" in data.detail[0] &&
      typeof (data.detail[0] as { msg?: unknown }).msg === "string"
    ) {
      message = (data.detail[0] as { msg: string }).msg;
    }
    throw new InternalAuthApiError(res.status, message);
  }
  return data as T;
}

export async function signupWithPassword(payload: {
  fullName: string;
  email: string;
  password: string;
  clientIp?: string;
}): Promise<InternalUserRecord> {
  return internalAuthFetch<InternalUserRecord>("/internal/auth/signup", {
    method: "POST",
    body: JSON.stringify({
      full_name: payload.fullName,
      email: payload.email,
      password: payload.password,
      client_ip: payload.clientIp ?? "unknown",
    }),
  });
}

export async function verifyPasswordCredentials(payload: {
  email: string;
  password: string;
  clientIp?: string;
}): Promise<InternalUserRecord> {
  return internalAuthFetch<InternalUserRecord>("/internal/auth/credentials/verify", {
    method: "POST",
    body: JSON.stringify({
      email: payload.email,
      password: payload.password,
      client_ip: payload.clientIp ?? "unknown",
    }),
  });
}

export async function checkOAuthRateLimit(clientIp: string): Promise<"ok" | "rate_limited"> {
  try {
    await internalAuthFetch<void>("/internal/auth/oauth/rate-check", {
      method: "POST",
      body: JSON.stringify({ client_ip: clientIp }),
    });
    return "ok";
  } catch (err) {
    if (err instanceof InternalAuthApiError && err.status === 429) {
      return "rate_limited";
    }
    throw err;
  }
}

export async function resolveOAuthUser(payload: {
  provider: string;
  providerAccountId: string;
  email: string;
  emailVerified: boolean;
  fullName?: string | null;
  avatarUrl?: string | null;
  clientIp?: string;
}): Promise<InternalUserRecord> {
  return internalAuthFetch<InternalUserRecord>("/internal/auth/oauth/resolve", {
    method: "POST",
    body: JSON.stringify({
      provider: payload.provider,
      provider_account_id: payload.providerAccountId,
      email: payload.email,
      email_verified: payload.emailVerified,
      full_name: payload.fullName ?? null,
      avatar_url: payload.avatarUrl ?? null,
      client_ip: payload.clientIp ?? "unknown",
    }),
  });
}

export async function linkOAuthAccountExplicit(payload: {
  userId: number;
  provider: string;
  providerAccountId: string;
  email: string;
  emailVerified: boolean;
}): Promise<InternalUserRecord> {
  return internalAuthFetch<InternalUserRecord>("/internal/auth/oauth/link", {
    method: "POST",
    body: JSON.stringify({
      user_id: payload.userId,
      provider: payload.provider,
      provider_account_id: payload.providerAccountId,
      email: payload.email,
      email_verified: payload.emailVerified,
    }),
  });
}

export async function fetchInternalUserById(userId: number | string): Promise<InternalUserRecord | null> {
  if (!/^\d+$/.test(String(userId))) {
    return null;
  }
  try {
    return await internalAuthFetch<InternalUserRecord>(
      `/internal/auth/users/${encodeURIComponent(String(userId))}`,
    );
  } catch (err) {
    if (err instanceof InternalAuthApiError && err.status === 404) return null;
    throw err;
  }
}

export function createFastApiAuthAdapter(): Adapter {
  return {
    async createUser(): Promise<LetspeakAdapterUser> {
      throw new InternalAuthApiError(
        400,
        "Direct adapter user creation is disabled; use explicit signup or OAuth resolution.",
      );
    },

    async getUser(id: string): Promise<LetspeakAdapterUser | null> {
      const record = await fetchInternalUserById(id);
      return record ? toAdapterUser(record) : null;
    },

    async getUserByEmail(email: string): Promise<LetspeakAdapterUser | null> {
      try {
        const record = await internalAuthFetch<InternalUserRecord>(
          `/internal/auth/users/by-email?email=${encodeURIComponent(email)}`,
        );
        return toAdapterUser(record);
      } catch (err) {
        if (err instanceof InternalAuthApiError && err.status === 404) return null;
        throw err;
      }
    },

    async getUserByAccount({
      provider,
      providerAccountId,
    }: Pick<AdapterAccount, "provider" | "providerAccountId">): Promise<LetspeakAdapterUser | null> {
      try {
        const record = await internalAuthFetch<InternalUserRecord>(
          `/internal/auth/users/by-account?provider=${encodeURIComponent(provider)}&provider_account_id=${encodeURIComponent(providerAccountId)}`,
        );
        return toAdapterUser(record);
      } catch (err) {
        if (err instanceof InternalAuthApiError && err.status === 404) return null;
        throw err;
      }
    },

    async updateUser(
      user: Partial<AdapterUser> & Pick<AdapterUser, "id">,
    ): Promise<LetspeakAdapterUser> {
      const updated = await internalAuthFetch<InternalUserRecord>(
        `/internal/auth/users/${encodeURIComponent(user.id)}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            ...(user.name ? { full_name: user.name } : {}),
            ...(user.emailVerified
              ? { email_verified_at: user.emailVerified.toISOString() }
              : {}),
            ...(user.image ? { avatar_url: user.image } : {}),
          }),
        },
      );
      return toAdapterUser(updated);
    },

    async linkAccount(): Promise<void> {
      throw new InternalAuthApiError(
        409,
        "Account linking requires the explicit authenticated linking flow.",
      );
    },
  };
}

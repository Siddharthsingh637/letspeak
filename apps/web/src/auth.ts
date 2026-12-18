import NextAuth, { CredentialsSignin, type DefaultSession } from "next-auth";
import { decode } from "next-auth/jwt";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { cookies, headers } from "next/headers";
import { authConfig, getAuthSecret } from "@/auth.config";
import {
  createFastApiAuthAdapter,
  fetchInternalUserById,
  InternalAuthApiError,
  linkOAuthAccountExplicit,
  resolveOAuthUser,
  verifyPasswordCredentials,
} from "@/lib/server/auth-adapter";
import { LINK_INTENT_COOKIE, verifyLinkIntentToken } from "@/lib/server/backend-token";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      userId: number;
      onboardingCompleted: boolean;
    } & DefaultSession["user"];
  }

  interface User {
    onboardingCompleted?: boolean;
  }
}

class RateLimitedLoginError extends CredentialsSignin {
  override code = "rate_limit";
}

class GoogleAccountOnlyError extends CredentialsSignin {
  override code = "google_account_only";
}

class InvalidCredentialsError extends CredentialsSignin {
  override code = "invalid_credentials";
}

export async function getClientIpFromHeaders(): Promise<string> {
  try {
    const h = await headers();
    if (process.env.TRUST_PROXY_HEADERS === "true") {
      const isVercel = process.env.VERCEL === "1" || process.env.VERCEL === "true";
      if (isVercel) {
        const vercel = h.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
        if (vercel) return vercel;
      }
      const realIp = h.get("x-real-ip")?.trim();
      if (realIp) return realIp;
      const xffParts = h
        .get("x-forwarded-for")
        ?.split(",")
        .map((part) => part.trim())
        .filter(Boolean);
      const xff = xffParts?.at(-1);
      if (xff) return xff;
    }
  } catch {
    // Request headers may be unavailable outside a request context.
  }
  return "unknown";
}

async function getActiveSessionUserId(): Promise<number | null> {
  try {
    const secret = getAuthSecret();
    if (!secret) return null;
    const cookieStore = await cookies();
    const sessionCookie =
      cookieStore.get("__Secure-authjs.session-token") ??
      cookieStore.get("authjs.session-token");
    if (!sessionCookie?.value) return null;
    const decoded = await decode({
      token: sessionCookie.value,
      secret,
      salt: sessionCookie.name,
    });
    const rawUserId = decoded?.userId ?? decoded?.sub;
    const parsed = Number(rawUserId);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

const adapter = createFastApiAuthAdapter();

const googleConfigured = Boolean(
  process.env.AUTH_GOOGLE_ID?.trim() && process.env.AUTH_GOOGLE_SECRET?.trim(),
);

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter,
  providers: [
    Credentials({
      id: "credentials",
      name: "Email and password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const rawEmail = typeof credentials?.email === "string" ? credentials.email : "";
        const rawPassword = typeof credentials?.password === "string" ? credentials.password : "";
        const email = rawEmail.trim().toLowerCase();
        if (!email || !rawPassword) {
          throw new InvalidCredentialsError();
        }
        const clientIp = await getClientIpFromHeaders();
        try {
          const user = await verifyPasswordCredentials({
            email,
            password: rawPassword,
            clientIp,
          });
          return {
            id: String(user.id),
            name: user.full_name,
            email: user.email,
            image: user.avatar_url,
            onboardingCompleted: user.onboarding_completed,
          };
        } catch (err) {
          if (err instanceof InternalAuthApiError) {
            if (err.status === 429) throw new RateLimitedLoginError();
            if (err.status === 409) throw new GoogleAccountOnlyError();
            throw new InvalidCredentialsError();
          }
          throw err;
        }
      },
    }),
    ...(googleConfigured
      ? [
          Google({
            clientId: process.env.AUTH_GOOGLE_ID!,
            clientSecret: process.env.AUTH_GOOGLE_SECRET!,
            authorization: {
              params: {
                prompt: "select_account",
              },
            },
          }),
        ]
      : []),
  ],
  callbacks: {
    ...authConfig.callbacks,
    async signIn({ user, account, profile }) {
      if (account?.provider === "google") {
        const emailVerified = Boolean(
          profile && "email_verified" in profile && profile.email_verified === true,
        );
        const rawEmail =
          (typeof profile?.email === "string" ? profile.email : user.email) ?? "";
        const email = rawEmail.trim().toLowerCase();
        if (!emailVerified || !email || !account.providerAccountId) {
          return "/login?error=OAuthEmailUnverified";
        }

        const cookieStore = await cookies();
        const linkIntentRaw = cookieStore.get(LINK_INTENT_COOKIE)?.value;
        if (linkIntentRaw) {
          cookieStore.delete(LINK_INTENT_COOKIE);
          const intentUserId = await verifyLinkIntentToken(linkIntentRaw);
          const activeUserId = await getActiveSessionUserId();
          if (!intentUserId || !activeUserId || intentUserId !== activeUserId) {
            return `/dashboard/settings?tab=account&linkError=${encodeURIComponent(
              "Account linking session expired. Please try linking again from Settings.",
            )}`;
          }
          try {
            const linked = await linkOAuthAccountExplicit({
              userId: intentUserId,
              provider: "google",
              providerAccountId: account.providerAccountId,
              email,
              emailVerified: true,
            });
            user.id = String(linked.id);
            user.name = linked.full_name;
            user.email = linked.email;
            user.onboardingCompleted = linked.onboarding_completed;
            return true;
          } catch (err) {
            const message =
              err instanceof InternalAuthApiError
                ? err.message
                : "Could not link your Google account right now.";
            return `/dashboard/settings?tab=account&linkError=${encodeURIComponent(message)}`;
          }
        }

        const activeUserId = await getActiveSessionUserId();
        const clientIp = await getClientIpFromHeaders();
        try {
          const resolved = await resolveOAuthUser({
            provider: "google",
            providerAccountId: account.providerAccountId,
            email,
            emailVerified: true,
            fullName: typeof profile?.name === "string" ? profile.name : user.name,
            avatarUrl:
              profile && "picture" in profile && typeof profile.picture === "string"
                ? profile.picture
                : user.image,
            clientIp,
          });
          if (activeUserId && resolved.id !== activeUserId) {
            return "/login?error=OAuthAccountNotLinked";
          }
          user.id = String(resolved.id);
          user.name = resolved.full_name;
          user.email = resolved.email;
          user.onboardingCompleted = resolved.onboarding_completed;
          return true;
        } catch (err) {
          if (err instanceof InternalAuthApiError) {
            if (err.status === 409) return "/login?error=OAuthAccountConflict";
            if (err.status === 429) return "/login?error=RateLimit";
            if (err.status === 403) return "/login?error=OAuthEmailUnverified";
          }
          return "/login?error=OAuthCallbackError";
        }
      }

      return true;
    },

    async jwt({ token, user, trigger }) {
      if (user) {
        token.userId = Number(user.id);
        token.sub = String(user.id);
        token.name = user.name;
        token.email = user.email;
        token.onboardingCompleted = Boolean(user.onboardingCompleted);
      } else if (trigger === "update" && token.userId) {
        const refreshed = await fetchInternalUserById(Number(token.userId));
        if (refreshed) {
          token.name = refreshed.full_name;
          token.email = refreshed.email;
          token.onboardingCompleted = refreshed.onboarding_completed;
        }
      }
      return token;
    },
  },
});

export function isGoogleAuthEnabled(): boolean {
  return Boolean(
    process.env.AUTH_GOOGLE_ID?.trim() && process.env.AUTH_GOOGLE_SECRET?.trim(),
  );
}

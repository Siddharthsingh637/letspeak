import type { NextAuthConfig } from "next-auth";

const DEV_AUTH_SECRET = "letspeak-local-dev-auth-secret-change-in-production-0000";

export function getAuthSecret(): string | undefined {
  const configured = process.env.AUTH_SECRET?.trim();
  if (configured) return configured;
  if (process.env.NODE_ENV !== "production") return DEV_AUTH_SECRET;
  return undefined;
}

/** Edge-safe Auth.js config used by Next.js middleware (no DB/adapter/Node-only modules). */
export const authConfig: NextAuthConfig = {
  secret: getAuthSecret(),
  trustHost: true,
  session: {
    strategy: "jwt",
    maxAge: 7 * 24 * 60 * 60,
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  providers: [],
  callbacks: {
    async session({ session, token }) {
      if (session.user && token.userId) {
        session.user.id = String(token.userId);
        session.user.userId = Number(token.userId);
        session.user.name = typeof token.name === "string" ? token.name : session.user.name;
        session.user.email = typeof token.email === "string" ? token.email : session.user.email;
        session.user.onboardingCompleted = Boolean(token.onboardingCompleted);
      }
      return session;
    },

    async redirect({ url, baseUrl }) {
      if (url.startsWith("/") && !url.startsWith("//") && !url.includes("\\")) {
        return `${baseUrl}${url}`;
      }
      try {
        const parsed = new URL(url);
        if (parsed.origin === baseUrl) {
          return parsed.toString();
        }
      } catch {
        // Ignore malformed redirect URLs.
      }
      return `${baseUrl}/dashboard`;
    },
  },
};

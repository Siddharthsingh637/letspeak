import { NextRequest, NextResponse } from "next/server";
import { getClientIpFromHeaders, handlers } from "@/auth";
import { checkOAuthRateLimit } from "@/lib/server/auth-adapter";

async function enforceGoogleRateLimitIfApplicable(
  request: NextRequest,
): Promise<NextResponse | null> {
  const path = request.nextUrl.pathname;
  if (path.endsWith("/callback/google") || path.endsWith("/signin/google")) {
    const clientIp = await getClientIpFromHeaders();
    try {
      const status = await checkOAuthRateLimit(clientIp);
      if (status === "rate_limited") {
        return NextResponse.json(
          { detail: "Too many Google authentication attempts. Please wait before trying again." },
          { status: 429, headers: { "Retry-After": "900" } },
        );
      }
    } catch {
      // Allow Auth.js handler to surface upstream errors cleanly if backend is unreachable.
    }
  }
  return null;
}

export async function GET(request: NextRequest) {
  const blocked = await enforceGoogleRateLimitIfApplicable(request);
  if (blocked) return blocked;
  return handlers.GET(request);
}

export async function POST(request: NextRequest) {
  const blocked = await enforceGoogleRateLimitIfApplicable(request);
  if (blocked) return blocked;
  return handlers.POST(request);
}

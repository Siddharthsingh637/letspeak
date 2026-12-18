import { NextRequest, NextResponse } from "next/server";
import { auth, isGoogleAuthEnabled } from "@/auth";
import { LINK_INTENT_COOKIE, signLinkIntentToken } from "@/lib/server/backend-token";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest): Promise<NextResponse> {
  const session = await auth();
  const userId = session?.user?.userId;
  if (!userId) {
    return NextResponse.json(
      { detail: "You must be signed in before linking Google." },
      { status: 401 },
    );
  }
  if (!isGoogleAuthEnabled()) {
    return NextResponse.json(
      { detail: "Google sign-in is not configured on the server." },
      { status: 503 },
    );
  }

  const token = await signLinkIntentToken(userId);
  const response = NextResponse.json({ ok: true }, { headers: { "cache-control": "no-store" } });
  const isHttps =
    request.nextUrl.protocol === "https:" ||
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https";
  response.cookies.set(LINK_INTENT_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 300,
    secure: isHttps,
  });
  return response;
}

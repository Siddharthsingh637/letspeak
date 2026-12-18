import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { signBackendUserToken } from "@/lib/server/backend-token";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  const session = await auth();
  const userId = session?.user?.userId;
  if (!userId) {
    return NextResponse.json(
      { detail: "Not signed in or session expired." },
      { status: 401, headers: { "cache-control": "no-store" } },
    );
  }
  const token = await signBackendUserToken(userId, 90);
  return NextResponse.json(
    { token, expires_in: 90 },
    { headers: { "cache-control": "no-store" } },
  );
}

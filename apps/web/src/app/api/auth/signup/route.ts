import { NextRequest, NextResponse } from "next/server";
import { getClientIpFromHeaders } from "@/auth";
import { InternalAuthApiError, signupWithPassword } from "@/lib/server/auth-adapter";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ detail: "Invalid JSON payload." }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json({ detail: "Invalid signup request." }, { status: 400 });
  }

  const record = body as Record<string, unknown>;
  const fullName = typeof record.full_name === "string" ? record.full_name.trim() : "";
  const email = typeof record.email === "string" ? record.email.trim().toLowerCase() : "";
  const password = typeof record.password === "string" ? record.password : "";

  if (fullName.length < 2) {
    return NextResponse.json(
      { detail: "Please enter your full name (at least 2 characters)." },
      { status: 422 },
    );
  }
  if (!email) {
    return NextResponse.json({ detail: "Please enter your email address." }, { status: 422 });
  }
  if (password.length < 8) {
    return NextResponse.json(
      { detail: "Password must be at least 8 characters." },
      { status: 422 },
    );
  }

  const clientIp = await getClientIpFromHeaders();
  try {
    const created = await signupWithPassword({
      fullName,
      email,
      password,
      clientIp,
    });
    return NextResponse.json(
      {
        id: created.id,
        full_name: created.full_name,
        email: created.email,
        onboarding_completed: created.onboarding_completed,
      },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof InternalAuthApiError) {
      return NextResponse.json({ detail: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { detail: "Cannot reach the letspeak server right now. Please try again." },
      { status: 502 },
    );
  }
}

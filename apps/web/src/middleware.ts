import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/auth.config";

const { auth } = NextAuth(authConfig);

function safeNextPath(raw: string | null): string | null {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return null;
  return raw;
}

export default auth((req) => {
  const { pathname, search } = req.nextUrl;
  const isAuthenticated = Boolean(req.auth?.user?.userId);
  const onboardingCompleted = Boolean(req.auth?.user?.onboardingCompleted);

  const isDashboard = pathname === "/dashboard" || pathname.startsWith("/dashboard/");
  const isOnboarding = pathname === "/onboarding" || pathname.startsWith("/onboarding/");
  const isAuthPage = pathname === "/login" || pathname === "/signup";

  if ((isDashboard || isOnboarding) && !isAuthenticated) {
    const loginUrl = req.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = `?next=${encodeURIComponent(`${pathname}${search}`)}`;
    return NextResponse.redirect(loginUrl);
  }

  if (isDashboard && isAuthenticated && !onboardingCompleted) {
    const onboardingUrl = req.nextUrl.clone();
    onboardingUrl.pathname = "/onboarding";
    onboardingUrl.search = "";
    return NextResponse.redirect(onboardingUrl);
  }

  if (isOnboarding && isAuthenticated && onboardingCompleted) {
    const dashUrl = req.nextUrl.clone();
    dashUrl.pathname = "/dashboard";
    dashUrl.search = "";
    return NextResponse.redirect(dashUrl);
  }

  if (isAuthPage && isAuthenticated && !req.nextUrl.searchParams.get("error")) {
    const nextParam = safeNextPath(req.nextUrl.searchParams.get("next"));
    const target = onboardingCompleted ? (nextParam ?? "/dashboard") : "/onboarding";
    const destUrl = req.nextUrl.clone();
    destUrl.pathname = target.split("?")[0] || "/dashboard";
    destUrl.search = target.includes("?") ? target.slice(target.indexOf("?")) : "";
    return NextResponse.redirect(destUrl);
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    "/dashboard",
    "/dashboard/:path*",
    "/onboarding",
    "/onboarding/:path*",
    "/login",
    "/signup",
  ],
};

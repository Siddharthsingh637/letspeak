import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/auth";
import { BackendConfigError, buildBackendProxyUrl } from "@/lib/server/backend";
import { signBackendUserToken } from "@/lib/server/backend-token";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ path: string[] }>;
};

async function proxyRequest(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  const { path } = await context.params;

  let targetUrl: URL;
  try {
    targetUrl = buildBackendProxyUrl(path, request.nextUrl.search);
  } catch (error) {
    if (error instanceof BackendConfigError) {
      const isConfigIssue = error.message.includes("SERVER_API_KEY");
      return NextResponse.json(
        {
          detail: isConfigIssue
            ? "Server API configuration is invalid or missing."
            : error.message,
        },
        { status: isConfigIssue ? 503 : 400 },
      );
    }
    return NextResponse.json({ detail: "Invalid API request." }, { status: 400 });
  }

  const session = await auth();
  const forwardHeaders = new Headers();
  const accept = request.headers.get("accept");
  if (accept) forwardHeaders.set("accept", accept);
  const contentType = request.headers.get("content-type");
  if (contentType) forwardHeaders.set("content-type", contentType);
  if (process.env.TRUST_PROXY_HEADERS === "true") {
    const xff = request.headers.get("x-forwarded-for");
    if (xff) forwardHeaders.set("x-forwarded-for", xff);
    const realIp = request.headers.get("x-real-ip");
    if (realIp) forwardHeaders.set("x-real-ip", realIp);
    const isVercel = process.env.VERCEL === "1" || process.env.VERCEL === "true";
    if (isVercel) {
      const vercelIp = request.headers.get("x-vercel-forwarded-for");
      if (vercelIp) forwardHeaders.set("x-vercel-forwarded-for", vercelIp);
    }
  }
  if (session?.user?.userId) {
    const token = await signBackendUserToken(session.user.userId);
    forwardHeaders.set("authorization", `Bearer ${token}`);
  } else {
    const cookie = request.headers.get("cookie");
    if (cookie) forwardHeaders.set("cookie", cookie);
  }

  let body: ArrayBuffer | undefined;
  if (request.method !== "GET" && request.method !== "HEAD") {
    const rawBody = await request.arrayBuffer();
    if (rawBody.byteLength > 0) {
      body = rawBody;
    }
  }

  let upstream: Response;
  try {
    upstream = await fetch(targetUrl, {
      method: request.method,
      headers: forwardHeaders,
      body,
      cache: "no-store",
      redirect: "manual",
      signal: request.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return NextResponse.json({ detail: "The request was cancelled." }, { status: 499 });
    }
    return NextResponse.json(
      { detail: "Cannot reach the letspeak server right now. Please try again." },
      { status: 502 },
    );
  }

  const responseHeaders = new Headers();
  const upstreamType = upstream.headers.get("content-type");
  if (upstreamType) responseHeaders.set("content-type", upstreamType);
  const cacheControl = upstream.headers.get("cache-control");
  responseHeaders.set("cache-control", cacheControl ?? "no-store");

  for (const setCookie of upstream.headers.getSetCookie()) {
    responseHeaders.append("set-cookie", setCookie);
  }

  if (upstream.status === 204 || upstream.status === 205 || upstream.status === 304) {
    return new NextResponse(null, {
      status: upstream.status,
      headers: responseHeaders,
    });
  }

  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers: responseHeaders,
  });
}

export const GET = proxyRequest;
export const POST = proxyRequest;
export const PUT = proxyRequest;
export const PATCH = proxyRequest;
export const DELETE = proxyRequest;
export const OPTIONS = proxyRequest;

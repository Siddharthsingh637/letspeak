/** Server-only FastAPI origin lookup and URL builder. */

const ALLOWED_PROXY_ROOTS = new Set([
  "api",
  "auth",
  "health",
  "matching",
  "rooms",
  "sessions",
  "topics",
  "users",
]);

export class BackendConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BackendConfigError";
  }
}

export function getServerApiBaseUrl(): URL {
  if (typeof window !== "undefined") {
    throw new BackendConfigError("Server API configuration cannot be accessed in the browser.");
  }

  const configured = process.env.SERVER_API_KEY?.trim();
  const rawUrl =
    configured || (process.env.NODE_ENV !== "production" ? "http://localhost:8000" : "");

  if (!rawUrl) {
    throw new BackendConfigError("SERVER_API_KEY is not configured.");
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new BackendConfigError("SERVER_API_KEY must be a valid HTTP or HTTPS URL.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new BackendConfigError("SERVER_API_KEY must use http:// or https://.");
  }

  return new URL(parsed.origin);
}

export function buildBackendProxyUrl(segments: string[], search: string): URL {
  if (segments.length === 0) {
    throw new BackendConfigError("Missing target API path.");
  }

  const [rootSegment] = segments;
  if (!rootSegment || !ALLOWED_PROXY_ROOTS.has(rootSegment)) {
    throw new BackendConfigError("Target API path is not allowed.");
  }

  for (const segment of segments) {
    if (!segment || segment === "." || segment === ".." || segment.includes("/") || segment.includes("\\")) {
      throw new BackendConfigError("Invalid target API path segment.");
    }
  }

  const base = getServerApiBaseUrl();
  const encodedPath = segments.map((segment) => encodeURIComponent(segment)).join("/");
  const target = new URL(`/${encodedPath}${search}`, base);

  if (target.origin !== base.origin) {
    throw new BackendConfigError("Invalid target API origin.");
  }

  return target;
}

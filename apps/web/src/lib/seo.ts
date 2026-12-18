/** Canonical site URL and shared SEO metadata helpers. */

const FALLBACK_SITE_URL = "http://localhost:3000";

export function getSiteUrl(): URL {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.AUTH_URL?.trim() ||
    FALLBACK_SITE_URL;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return new URL(parsed.origin);
    }
  } catch {
    // Fall back to localhost when an invalid URL is provided in local environments.
  }
  return new URL(FALLBACK_SITE_URL);
}

export function getSiteOrigin(): string {
  return getSiteUrl().origin;
}

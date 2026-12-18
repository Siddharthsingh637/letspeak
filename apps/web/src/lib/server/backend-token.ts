/** Server-only HS256 JWT minting & verification for Next.js <-> FastAPI auth (WebCrypto). */

const DEV_FALLBACK_SIGNING_KEY = "letspeak-local-dev-signing-key-change-in-production-0000";

export const LINK_INTENT_COOKIE = "letspeak_link_intent";

export function getBackendSigningKey(): string {
  if (typeof window !== "undefined") {
    throw new Error("Backend token signing key cannot be accessed in the browser.");
  }
  const configured = process.env.BACKEND_TOKEN_SIGNING_KEY?.trim();
  if (configured) {
    if (process.env.NODE_ENV === "production" && configured.length < 32) {
      throw new Error("BACKEND_TOKEN_SIGNING_KEY must be at least 32 characters in production.");
    }
    return configured;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("BACKEND_TOKEN_SIGNING_KEY is required in production.");
  }
  return DEV_FALLBACK_SIGNING_KEY;
}

function getIssuer(): string {
  return process.env.BACKEND_TOKEN_ISSUER?.trim() || "letspeak";
}

function getAudience(): string {
  return process.env.BACKEND_TOKEN_AUDIENCE?.trim() || "letspeak-api";
}

function getExpireSeconds(): number {
  const parsed = Number.parseInt(process.env.BACKEND_TOKEN_EXPIRE_SECONDS ?? "300", 10);
  if (!Number.isFinite(parsed)) return 300;
  return Math.max(30, Math.min(parsed, 900));
}

function base64UrlEncodeBytes(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlDecodeBytes(segment: string): Uint8Array {
  const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padding = "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(normalized + padding);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function base64UrlEncodeJson(obj: Record<string, unknown>): string {
  const encoded = new TextEncoder().encode(JSON.stringify(obj));
  return base64UrlEncodeBytes(encoded);
}

async function importHmacKey(usage: KeyUsage): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  return globalThis.crypto.subtle.importKey(
    "raw",
    encoder.encode(getBackendSigningKey()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    [usage],
  );
}

async function signHs256Jwt(payload: Record<string, unknown>): Promise<string> {
  const headerSegment = base64UrlEncodeJson({ alg: "HS256", typ: "JWT" });
  const payloadSegment = base64UrlEncodeJson(payload);
  const signingInput = `${headerSegment}.${payloadSegment}`;
  const key = await importHmacKey("sign");
  const sigBuffer = await globalThis.crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(signingInput),
  );
  return `${signingInput}.${base64UrlEncodeBytes(new Uint8Array(sigBuffer))}`;
}

export async function signBackendUserToken(
  userId: number | string,
  expiresInSeconds?: number,
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const ttl = expiresInSeconds ?? getExpireSeconds();
  return signHs256Jwt({
    sub: String(userId),
    iss: getIssuer(),
    aud: getAudience(),
    iat: now,
    exp: now + Math.max(30, Math.min(ttl, 900)),
  });
}

export async function signInternalAuthToken(): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return signHs256Jwt({
    sub: "nextjs-auth",
    iss: getIssuer(),
    aud: "letspeak-internal-auth",
    scope: "internal_auth",
    iat: now,
    exp: now + 60,
  });
}

export async function signLinkIntentToken(userId: number): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return signHs256Jwt({
    sub: String(userId),
    iss: getIssuer(),
    aud: "letspeak-link-intent",
    scope: "link_google",
    iat: now,
    exp: now + 300,
  });
}

export async function verifyLinkIntentToken(token: string): Promise<number | null> {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [headerSeg, payloadSeg, sigSeg] = parts;
  if (!headerSeg || !payloadSeg || !sigSeg) return null;

  try {
    const key = await importHmacKey("verify");
    const sigBytes = base64UrlDecodeBytes(sigSeg);
    const valid = await globalThis.crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes as BufferSource,
      new TextEncoder().encode(`${headerSeg}.${payloadSeg}`),
    );
    if (!valid) return null;

    const payloadJson = new TextDecoder().decode(base64UrlDecodeBytes(payloadSeg));
    const payload = JSON.parse(payloadJson) as Record<string, unknown>;
    const now = Math.floor(Date.now() / 1000);
    if (
      payload.iss !== getIssuer() ||
      payload.aud !== "letspeak-link-intent" ||
      payload.scope !== "link_google" ||
      typeof payload.exp !== "number" ||
      payload.exp <= now ||
      typeof payload.sub !== "string"
    ) {
      return null;
    }
    const parsedUserId = Number.parseInt(payload.sub, 10);
    return Number.isFinite(parsedUserId) && parsedUserId > 0 ? parsedUserId : null;
  } catch {
    return null;
  }
}

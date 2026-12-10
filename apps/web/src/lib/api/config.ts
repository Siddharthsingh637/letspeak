/** Public API origin shared by HTTP, auth, and WebSocket clients. */
export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL ??
  process.env.NEXT_PUBLIC_API_BASE_URL ??
  "http://localhost:8000"
).replace(/\/$/, "");

export const WS_BASE_URL = API_BASE_URL.replace(/^http/i, "ws");

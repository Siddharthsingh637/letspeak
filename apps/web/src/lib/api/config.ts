/** Public WebSocket origin for real-time matching and WebRTC signaling. */
export const WS_BASE_URL = (
  process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:8000"
)
  .replace(/\/$/, "")
  .replace(/^http/i, "ws");

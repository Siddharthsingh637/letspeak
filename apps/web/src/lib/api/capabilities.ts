/**
 * Explicit backend capability registry for letspeak.
 *
 * Endpoints implemented in apps/api are marked true. Features without
 * backend support yet (AI chat, Solo AI audio/video feedback, partner DMs)
 * stay false so the UI displays honest unavailable states.
 */

export const BACKEND_CAPABILITIES = {
  auth: true,
  topics: true,
  rooms: true,
  solo: true,
  matching: true,
  progress: true,
  aiFeedback: false,
  assistant: false,
  messages: false,
  profileUpdate: false,
} as const;

export class ServiceUnavailableError extends Error {
  readonly feature: keyof typeof BACKEND_CAPABILITIES;

  constructor(feature: keyof typeof BACKEND_CAPABILITIES, message: string) {
    super(message);
    this.name = "ServiceUnavailableError";
    this.feature = feature;
  }
}

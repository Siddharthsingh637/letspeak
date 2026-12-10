/**
 * Explicit backend capability registry for letspeak.
 *
 * Endpoints implemented in apps/api are marked true. Assistant provider
 * availability is fetched separately because its runtime credentials are optional.
 * Audio feedback and partner direct messages remain unavailable.
 */

export const BACKEND_CAPABILITIES = {
  auth: true,
  topics: true,
  rooms: true,
  solo: true,
  matching: true,
  progress: true,
  aiFeedback: false,
  assistant: true,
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

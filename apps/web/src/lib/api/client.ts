export { WS_BASE_URL } from "./config";

const API_PROXY_PREFIX = "/api/proxy";

export class ApiError extends Error {
  readonly status: number;
  readonly fieldErrors: Record<string, string>;

  constructor(status: number, message: string, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  timeoutMs = 15_000,
): Promise<T> {
  const timeoutController = new AbortController();
  const timeout = setTimeout(() => timeoutController.abort(), timeoutMs);
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  try {
    const response = await fetch(`${API_PROXY_PREFIX}${normalizedPath}`, {
      ...init,
      signal: init.signal
        ? AbortSignal.any([init.signal, timeoutController.signal])
        : timeoutController.signal,
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...init.headers,
      },
    });
    if (response.status === 204) return undefined as T;

    const data: unknown = await response.json().catch((error: unknown) => {
      if (timeoutController.signal.aborted || init.signal?.aborted) throw error;
      return null;
    });
    if (!response.ok) {
      let message = "Something went wrong. Please try again.";
      const fieldErrors: Record<string, string> = {};
      if (data && typeof data === "object" && "detail" in data) {
        const detail = (data as { detail: unknown }).detail;
        if (typeof detail === "string") {
          message = detail;
        } else if (Array.isArray(detail) && detail[0] && typeof detail[0] === "object") {
          const errors = detail as Array<{ loc?: unknown; msg?: unknown }>;
          for (const item of errors) {
            if (typeof item.msg !== "string") continue;
            if (message === "Something went wrong. Please try again.") message = item.msg;
            const location = Array.isArray(item.loc) ? item.loc : [];
            const field = location[location.length - 1];
            if (typeof field === "string") fieldErrors[field] = item.msg;
          }
        }
      }
      throw new ApiError(response.status, message, fieldErrors);
    }

    return data as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (timeoutController.signal.aborted && !init.signal?.aborted) {
      throw new ApiError(408, "The request took too long. Please try again.");
    }
    throw new ApiError(
      0,
      error instanceof Error && error.name === "AbortError"
        ? "The request was cancelled. Please try again."
        : "Cannot reach the letspeak server right now. Please try again.",
    );
  } finally {
    clearTimeout(timeout);
  }
}

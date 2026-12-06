import axios from "axios";

/**
 * The server's own explanation of a failed request (merchant-service answers with fixed messages and, for
 * validation, per-field messages). Never invents success; falls back to the status when there is no text.
 */
export function serverMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const body = error.response?.data as { message?: unknown; data?: unknown } | undefined;
    const fields =
      body?.data && typeof body.data === "object"
        ? Object.values(body.data as Record<string, unknown>).filter((v): v is string => typeof v === "string")
        : [];
    if (fields.length) return fields.join(" ");
    if (typeof body?.message === "string" && body.message.trim()) return body.message;
    if (!error.response) return "The server could not be reached. Check your connection and try again.";
    return `The request failed (${error.response.status}). Please try again.`;
  }
  return error instanceof Error && error.message ? error.message : "The request failed. Please try again.";
}

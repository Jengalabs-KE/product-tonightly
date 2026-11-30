import type { ApiCallError } from "@tonightly/contracts";

/** Brand copy for errors (brand/BRAND.md, "Errors": own it, say what happens next). */
export const OFFLINE = "We can't reach the internet. Check your connection and try again.";
export const BROKE = "That didn't work on our side. Try again in a moment.";

/**
 * An error from the contracts client. Checked by shape, not `instanceof`, so this file does not
 * pull the API client (and its schemas) into the first screen.
 */
export function isApiError(e: unknown): e is ApiCallError {
  return e instanceof Error && e.name === "ApiCallError" && typeof (e as { status?: unknown }).status === "number";
}

/** A message that is safe and useful to show. API messages are written to be shown as they are. */
export function errorText(e: unknown): string {
  if (isApiError(e)) {
    if (e.code === "network") return OFFLINE;
    if (e.code === "rate_limited") {
      const s = e.retryAfterSeconds;
      if (s && s > 0) return `Too many tries. Try again in ${s < 90 ? `${s} seconds` : `${Math.ceil(s / 60)} minutes`}.`;
      return "Too many tries. Wait a little and try again.";
    }
    if (e.code === "internal" || e.code === "unavailable" || e.status >= 500) return BROKE;
    return e.message || BROKE;
  }
  if (e instanceof TypeError) return OFFLINE; // a chunk that could not load on a dropped connection
  return BROKE;
}

export function errorCode(e: unknown): string | null {
  return isApiError(e) ? e.code : null;
}

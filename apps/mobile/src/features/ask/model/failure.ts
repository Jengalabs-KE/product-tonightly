/**
 * Why an Ask did not get an answer, in the three ways the screen shows it:
 * - offline: the phone could not reach Tilly at all.
 * - capped: the server said "too many" (HTTP 429). The daily cap itself arrives as a normal
 *   `rate_limited` answer; this is the per-minute limit on top of it.
 * - error: anything else (a 5xx, a refused request, a stream that said `error`, a cut stream).
 *
 * The live client throws `ApiCallError`, the same error the shared typed client throws, so
 * `classify` reads both the same way.
 */
import { ApiCallError } from "@tonightly/contracts";
import { messageFor } from "@/src/shell/api";

export type FailureKind = "offline" | "capped" | "error";
export interface Failure {
  kind: FailureKind;
  message: string;
}

export const FAILURE_COPY = {
  offline: "We can't reach Tilly right now. Check your connection and try again.",
  error: "That didn't work on our side. Try again in a moment.",
  cut: "Tilly stopped before answering. Try again in a moment.",
  slow: "Tilly took too long. Try again, or search our places instead.",
  voice: "Voice is coming soon. Type your Ask for now.",
} as const;

/** A network failure from a `fetch` that is not an `ApiCallError` yet (the browser says "Failed to fetch"). */
const NETWORK_WORDS = /network|fetch|offline|internet|resolve host|connect|socket|timed? ?out/i;

export function classify(e: unknown, offline = false): Failure {
  if (e instanceof ApiCallError) {
    if (e.code === "network" || e.status === 0) return { kind: "offline", message: FAILURE_COPY.offline };
    if (e.status === 429 || e.code === "rate_limited") {
      // "Too many tries. Try again in 20 seconds." (or "in a little while" when the server gave no time).
      return { kind: "capped", message: messageFor(e) };
    }
    return { kind: "error", message: FAILURE_COPY.error };
  }
  if (offline || (e instanceof Error && NETWORK_WORDS.test(e.message))) return { kind: "offline", message: FAILURE_COPY.offline };
  return { kind: "error", message: FAILURE_COPY.error };
}

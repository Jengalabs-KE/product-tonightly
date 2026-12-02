/**
 * What went wrong with an Ask, as the screen shows it. Each reason has its own state in the turn:
 * offline (no internet), limited (a cap or the burst limit said wait), error (anything else).
 */
import { COPY } from "./port";

export type FailReason = "offline" | "limited" | "error" | "slow" | "cut";

export const FAIL_COPY = {
  offline: "We can't reach Tilly right now. Check your connection and try again.",
  error: "That didn't work on our side. Try again in a moment.",
  slow: "Tilly took too long. Try again, or search our places instead.",
  cut: "Tilly stopped before answering. Try again in a moment.",
} as const;

/** The Ask route said no (status 4xx or 5xx), or never answered (status 0: no connection). */
export class AskHttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = "AskHttpError";
  }
}

/** Server messages are plain English for 4xx only; a 5xx or a stack trace is never shown. */
function plainMessage(e: AskHttpError): string | null {
  if (e.status < 400 || e.status >= 500) return null;
  return /^HTTP \d+$/.test(e.message) ? null : e.message;
}

export function failureOf(e: unknown, offline: boolean): { reason: FailReason; message: string } {
  if (offline) return { reason: "offline", message: FAIL_COPY.offline };
  if (e instanceof AskHttpError) {
    if (e.status === 0) return { reason: "offline", message: FAIL_COPY.offline };
    if (e.status === 429) return { reason: "limited", message: plainMessage(e) ?? COPY.rateLimited };
    const msg = plainMessage(e);
    if (msg) return { reason: "error", message: msg };
    return { reason: "error", message: FAIL_COPY.error };
  }
  if (e instanceof Error && /network|fetch|offline|internet|resolve host|connect/i.test(e.message)) return { reason: "offline", message: FAIL_COPY.offline };
  return { reason: "error", message: FAIL_COPY.error };
}

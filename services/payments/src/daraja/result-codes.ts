/**
 * Daraja STK result codes mapped to our plain reasons (rule D7).
 *
 * Taken from the public Daraja documentation and developer notes as of
 * Nov 2026. Rule D7 says to map them against the current documentation at
 * build time: re-check this table when the sandbox login exists.
 */

import type { FailureReason } from "../provider.js";

export const RESULT_CODES: Readonly<Record<string, FailureReason>> = Object.freeze({
  "1": "insufficient_funds",
  "1032": "cancelled_by_user",
  "2001": "wrong_pin",
  "1037": "unreachable",
  "1019": "timed_out",
  "1001": "in_progress_elsewhere",
  "1025": "provider_error",
  "9999": "provider_error",
});

/** Status query error code meaning "still processing". */
export const STILL_PROCESSING = "500.001.1001";

/** True when the code is one this table knows (including "0", paid). */
export function isKnownResultCode(code: string | number): boolean {
  const key = String(code).trim();
  return key === "0" || Object.prototype.hasOwnProperty.call(RESULT_CODES, key);
}

export function mapResultCode(code: string | number): { status: "succeeded" } | { status: "failed"; reason: FailureReason } {
  const key = String(code).trim();
  if (key === "0") return { status: "succeeded" };
  return { status: "failed", reason: RESULT_CODES[key] ?? "provider_error" };
}

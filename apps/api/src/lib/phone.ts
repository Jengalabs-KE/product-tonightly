import { cleanPhoneText, normalisePhone } from "@tonightly/contracts";
import { bad } from "./errors";

/**
 * Turns what a person typed into E.164, by the one reader in `@tonightly/contracts` (07XX, 01XX,
 * 7XX, 2547XX, +2547XX and 00 forms all become +2547XX...). It throws the two messages the
 * sign-in screen shows.
 */
export function toE164(input: string, defaultCountryCode = "254"): string {
  const e164 = normalisePhone(input, defaultCountryCode);
  if (e164) return e164;
  // A number that starts like none we can place (no +, no 0, no 254, not a bare 7 or 1): ask for the country code.
  if (!/^\+|^(?:0|254|7|1)/.test(cleanPhoneText(input))) throw bad("Enter the number with its country code, for example +254 7XX XXX XXX.");
  throw bad("That phone number doesn't look right.");
}

/** The reserved fixture range (+254 000 ...): no operator holds it, so it can never reach a person. */
export function isFakePhone(e164: string): boolean {
  return /^\+254000\d{6}$/.test(e164);
}

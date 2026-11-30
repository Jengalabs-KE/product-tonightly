import { bad } from "./errors";

/**
 * Turns what a person typed into E.164. Kenya is the default country: 07XX XXX XXX,
 * 01XX XXX XXX and 2547... all become +2547.... Other countries must start with +.
 */
export function toE164(input: string, defaultCountryCode = "254"): string {
  const raw = input.trim();
  const plus = raw.startsWith("+");
  const digits = raw.replace(/\D/g, "");
  let e164: string;
  if (plus) e164 = `+${digits}`;
  else if (digits.startsWith(defaultCountryCode)) e164 = `+${digits}`;
  else if (digits.startsWith("0") && digits.length === 10) e164 = `+${defaultCountryCode}${digits.slice(1)}`;
  else throw bad("Enter the number with its country code, for example +254 7XX XXX XXX.");
  if (!/^\+[1-9]\d{7,14}$/.test(e164)) throw bad("That phone number doesn't look right.");
  return e164;
}

/** The reserved fixture range (+254 000 ...): no operator holds it, so it can never reach a person. */
export function isFakePhone(e164: string): boolean {
  return /^\+254000\d{6}$/.test(e164);
}

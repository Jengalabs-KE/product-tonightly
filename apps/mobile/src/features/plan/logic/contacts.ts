/**
 * Contacts on the phone (docs/product/12, C-CON): each number is turned into E.164 and scrambled
 * (SHA-256) on the phone before anything leaves it. Names never leave the phone. The server keeps
 * only the matches; unmatched hashes are dropped at once.
 */

import { normalisePhone } from "@tonightly/contracts";

/**
 * "0712 345 678" → "+254712345678". Null when it is not a phone number we can read. The same
 * reader as sign-in and M-Pesa (`@tonightly/contracts`), so a contact hashes to the same number
 * the server holds for that person.
 */
export function toE164(raw: string, countryCode = "254"): string | null {
  return normalisePhone(raw, countryCode);
}

export interface Hasher {
  sha256Hex(text: string): Promise<string>;
}

/** Unique hashes of every readable number. Order and duplicates do not leak. */
export async function hashNumbers(numbers: readonly string[], hasher: Hasher, countryCode = "254"): Promise<string[]> {
  const e164 = new Set<string>();
  for (const n of numbers) {
    const v = toE164(n, countryCode);
    if (v) e164.add(v);
  }
  const out = await Promise.all([...e164].map((n) => hasher.sha256Hex(n)));
  return [...new Set(out)].sort();
}

/** The most numbers sent in one go; larger books go in batches. */
export const MATCH_BATCH = 500;

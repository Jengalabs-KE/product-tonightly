/**
 * Contacts on the phone (docs/product/12, C-CON): each number is turned into E.164 and scrambled
 * (SHA-256) on the phone before anything leaves it. Names never leave the phone. The server keeps
 * only the matches; unmatched hashes are dropped at once.
 */

/** "0712 345 678" → "+254712345678". Null when it is not a phone number we can read. */
export function toE164(raw: string, countryCode = "254"): string | null {
  const s = raw.replace(/[\s().-]/g, "");
  if (!/^\+?\d{7,15}$/.test(s)) return null;
  if (s.startsWith("+")) return s;
  if (s.startsWith("00")) return `+${s.slice(2)}`;
  if (s.startsWith(countryCode) && s.length >= countryCode.length + 8) return `+${s}`;
  if (s.startsWith("0")) return `+${countryCode}${s.slice(1)}`;
  return null;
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

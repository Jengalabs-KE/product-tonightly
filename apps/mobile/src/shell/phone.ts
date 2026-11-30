/**
 * Phone numbers as people type them in Kenya ("0712 345 678", "712345678", "+254 712 345 678")
 * turned into the international form the API expects. Kenya first (plan/01 6.1: codes go only to
 * the countries in SMS_COUNTRIES); a number typed with its own "+" country code is kept as typed.
 */
export const DEFAULT_COUNTRY = "254";

export function normalisePhone(input: string, country = DEFAULT_COUNTRY): string | null {
  const trimmed = input.trim();
  if (!/^\+?[0-9 ()-]+$/.test(trimmed)) return null;
  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+")) return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  if (digits.startsWith(country) && digits.length === country.length + 9) return `+${digits}`;
  if (digits.startsWith("0") && digits.length === 10) return `+${country}${digits.slice(1)}`;
  if (digits.length === 9) return `+${country}${digits}`;
  return null;
}

/** "+254712345678" → "+254 712 345 678", for showing back to the person. */
export function formatPhone(e164: string): string {
  const m = /^\+254(\d{3})(\d{3})(\d{3})$/.exec(e164);
  return m ? `+254 ${m[1]} ${m[2]} ${m[3]}` : e164;
}

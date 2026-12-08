/**
 * The one phone-number reader (plan/17 T49). Sign-in, contact matching and the M-Pesa number
 * fields all call this, so the same typing gives the same number everywhere.
 *
 * It turns what a person typed into E.164 ("+254712345678"), or null when it is not a number.
 * Kenya is the default country. It does not know operator prefixes: Safaricom adds new ones
 * (0118, 0119, 0140 to 0143, 0180 to 0182 so far), so a number is judged by its shape, never by
 * who runs it. The reserved fixture range (+254 000 ...) therefore works like any other number.
 *
 * Read:
 *   0712 345 678, 0112 345 678   leading 0, 10 digits
 *   712345678, 112345678         9 digits starting 7 or 1 (the 0 left off)
 *   254712345678, +254 712 345 678, +254 (0) 712 345 678 style extra 0 (dropped)
 *   00 44 20 7946 0000           00 then a country code
 *   +44 20 7946 0000             any other country, with its +
 * Spaces, dashes, dots and brackets may sit between the digits. Letters give null.
 */
export const DEFAULT_COUNTRY = "254";

/** Kenya's national number (after the country code) is nine digits. */
const KENYA_NATIONAL_DIGITS = 9;

/** A bare nine digits is read as Kenyan only if it starts 7 or 1, or is in the reserved fixture range. */
const KENYA_BARE = /^(?:[71]\d{8}|000\d{6})$/;

/** E.164 allows 15 digits in all; below 8 is not a number anyone can ring. */
const MIN_DIGITS = 8;
const MAX_DIGITS = 15;

/**
 * What a phone pastes: invisible format marks (direction marks, zero-width space) are dropped,
 * every kind of space or tab becomes a plain space, and full-width digits become plain digits.
 * Exported so a caller that must look at the text itself (the "+" check) sees the same text.
 */
export function cleanPhoneText(input: string): string {
  return input.replace(/\p{Cf}/gu, "").replace(/\s/gu, " ").normalize("NFKC").trim();
}

export function normalisePhone(input: string, country: string = DEFAULT_COUNTRY): string | null {
  const text = cleanPhoneText(input);
  if (!/^\+?[0-9 ().-]+$/.test(text)) return null;
  const digits = text.replace(/\D/g, "");
  if (digits.length === 0) return null;
  if (text.startsWith("+")) return international(digits);

  const kenya = country === DEFAULT_COUNTRY;
  // "0" then the national number. For Kenya that is exactly 10 digits; checked before the "00"
  // form because the reserved fixture range ("0000 100 002") also starts 00.
  // A 10-digit "00..." is Kenyan only in the reserved "0000..." fixture range; otherwise it is the "00" form.
  const kenyaZero = digits.length === KENYA_NATIONAL_DIGITS + 1 && (!digits.startsWith("00") || digits.startsWith("0000"));
  if (digits.startsWith("0") && (kenya ? kenyaZero :!digits.startsWith("00") && digits.length >= MIN_DIGITS && digits.length <= MAX_DIGITS)) {
    return `+${country}${digits.slice(1)}`;
  }
  if (digits.startsWith(country)) return international(digits);
  // The national number itself. Before the "00" form: the fixture range "000 100 002" starts 00 too.
  if (kenya ? KENYA_BARE.test(digits) : digits.length >= MIN_DIGITS - 1 && digits.length <= MAX_DIGITS - country.length && !digits.startsWith("0")) {
    return `+${country}${digits}`;
  }
  if (digits.startsWith("00")) return international(digits.slice(2));
  return null;
}

/** `digits` is the number with its country code and no "+": checks it and drops a stray trunk 0. */
function international(digits: string): string | null {
  if (!/^[1-9]/.test(digits)) return null;
  if (digits.startsWith(DEFAULT_COUNTRY)) {
    const national = digits.slice(DEFAULT_COUNTRY.length);
    // "+254 0712 ..." and "254 0712 ...": people keep the 0 they were taught; the number is the same without it.
    if (national.length === KENYA_NATIONAL_DIGITS + 1 && national.startsWith("0")) return `+${DEFAULT_COUNTRY}${national.slice(1)}`;
    return national.length === KENYA_NATIONAL_DIGITS ? `+${digits}` : null;
  }
  return digits.length >= MIN_DIGITS && digits.length <= MAX_DIGITS ? `+${digits}` : null;
}

/** "+254712345678" → "+254 712 345 678", for showing a number back to the person. */
export function formatPhone(e164: string): string {
  const m = /^\+254(\d{3})(\d{3})(\d{3})$/.exec(e164);
  return m ? `+254 ${m[1]} ${m[2]} ${m[3]}` : e164;
}

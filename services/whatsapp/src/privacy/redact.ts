/**
 * Removes phone numbers from free text before it is logged or passed on
 * (for example a poster caption sent to the discovery queue).
 * Matches runs of 9 or more digits, allowing spaces, dashes, dots and a leading +.
 */
const PHONE_LIKE = /\+?\d[\d\s.\-()]{7,}\d/g;

export function redact(text: string): string {
  return text.replace(PHONE_LIKE, (match) => {
    const digits = match.replace(/\D/g, '');
    return digits.length >= 9 ? '[phone]' : match;
  });
}

/** Keeps only the digits of a WhatsApp id or phone number ("+254 700..." -> "254700..."). */
export function normalisePhone(input: string): string {
  return input.replace(/\D/g, '');
}

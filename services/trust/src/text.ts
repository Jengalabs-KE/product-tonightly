/**
 * Text checks for Takes, comments, venue replies and custom tags.
 *
 * - Phone numbers are the one "clear case" that is hidden automatically until a person checks it
 *   (docs/product/06, Moderation; plan/03 section 3: `content.hidePending` for phone numbers only).
 * - Email addresses are flagged for a person, not hidden.
 * - Offers in return for a review, and copied text, are flagged for a person.
 *
 * Nothing here deletes anything. It finds; people decide.
 */

const CANDIDATE = /\+?\d[\d\s().\-/]{6,24}\d/g;

/** A run of digits that is a phone number: Kenyan mobile or landline, or any +country number. */
function looksLikePhone(raw: string): boolean {
  const digits = raw.replace(/\D/g, "");
  if (raw.trim().startsWith("+")) return digits.length >= 9 && digits.length <= 15;
  // Too many separators between digits reads as a list of numbers, not one number.
  const groups = raw.split(/[\s().\-/]+/).filter(Boolean);
  if (groups.length > 5) return false;
  if (/^254[17]\d{8}$/.test(digits)) return true; // 2547XXXXXXXX, 2541XXXXXXXX
  if (/^0[17]\d{8}$/.test(digits)) return true; // 07XXXXXXXX, 01XXXXXXXX
  if (/^0(?:20|[4-6]\d)\d{7}$/.test(digits)) return true; // landlines: 020 XXXXXXX, 04X, 05X, 06X
  if (/^[17]\d{8}$/.test(digits) && groups.length >= 2) return true; // 712 345 678 (no leading 0)
  return false;
}

/**
 * The text with the usual ways of hiding a number undone: letters that look like digits next to
 * digits ("o712", "07l2") and digits spaced one by one ("0 7 1 2 3 4 5 6 7 8").
 */
function unmask(text: string): string {
  return text
    .replace(/(?<=\d[\s.-]?)[oO]|[oO](?=[\s.-]?\d)/g, "0")
    .replace(/(?<=\d[\s.-]?)[lI|]|[lI|](?=[\s.-]?\d)/g, "1")
    .replace(/(?<!\d)\d(?:[ .-]\d(?!\d)){8,13}/g, (m) => m.replace(/[ .-]/g, ""));
}

/** Phone numbers in a text: as written, or as found once a hidden number is unmasked. */
export function findPhoneNumbers(text: string): string[] {
  const found = scan(text);
  if (found.length) return found;
  const plain = unmask(text);
  return plain === text ? [] : scan(plain);
}

function scan(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(CANDIDATE)) {
    const s = m[0];
    if (looksLikePhone(s)) {
      out.push(s);
      continue;
    }
    // The run may hold a number next to other numbers ("0712345678 7 30pm", "2 0712 345 678"):
    // try every window of up to five neighbouring groups.
    const groups = s.split(/[\s().\-/]+/).filter(Boolean);
    let found: string | null = null;
    for (let i = 0; i < groups.length && !found; i++) {
      for (let j = Math.min(groups.length, i + 5); j > i && !found; j--) {
        const w = groups.slice(i, j).join(" ");
        if (looksLikePhone(w)) found = w;
      }
    }
    if (found) out.push(found);
  }
  return out;
}

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

export function findEmails(text: string): string[] {
  return [...text.matchAll(EMAIL)].map((m) => m[0]);
}

/** True when the text holds personal contact details that we hide until checked. */
export function hasPhoneNumber(text: string | null | undefined): boolean {
  return !!text && findPhoneNumbers(text).length > 0;
}

const OFFER = /\b(free|discount|discounts|voucher|vouchers|coupon|complimentary|on the house|refund|refunds|offer|offers|% off|percent off|cashback|gift|gifts|bonga|points)\b|\d+\s?% off/i;
const CHANGE = /\b(change|changing|remove|removing|delete|deleting|edit|editing|update|updating|take down|taking down|raise|increase|improve|upgrade|5 stars?|five stars?)\b/i;
const REVIEW = /\b(review|reviews|rating|ratings|stars?|take|takes)\b/i;
const IN_RETURN = /\b(in exchange|in return|for (a|my|this|our|the) (review|rating|take|5|five)|if you (leave|give|write|post)|for leaving|for writing|for posting|asked (us|me|everyone) to (leave|give|write|post))\b/i;

function sentences(text: string): string[] {
  return text.split(/(?<=[.!?\n])\s+/).filter(Boolean);
}

/**
 * A venue reply that offers something for changing or removing the review (docs/product/06,
 * Venue replies: "no offers in exchange for changing the review"). Inviting the guest to a private
 * message is allowed, so "message us and we'll sort it out" is fine.
 */
export function offersForChangedReview(text: string): boolean {
  return sentences(text).some((s) => OFFER.test(s) && CHANGE.test(s) && REVIEW.test(s));
}

/** A Take that says the venue paid or rewarded people for reviews (docs/product/06, Incentives). */
export function mentionsIncentive(text: string): boolean {
  return sentences(text).some((s) => (OFFER.test(s) || /\b(paid|pay|paying)\b/i.test(s)) && IN_RETURN.test(s));
}

/** Lower case, no accents, words only. */
export function normaliseText(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Runs of `size` words, for near-duplicate checks. */
export function shingles(text: string, size = 3): Set<string> {
  const words = normaliseText(text).split(" ").filter(Boolean);
  const out = new Set<string>();
  if (words.length < size) {
    if (words.length) out.add(words.join(" "));
    return out;
  }
  for (let i = 0; i + size <= words.length; i++) out.add(words.slice(i, i + size).join(" "));
  return out;
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

/** Minimum words before two texts are compared: "Great food, great service" is not copying. */
export const DUPLICATE_MIN_WORDS = 8;
/** Jaccard over word pairs. A one-word insertion in a 17-word Take still scores about 0.74. */
export const DUPLICATE_THRESHOLD = 0.7;

/** True when two texts are near copies of each other. Short texts never count. */
export function nearDuplicate(a: string, b: string): boolean {
  const wa = normaliseText(a).split(" ").filter(Boolean).length;
  const wb = normaliseText(b).split(" ").filter(Boolean).length;
  if (wa < DUPLICATE_MIN_WORDS || wb < DUPLICATE_MIN_WORDS) return false;
  return jaccard(shingles(a, 2), shingles(b, 2)) >= DUPLICATE_THRESHOLD;
}

/**
 * Personal data minimisation (doc 12; Kenya Data Protection Act 2019).
 * - Phone numbers, emails and M-Pesa codes are redacted before text reaches a model or a log.
 * - Agents get a minimal view of the user: limits and channel, never a name or number.
 * - Group limits are merged without saying whose they are.
 */
import type { HardLimits, UserContext } from '../types.js';

/** Between the digits of a number: spaces, dashes, dots and brackets (how Kenyans write them). */
const SEP = String.raw`[\s().-]*`;
/**
 * A Kenyan mobile number: 07xx or 01xx, or 254 with or without the plus (and with or without a
 * (0) after it), with any of those separators between any two digits.
 * Eight digits follow the 7 or 1, and no digit may follow them, so a price, a time or a till number
 * (5 to 7 digits) is never read as a phone.
 */
const KE_PHONE = new RegExp(
  String.raw`(?<![\w+.,-])(?:\+?\(?254\)?${SEP}(?:\(?0\)?${SEP})?|\(?0\)?${SEP})[17](?:${SEP}\d){8}(?!\d)`,
  'g',
);
/** Nine digits grouped 3-3-3, as some people write it without the 0: "712 345 678". */
const KE_BARE = /(?<![\w+.,-])[17]\d{2}[ .-]\d{3}[ .-]\d{3}(?![\d,]|\.\d)/g;
/** Any other international number: a plus, a country code, then 8 to 12 more digits. */
const INTL_PHONE = new RegExp(String.raw`(?<![\w+])\+\(?\d{1,3}\)?(?:${SEP}\d){8,12}(?!\d)`, 'g');
const EMAIL = /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g;
/** Words around a payment that say a code in the text is an M-Pesa code. */
const MPESA_CONTEXT = /\b(?:confirmed|m-?pesa|transaction|txn|ref(?:erence)?|paid|received|sent)\b/i;
/** With a payment word anywhere in the text: any 10-character code of letters and digits, starting with a letter, with a digit in it. */
const MPESA_CODE = /\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z][A-Z0-9]{9}\b/gi;
/** With no payment word: only a code that is plainly one (capitals, at least three letters and three digits). */
const MPESA_CODE_BARE = /\b(?=(?:[A-Z]*\d){3})(?=(?:\d*[A-Z]){3})[A-Z][A-Z0-9]{9}\b/g;
/** A date with spaces and a time can look like a number ("01 12 2026 19"): a 4-digit year group means it is not one. */
const YEAR_GROUP = /(?:^|[\s().-])(?:19|20)\d{2}(?:$|[\s().-])/;

export function redactPII(text: string): string {
  return text
    .replace(EMAIL, '[email]')
    .replace(KE_PHONE, (m) => (YEAR_GROUP.test(m) ? m : '[phone]'))
    .replace(KE_BARE, '[phone]')
    .replace(INTL_PHONE, '[phone]')
    .replace(MPESA_CONTEXT.test(text) ? MPESA_CODE : MPESA_CODE_BARE, '[mpesa-code]');
}

/**
 * Names the code itself holds (the guest's first name in a booking, the aliases in a plan) are
 * taken out of text a model will read. Names a person types into free text cannot be found by
 * rules; this only covers the ones we already know.
 */
export function scrubNames(text: string, names: readonly (string | undefined)[]): string {
  let out = text;
  for (const n of names) {
    const name = n?.trim();
    if (!name || name.length < 2) continue;
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(`(?<![\\p{L}\\p{N}])${esc}(?![\\p{L}\\p{N}])`, 'giu'), '[name]');
  }
  return out;
}

export function containsPII(text: string): boolean {
  return redactPII(text) !== text;
}

/** What a model may see about the user: nothing that identifies them. */
export function modelSafeUser(u: UserContext): { city: string; channel: string; homeArea?: string } {
  return { city: u.city, channel: u.channel, homeArea: u.homeArea };
}

/** Strictest union of members' limits; whose limit is whose is dropped. */
export function mergeGroupLimits(members: HardLimits[]): HardLimits {
  const diet = [...new Set(members.flatMap((m) => m.diet))];
  const allergies = [...new Set(members.flatMap((m) => m.allergies))];
  const ages = members.map((m) => m.ageYears).filter((a): a is number => a !== undefined);
  const budgets = members.map((m) => m.budgetMaxKes).filter((b): b is number => b !== undefined);
  const noGo = [...new Set(members.flatMap((m) => m.cantTravelAreaIds ?? []))];
  return {
    diet,
    allergies,
    noAlcohol: members.some((m) => m.noAlcohol),
    ageYears: ages.length ? Math.min(...ages) : undefined,
    budgetMaxKes: budgets.length ? Math.min(...budgets) : undefined,
    ...(noGo.length ? { cantTravelAreaIds: noGo } : {}),
  };
}

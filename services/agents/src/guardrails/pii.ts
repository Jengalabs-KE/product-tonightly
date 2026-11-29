/**
 * Personal data minimisation (doc 12; Kenya Data Protection Act 2019).
 * - Phone numbers, emails and M-Pesa codes are redacted before text reaches a model or a log.
 * - Agents get a minimal view of the user: limits and channel, never a name or number.
 * - Group limits are merged without saying whose they are.
 */
import type { HardLimits, UserContext } from '../types.js';

const PHONE = /(?:\+?254|\b0)[\s-]?(?:7|1)\d{2}[\s-]?\d{3}[\s-]?\d{3}\b/g;
const INTL_PHONE = /\+\d{1,3}[\s-]?\d{2,4}[\s-]?\d{3,4}[\s-]?\d{3,4}\b/g;
const EMAIL = /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g;
/** M-Pesa transaction codes: 10 upper-case letters and digits, starting with a letter. */
const MPESA_CODE = /\b[A-Z][A-Z0-9]{9}\b(?=.*\b(?:confirmed|mpesa|m-pesa)\b)/gi;

export function redactPII(text: string): string {
  return text
    .replace(EMAIL, '[email]')
    .replace(PHONE, '[phone]')
    .replace(INTL_PHONE, '[phone]')
    .replace(MPESA_CODE, '[mpesa-code]');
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
  return {
    diet,
    allergies,
    noAlcohol: members.some((m) => m.noAlcohol),
    ageYears: ages.length ? Math.min(...ages) : undefined,
    budgetMaxKes: budgets.length ? Math.min(...budgets) : undefined,
  };
}

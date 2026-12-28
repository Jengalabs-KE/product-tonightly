// The waiting list on the home page: one way to reach a person and their yes, nothing else.
// Storage sits behind ONE function, saveEntry. Today it is the test version, which keeps entries in
// memory until the page is closed and sends nothing anywhere. To collect for real, replace saveEntry
// and set SAVES_FOR_REAL to true: the page's words follow that flag.
import { CONSENT_VERSION, HONEYPOT_FIELD, looksLikeBot, normaliseContact } from './forms/schema.ts';

export type WaitlistEntry = { contact: string; contact_type: 'phone' | 'email'; consent_version: string };

/** Keeps one entry. True when it was kept. */
export type SaveEntry = (entry: WaitlistEntry) => Promise<boolean>;

/** The test version: keeps entries in `kept` and nowhere else. */
export function testSave(kept: WaitlistEntry[] = []): SaveEntry {
  return async (entry) => {
    kept.push(entry);
    return true;
  };
}

export const saveEntry: SaveEntry = testSave();
export const SAVES_FOR_REAL: boolean = false;

export type FieldErrors = { contact?: string; consent?: string };
export type JoinResult = { ok: true } | { ok: false; errors: FieldErrors } | { ok: false; errors?: undefined };

const MESSAGES: Required<FieldErrors> = {
  contact: 'Add a phone number (like 0712 345 678) or an email address.',
  consent: 'Tick the box so we can keep it for this.',
};

/** Checks the form and saves it. Nothing but the contact, its kind and the wording version is kept. */
export async function joinWaitlist(input: Record<string, unknown>, save: SaveEntry = saveEntry, now = Date.now()): Promise<JoinResult> {
  // Only a bot fills the hidden field: it gets the same answer as a person, and nothing is saved.
  if (typeof input[HONEYPOT_FIELD] === 'string' && input[HONEYPOT_FIELD].trim() !== '') return { ok: true };
  const contact = normaliseContact(typeof input.contact === 'string' ? input.contact : '');
  const agreed = input.consent === 'on' || input.consent === true;
  if (!contact || !agreed) {
    const errors: FieldErrors = {};
    if (!contact) errors.contact = MESSAGES.contact;
    if (!agreed) errors.consent = MESSAGES.consent;
    return { ok: false, errors };
  }
  // Sent faster than a person usually types. A quick person with autofill is possible, so this is never
  // answered as done: they are asked to try again, and the second try goes through.
  if (looksLikeBot(input, now)) return { ok: false };
  try {
    const kept = await save({ contact: contact.value, contact_type: contact.type, consent_version: CONSENT_VERSION });
    return kept ? { ok: true } : { ok: false };
  } catch {
    return { ok: false };
  }
}

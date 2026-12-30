// What each site form collects, and the rules every entry must pass.
// Used by the browser (before sending), the dev JSON store (on receipt) and the tests.
// The database script (supabase/migrations/0001_site_forms.sql) repeats the key limits.

export type FormKind = 'waitlist' | 'venue_claim' | 'event_submission' | 'takedown';
export const FORM_KINDS: FormKind[] = ['waitlist', 'venue_claim', 'event_submission', 'takedown'];

/** Database table for each form. */
export const TABLES: Record<FormKind, string> = {
  waitlist: 'waitlist',
  venue_claim: 'venue_claims',
  event_submission: 'event_submissions',
  takedown: 'takedown_requests',
};

/** Bump when the consent wording or the website's privacy notice changes; every entry stores the version the person agreed to. */
export const CONSENT_VERSION = '2026-12-24';

export type Option = { value: string; label: string };

/** Areas for the Nairobi launch. Order: the nine launch areas, then the rest. */
export const AREAS: Option[] = [
  'Westlands', 'Kilimani', 'Karen', 'CBD', 'Lavington', 'Kileleshwa', 'Gigiri', 'Parklands', 'South B / South C',
  'Upper Hill', 'Hurlingham', 'Runda', 'Langata', 'Ngong Road', 'Eastlands', 'Thika Road', 'Ruaka', 'Rongai', 'Kitengela',
].map((a) => ({ value: a, label: a }))
  .concat([
    { value: 'Elsewhere in Nairobi', label: 'Elsewhere in Nairobi' },
    { value: 'Outside Nairobi', label: 'Outside Nairobi' },
  ]);

export const PERSONAS: Option[] = [
  { value: 'student', label: 'Student' },
  { value: 'professional', label: 'Working professional' },
  { value: 'family', label: 'Parent or family' },
  { value: 'visitor', label: 'Visiting Nairobi' },
];

export const CATEGORIES: Option[] = [
  { value: 'food', label: 'Food' },
  { value: 'events', label: 'Events' },
  { value: 'hospitality', label: 'Hospitality' },
  { value: 'business', label: 'Business' },
  { value: 'family', label: 'Family' },
  { value: 'culture', label: 'Culture' },
  { value: 'wellness', label: 'Wellness' },
  { value: 'getaways', label: 'Getaways' },
  { value: 'drinks', label: 'Drinks' },
  { value: 'nightlife', label: 'Nightlife' },
];

export const VENUE_ROLES: Option[] = [
  { value: 'owner', label: 'Owner' },
  { value: 'manager', label: 'Manager' },
  { value: 'staff', label: 'Staff' },
  { value: 'agency', label: 'Agency working for the venue' },
];

export const TAKEDOWN_TYPES: Option[] = [
  { value: 'remove_listing', label: 'Remove a listing or event' },
  { value: 'correct', label: 'Correct wrong details' },
  { value: 'stop_reading', label: 'Stop reading my page or account' },
  { value: 'remove_content', label: 'Remove my photo, poster or text' },
  { value: 'remove_my_data', label: 'Remove my waitlist details' },
  { value: 'other', label: 'Something else' },
];

export const TAKEDOWN_RELATIONS: Option[] = [
  { value: 'venue', label: 'I run the venue' },
  { value: 'organiser', label: 'I organise the event' },
  { value: 'creator', label: 'I made the photo, poster or text' },
  { value: 'person', label: "It's about me" },
  { value: 'other', label: 'Other' },
];

/** Leaving the waitlist is not about a listing: the page asks neither which one nor how the person is connected to it. */
export const WAITLIST_REMOVAL = { subject: 'Waitlist details', relation: 'person' };

type FieldType = 'text' | 'longtext' | 'contact' | 'choice' | 'url' | 'date' | 'time' | 'consent' | 'bool' | 'code';
export type Field = {
  name: string;
  type: FieldType;
  required?: boolean;
  max?: number;
  options?: Option[];
  /** Plain-English message when the field is missing or wrong. */
  message: string;
};

export const CONTACT_MESSAGE = 'Add a phone number (like 0712 345 678) or an email address.';
// The rule of normaliseContact (below) as an HTML pattern, so a browser with JavaScript off does not send a contact we could not use.
const GAP = String.raw`[\s\-\(\)\.]*`; // what normaliseContact strips from a phone number
const DIGITS = (n: string) => String.raw`(?:\d${GAP}){${n}}`;
export const CONTACT_PATTERN = String.raw`\s*(?:[^\s@]+@[^\s@]+\.[^\s@]{2,}|${GAP}(?:0|2${GAP}5${GAP}4)${GAP}[17]${GAP}${DIGITS('8')}|${GAP}\+${GAP}${DIGITS('8,15')})\s*`;

const contact: Field = { name: 'contact', type: 'contact', required: true, message: CONTACT_MESSAGE };
const consent: Field = { name: 'consent', type: 'consent', required: true, message: 'Tick the box so we can keep your details for this.' };

export const FIELDS: Record<FormKind, Field[]> = {
  waitlist: [
    { name: 'name', type: 'text', max: 60, message: 'Keep your name under 60 characters.' },
    contact,
    { name: 'area', type: 'choice', required: true, options: AREAS, message: 'Pick the area you go out in most.' },
    { name: 'persona', type: 'choice', required: true, options: PERSONAS, message: 'Pick the one that fits you best.' },
    { name: 'referred_by', type: 'code', message: 'Referral codes are 6 letters and numbers, like K7Q2XA.' },
    consent,
  ],
  venue_claim: [
    { name: 'venue_name', type: 'text', required: true, max: 120, message: 'Add the venue name.' },
    { name: 'area', type: 'choice', required: true, options: AREAS, message: 'Pick the area the venue is in.' },
    { name: 'claimant_name', type: 'text', required: true, max: 80, message: 'Add your name, so we know who to talk to.' },
    { name: 'role', type: 'choice', required: true, options: VENUE_ROLES, message: 'Pick your role at the venue.' },
    contact,
    { name: 'venue_link', type: 'url', max: 500, message: 'Paste a full link starting with https://' },
    { name: 'whatsapp_bookings', type: 'bool', message: '' },
    consent,
  ],
  event_submission: [
    { name: 'event_name', type: 'text', required: true, max: 120, message: 'Add the event name.' },
    { name: 'organiser', type: 'text', required: true, max: 120, message: 'Add who is putting on the event.' },
    { name: 'starts_on', type: 'date', required: true, message: 'Pick a date from today onwards.' },
    { name: 'starts_at', type: 'time', message: 'Use a time like 19:30.' },
    { name: 'venue_name', type: 'text', required: true, max: 120, message: 'Add where it happens.' },
    { name: 'area', type: 'choice', required: true, options: AREAS, message: 'Pick the area.' },
    { name: 'category', type: 'choice', required: true, options: CATEGORIES, message: 'Pick a category.' },
    { name: 'ticket_link', type: 'url', max: 500, message: 'Paste a full link starting with https://' },
    { name: 'price', type: 'text', max: 40, message: 'Keep the price short, like "Free" or "KSh 1,500".' },
    { name: 'details', type: 'longtext', max: 600, message: 'Keep the description under 600 characters.' },
    contact,
    { name: 'has_rights', type: 'consent', required: true, message: 'Tick the box to confirm you can list this event.' },
    consent,
  ],
  takedown: [
    { name: 'subject', type: 'text', required: true, max: 300, message: 'Tell us which listing, event or item this is about.' },
    { name: 'link', type: 'url', max: 500, message: 'Paste a full link starting with https://' },
    { name: 'request_type', type: 'choice', required: true, options: TAKEDOWN_TYPES, message: 'Pick what you want us to do.' },
    { name: 'relation', type: 'choice', required: true, options: TAKEDOWN_RELATIONS, message: 'Pick how you are connected to it.' },
    { name: 'details', type: 'longtext', max: 1000, message: 'Keep the details under 1,000 characters.' },
    contact,
    consent,
  ],
};

// ---------------------------------------------------------------------------------------------

export type Contact = { type: 'phone' | 'email'; value: string };

/** Turns "0712 345 678", "254712345678" or "+44 20 7946 0000" into +E.164, and lower-cases email. */
export function normaliseContact(input: string): Contact | null {
  const raw = input.trim();
  if (!raw) return null;
  if (raw.includes('@')) {
    const email = raw.toLowerCase();
    return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? { type: 'email', value: email } : null;
  }
  const digits = raw.replace(/[\s\-().]/g, '');
  if (/^0[17]\d{8}$/.test(digits)) return { type: 'phone', value: `+254${digits.slice(1)}` };
  if (/^254[17]\d{8}$/.test(digits)) return { type: 'phone', value: `+${digits}` };
  if (/^\+\d{8,15}$/.test(digits)) return { type: 'phone', value: digits };
  return null;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I, easy to read out
export const CODE_PATTERN = /^[A-HJ-NP-Z2-9]{6}$/;

export function normaliseCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** A 6-character referral code from a secure random source. */
export function makeReferralCode(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  // 256 is a multiple of 32, so taking the byte modulo 32 is unbiased.
  return Array.from(random(6), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

const isHttpUrl = (s: string) => {
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
};

/** Today's date in Nairobi as YYYY-MM-DD. */
export function todayInNairobi(now = new Date()): string {
  return new Date(now.getTime() + 3 * 3600_000).toISOString().slice(0, 10);
}

export type Row = Record<string, string | boolean | null>;
export type Validation = { ok: true; row: Row } | { ok: false; errors: Record<string, string> };

/**
 * Checks raw form input and returns the row to store (snake_case columns), or plain-English errors per field.
 * Accepts strings from FormData or JSON; checkboxes count as ticked when "on", "true" or true.
 */
export function validate(kind: FormKind, input: Record<string, unknown>, now = new Date()): Validation {
  const errors: Record<string, string> = {};
  const row: Row = {};
  if (kind === 'takedown' && input.request_type === 'remove_my_data') {
    input = { ...input, subject: input.subject || WAITLIST_REMOVAL.subject, relation: input.relation || WAITLIST_REMOVAL.relation };
  }
  for (const f of FIELDS[kind]) {
    const v = input[f.name];
    const str = typeof v === 'string' ? (f.type === 'longtext' ? v.trim() : v.trim().replace(/\s+/g, ' ')) : '';
    const ticked = v === true || v === 'on' || v === 'true';
    const fail = () => { errors[f.name] = f.message; };

    switch (f.type) {
      case 'consent':
        if (!ticked) fail();
        else if (f.name === 'consent') row.consent_version = CONSENT_VERSION;
        else row[f.name] = true;
        break;
      case 'bool':
        row[f.name] = ticked;
        break;
      case 'contact': {
        const c = normaliseContact(str);
        if (!c) fail();
        else { row.contact = c.value; row.contact_type = c.type; }
        break;
      }
      default: {
        if (!str) { if (f.required) fail(); else row[f.name] = null; break; }
        if (f.max && str.length > f.max) { fail(); break; }
        if (f.type === 'choice' && !f.options!.some((o) => o.value === str)) { fail(); break; }
        if (f.type === 'url' && !isHttpUrl(str)) { fail(); break; }
        if (f.type === 'time' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(str)) { fail(); break; }
        if (f.type === 'date') {
          const today = todayInNairobi(now);
          const limit = todayInNairobi(new Date(now.getTime() + 400 * 86400_000));
          if (!/^\d{4}-\d{2}-\d{2}$/.test(str) || str < today || str > limit) { fail(); break; }
        }
        if (f.type === 'code') {
          const code = normaliseCode(str);
          if (!CODE_PATTERN.test(code)) { fail(); break; }
          row[f.name] = code;
          break;
        }
        row[f.name] = str;
      }
    }
  }
  if (kind === 'venue_claim' && row.whatsapp_bookings === true && row.contact_type === 'email') {
    errors.whatsapp_bookings = 'Booking requests come by WhatsApp, so add a phone number above, or untick this box.';
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, row };
}

// ---------------------------------------------------------------------------------------------
// Spam guard, without a third-party CAPTCHA: a hidden honeypot field and a minimum fill time.
// The stores add a rate limit on top (dev: in memory; Supabase: a trigger, see the SQL file).

export const HONEYPOT_FIELD = 'leave_blank';
export const STARTED_FIELD = 'started_at';
export const MIN_FILL_MS = 2500;

/** True when the entry looks like a bot: the hidden field was filled, or the form was sent too fast. */
export function looksLikeBot(input: Record<string, unknown>, now = Date.now()): boolean {
  const honey = input[HONEYPOT_FIELD];
  if (typeof honey === 'string' && honey.trim() !== '') return true;
  const started = Number(input[STARTED_FIELD]);
  return Number.isFinite(started) && started > 0 && now - started < MIN_FILL_MS;
}

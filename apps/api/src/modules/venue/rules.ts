/**
 * The rules for a venue's listing, with no database: value checks, the mapping from listing fields
 * to stored fields, and how a stored value is shown. The same rules as the venue page's own
 * `apps/web/app/(venue)/_lib/rules.ts` (the page shows them as field errors; the API enforces them).
 */
import { DAY_KEYS, LISTING_FIELDS, UpdateListingBody, type FieldSource, type ListingFieldName } from "./contract";

export const LIMITS = { description: 600, note: 200, tags: 15, groupCapacity: 2000, pricePerHeadMinor: 100_000_00, specialDays: 30, specialNote: 80 } as const;
export const VENUE_SOURCE_KEY = "venue";
const BOOKING = ["whatsapp", "call", "walk_in", "partner", "tickets"];

const RANGE = /^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const PHONE = /^\+?[0-9 ()-]{9,20}$/;
const HANDLE = /^@?[A-Za-z0-9._]{1,30}$/;
const NUMBER_IN_TEXT = /(\+?\d[\d\s-]{8,}\d)/;

/**
 * Where each listing field is stored: its `place_field_values.field`, and whether `places` has a
 * column of that name (filled with the winning value by `private.recompute_place_fields`).
 * Fields without a column live in `place_field_values` only.
 */
export const FIELD_MAP: Record<ListingFieldName, { field: string; column: boolean }> = {
  hours: { field: "hours", column: true },
  specialDays: { field: "special_days", column: false },
  status: { field: "status", column: true },
  reopensOn: { field: "reopens_on", column: false },
  phone: { field: "phone", column: true },
  whatsapp: { field: "whatsapp", column: true },
  website: { field: "website", column: true },
  instagram: { field: "instagram", column: true },
  bookingMethod: { field: "booking_method", column: true },
  priceBand: { field: "price_band", column: true },
  pricePerHeadMinor: { field: "price_per_head_minor", column: true },
  groupCapacity: { field: "group_capacity", column: true },
  ageLimit: { field: "age_limit", column: true },
  description: { field: "description", column: true },
  tags: { field: "tags", column: false },
  parkingNote: { field: "parking_note", column: false },
  securityNote: { field: "security_note", column: false },
};
export const STORED_FIELDS = LISTING_FIELDS.map((f) => FIELD_MAP[f].field);
export const fieldOfStored = (stored: string): ListingFieldName | null =>
  LISTING_FIELDS.find((f) => FIELD_MAP[f].field === stored) ?? null;

export type FieldErrors = Partial<Record<ListingFieldName | "body", string>>;

/** Today's date (YYYY-MM-DD) in the venue's city. */
export function cityDate(d: Date, timeZone = "Africa/Nairobi"): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

function realDate(s: string): boolean {
  return DATE.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
}

function httpsUrl(s: string): boolean {
  try {
    const u = new URL(s);
    return u.protocol === "https:" && u.hostname.includes(".") && !u.username && !u.password;
  } catch {
    return false;
  }
}

const goodRange = (r: string) => RANGE.test(r) && r.slice(0, 5) !== r.slice(6);

/**
 * Parses and checks an edit. Unknown fields and wrong types are refused first, then each value by
 * its rule. Returns the first problem per field; empty when the edit is good.
 */
export function checkListing(raw: unknown, today: string, tagSlugs: readonly string[]): { ok: true; edit: UpdateListingBody } | { ok: false; errors: FieldErrors } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, errors: { body: "Send the fields to change." } };
  const unknown = Object.keys(raw).filter((k) => !(LISTING_FIELDS as readonly string[]).includes(k));
  if (unknown.length) return { ok: false, errors: { body: `Unknown field: ${unknown[0]}.` } };
  const parsed = UpdateListingBody.safeParse(raw);
  if (!parsed.success) {
    const e: FieldErrors = {};
    for (const i of parsed.error.issues) {
      const k = String(i.path[0] ?? "body") as ListingFieldName;
      e[k] ??= "That value isn't the right kind.";
    }
    return { ok: false, errors: e };
  }
  const b = parsed.data;
  if (Object.keys(b).length === 0) return { ok: false, errors: { body: "Nothing to change." } };
  const e: FieldErrors = {};

  if (b.hours) {
    const days = Object.values(b.hours);
    if (days.some((v) => !v || v.length > 3 || v.some((r) => !goodRange(r)))) e.hours = "Use times like 12:00 and 22:30, at most 3 a day.";
  }
  if (b.specialDays !== undefined) {
    const seen = new Set<string>();
    if (b.specialDays.length > LIMITS.specialDays) e.specialDays = `Add at most ${LIMITS.specialDays} special days.`;
    for (const d of b.specialDays) {
      if (e.specialDays) break;
      if (!realDate(d.date)) e.specialDays = "Pick a date for each special day.";
      else if (d.date < today) e.specialDays = `${d.date} has passed. Remove it.`;
      else if (seen.has(d.date)) e.specialDays = `${d.date} is there twice.`;
      else if (d.ranges.length > 3 || d.ranges.some((r) => !goodRange(r))) e.specialDays = `${d.date}: use times like 12:00 and 22:30, at most 3.`;
      else if ((d.note ?? "").length > LIMITS.specialNote) e.specialDays = `${d.date}: keep the note under ${LIMITS.specialNote} characters.`;
      seen.add(d.date);
    }
  }
  if (b.status !== undefined && b.status !== "open" && b.status !== "closed_temporarily") e.status = "Pick open or closed for now. Closed for good is a request (Help).";
  if (b.reopensOn !== undefined && b.reopensOn !== null) {
    if (!realDate(b.reopensOn)) e.reopensOn = "Pick the day you open again.";
    else if (b.reopensOn < today) e.reopensOn = "That day has passed.";
  }
  for (const k of ["phone", "whatsapp"] as const) {
    const v = b[k];
    if (v !== undefined && v !== null && (!PHONE.test(v.trim()) || v.replace(/\D/g, "").length < 9)) e[k] = "Check the number, like 0712 345 678 or +254 712 345 678.";
  }
  if (b.website !== undefined && b.website !== null && !httpsUrl(b.website.trim())) e.website = "Paste the full address, starting with https://";
  if (b.instagram !== undefined && b.instagram !== null && !HANDLE.test(b.instagram.trim())) e.instagram = "Just the handle, like @saffronyard.";
  if (b.bookingMethod !== undefined && b.bookingMethod !== null && !BOOKING.includes(b.bookingMethod)) e.bookingMethod = "Pick how guests book.";
  if (b.priceBand !== undefined && b.priceBand !== null && !(Number.isInteger(b.priceBand) && b.priceBand >= 1 && b.priceBand <= 4)) e.priceBand = "Pick a price band.";
  if (b.pricePerHeadMinor !== undefined && b.pricePerHeadMinor !== null && !(Number.isInteger(b.pricePerHeadMinor) && b.pricePerHeadMinor > 0 && b.pricePerHeadMinor <= LIMITS.pricePerHeadMinor)) e.pricePerHeadMinor = "Use whole shillings, like 1800.";
  if (b.groupCapacity !== undefined && b.groupCapacity !== null && !(Number.isInteger(b.groupCapacity) && b.groupCapacity >= 2 && b.groupCapacity <= LIMITS.groupCapacity)) e.groupCapacity = "Use a number of people, 2 or more.";
  if (b.ageLimit !== undefined && b.ageLimit !== null && !(Number.isInteger(b.ageLimit) && b.ageLimit >= 0 && b.ageLimit <= 25)) e.ageLimit = "Use an age from 0 to 25, or leave it blank.";
  if (b.description !== undefined && b.description !== null) {
    if (b.description.length > LIMITS.description) e.description = `Keep it under ${LIMITS.description} characters.`;
    else if (NUMBER_IN_TEXT.test(b.description)) e.description = "Put numbers in the contact fields, not the description.";
  }
  for (const k of ["parkingNote", "securityNote"] as const) {
    const v = b[k];
    if (v !== undefined && v !== null && v.length > LIMITS.note) e[k] = `Keep it under ${LIMITS.note} characters.`;
  }
  if (b.tags !== undefined) {
    if (b.tags.length > LIMITS.tags) e.tags = `Pick at most ${LIMITS.tags}.`;
    else if (b.tags.some((t) => !tagSlugs.includes(t))) e.tags = "One of those tags is not on our list.";
  }
  return Object.keys(e).length ? { ok: false, errors: e } : { ok: true, edit: b };
}

/**
 * The value to store for each field in a checked edit; null means "cleared" (the next source's
 * value shows again). Text is trimmed, blank text clears, the Instagram handle loses its @ and is
 * lower case, hours carry all seven days, special days are sorted, tags are unique.
 */
export function storedValues(edit: UpdateListingBody): Map<ListingFieldName, unknown | null> {
  const out = new Map<ListingFieldName, unknown | null>();
  const text = (v: string | null | undefined) => (v === null || v === undefined || !v.trim() ? null : v.trim());
  for (const k of Object.keys(edit) as ListingFieldName[]) {
    const v = edit[k];
    switch (k) {
      case "hours": {
        const h = edit.hours;
        if (!h) { out.set(k, null); break; }
        const week = Object.fromEntries(DAY_KEYS.map((d) => [d, [...(h[d] ?? [])]]));
        out.set(k, Object.values(week).some((r) => r.length) ? week : null);
        break;
      }
      case "specialDays": {
        const days = [...(edit.specialDays ?? [])].sort((a, b) => a.date.localeCompare(b.date)).map((d) => ({ date: d.date, ranges: d.ranges, note: text(d.note) }));
        out.set(k, days.length ? days : null);
        break;
      }
      case "tags": {
        const tags = [...new Set(edit.tags ?? [])].sort();
        out.set(k, tags.length ? tags : null);
        break;
      }
      case "instagram":
        out.set(k, text(edit.instagram)?.replace(/^@/, "").toLowerCase() ?? null);
        break;
      case "phone":
      case "whatsapp": {
        const t = text(v as string | null);
        out.set(k, t ? t.replace(/[\s()-]/g, "") : null);
        break;
      }
      case "website":
      case "description":
      case "parkingNote":
      case "securityNote":
      case "reopensOn":
      case "status":
      case "bookingMethod":
        out.set(k, text(v as string | null));
        break;
      default:
        out.set(k, v ?? null);
    }
  }
  // Open again: the reopening day no longer applies.
  if (edit.status === "open") out.set("reopensOn", null);
  return out;
}

/** An empty value cannot be confirmed as "still right". */
export const isEmpty = (v: unknown) => v === null || v === undefined || (Array.isArray(v) && v.length === 0) || (typeof v === "string" && !v.trim());

/** How a stored value's source is shown: the venue's own answers as "You", others by name. */
export function fieldSourceOf(s: { licenceClass: string; name: string }, at: string | null): FieldSource {
  const kinds = ["venue", "ours", "open", "partner", "public_page", "vendor"] as const;
  const kind = (kinds as readonly string[]).includes(s.licenceClass) ? (s.licenceClass as FieldSource["kind"]) : "public_page";
  return { kind, label: kind === "venue" ? "You" : s.name, at };
}

const DAY_MS = 24 * 3600_000;
/** Fields past their check interval: hours after 30 days, open or closed after 60. */
export function staleFields(at: Partial<Record<ListingFieldName, string | null>>, hasHours: boolean, now: number): ListingFieldName[] {
  const old = (f: ListingFieldName, days: number) => {
    const t = at[f];
    return !t || now - Date.parse(t) > days * DAY_MS;
  };
  const out: ListingFieldName[] = [];
  if (hasHours && old("hours", 30)) out.push("hours");
  if (old("status", 60)) out.push("status");
  return out;
}

const DAY_NAMES = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** One range as the page writes it ("12:00-22:30") from either stored shape (that string, or ["12:00","22:30"]). */
function rangeText(r: unknown): string | null {
  if (typeof r === "string") return RANGE.test(r) ? r : null;
  if (Array.isArray(r) && typeof r[0] === "string" && typeof r[1] === "string" && HHMM.test(r[0]) && HHMM.test(r[1])) return `${r[0]}-${r[1]}`;
  return null;
}
/** One range as ranking reads it: ["12:00","22:30"]. */
const rangePair = (r: string): [string, string] => [r.slice(0, 5), r.slice(6)];

/** Stored hours as the page reads them (all seven days, good ranges only), or null. Reads "0".."6" or mon..sun keys. */
export function weekOf(h: unknown): Record<(typeof DAY_KEYS)[number], string[]> | null {
  if (!h || typeof h !== "object" || Array.isArray(h)) return null;
  const src = h as Record<string, unknown>;
  let any = false;
  const out = {} as Record<(typeof DAY_KEYS)[number], string[]>;
  DAY_KEYS.forEach((d, i) => {
    const v = src[d] ?? src[DAY_NAMES[i]!];
    const list = Array.isArray(v) ? v.map(rangeText).filter((r): r is string => r !== null) : [];
    out[d] = list;
    if (list.length) any = true;
  });
  return any ? out : null;
}

type PageSpecial = { date: string; ranges: string[]; note: string | null };
type ServedSpecial = { date: string; ranges: unknown[]; note?: string | null };
const isWeekKey = (k: string) => (DAY_KEYS as readonly string[]).includes(k) || (DAY_NAMES as readonly string[]).includes(k);

/** The special days in a served `hours` value, whatever shape they are in (dated entries only). */
export function servedSpecials(hours: unknown): ServedSpecial[] {
  if (!hours || typeof hours !== "object" || Array.isArray(hours)) return [];
  const s = (hours as { special?: unknown }).special;
  if (!Array.isArray(s)) return [];
  return s.filter((d): d is ServedSpecial => !!d && typeof d === "object" && typeof (d as { date?: unknown }).date === "string");
}

/** Served special days in the page's shape (string ranges, note), from today on, by date. */
export function specialsOf(hours: unknown, today: string): PageSpecial[] {
  return servedSpecials(hours)
    .filter((d) => d.date >= today)
    .map((d) => ({ date: d.date, ranges: (Array.isArray(d.ranges) ? d.ranges : []).map(rangeText).filter((r): r is string => r !== null), note: typeof d.note === "string" ? d.note : null }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * The `hours` value the venue stores, so that the week and the special days both reach ranking
 * (which reads `hours.special` as `{date, ranges: [[open, close]]}`; empty ranges mean closed).
 * `served` is the hours value served now; the rest of it is kept as it is.
 * - `week` (page shape; null clears it; undefined leaves the served week alone) replaces the week keys.
 * - `specials` (the venue's whole list; undefined leaves them alone) replaces the venue's own earlier
 *   dates (`ownDates`) and these dates; other sources' special days stay. Past dates are dropped.
 * Returns null when nothing is left to say (no week, no special days).
 */
export function composeHours(args: {
  served: unknown;
  week: Record<string, string[]> | null | undefined;
  specials: PageSpecial[] | undefined;
  ownDates: readonly string[];
  today: string;
}): Record<string, unknown> | null {
  const base = args.served && typeof args.served === "object" && !Array.isArray(args.served) ? (args.served as Record<string, unknown>) : {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(base)) if (k !== "special" && (args.week === undefined || !isWeekKey(k))) out[k] = v;
  if (args.week) for (const d of DAY_KEYS) out[d] = [...(args.week[d] ?? [])];
  let special: unknown[] = servedSpecials(base);
  if (args.specials !== undefined) {
    const mine = new Set([...args.ownDates, ...args.specials.map((d) => d.date)]);
    const same = (a: unknown[], b: string[]) => a.length === b.length && a.every((r, i) => rangeText(r) === b[i]);
    const kept = servedSpecials(base).filter((d) => !mine.has(d.date));
    const added = args.specials.map((d) => {
      const had = servedSpecials(base).find((s) => s.date === d.date);
      if (had && same(had.ranges, d.ranges) && (had.note ?? null) === (d.note ?? null)) return had;
      return { date: d.date, ranges: d.ranges.map(rangePair), ...(d.note ? { note: d.note } : {}) };
    });
    special = [...kept, ...added];
  }
  special = special.filter((d) => (d as ServedSpecial).date >= args.today).sort((a, b) => (a as ServedSpecial).date.localeCompare((b as ServedSpecial).date));
  if (special.length) out.special = special;
  return Object.keys(out).length ? out : null;
}

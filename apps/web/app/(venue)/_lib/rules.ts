/**
 * The rules for a listing edit, in one place: the editor shows them as field errors and the mock
 * applies them as the API should (README, "Proposed routes"). Plain words, one per field.
 */
import { checkSpecialDays } from "./hours";
import type { BookingMethod, ListingFieldName, UpdateListingBody, WeekHours } from "./types";

export const LIMITS = { description: 600, note: 200, tags: 15, groupCapacity: 2000, pricePerHeadMinor: 100_000_00 } as const;
export const BOOKING_METHODS: BookingMethod[] = ["whatsapp", "call", "walk_in", "partner", "tickets"];

const RANGE = /^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/;
const PHONE = /^\+?[0-9 ()-]{9,20}$/;
const HANDLE = /^@?[A-Za-z0-9._]{1,30}$/;

export type FieldErrors = Partial<Record<ListingFieldName, string>>;

function httpsUrl(s: string): boolean {
  try {
    const u = new URL(s);
    return u.protocol === "https:" && !!u.hostname.includes(".");
  } catch {
    return false;
  }
}

function weekOk(h: WeekHours): boolean {
  const keys = Object.keys(h);
  if (keys.some((k) => !/^[0-6]$/.test(k))) return false;
  return Object.values(h).every((v) => Array.isArray(v) && v.length <= 3 && v.every((r) => typeof r === "string" && RANGE.test(r) && r.slice(0, 5) !== r.slice(6)));
}

/** Problems with an edit. `today` is YYYY-MM-DD in Nairobi; `tagSlugs` the tags a venue may set. */
const TYPES: Record<ListingFieldName, (v: unknown) => boolean> = {
  hours: (v) => v === null || (typeof v === "object" && !Array.isArray(v)),
  specialDays: (v) => Array.isArray(v) && v.every((d) => d && typeof d === "object" && typeof d.date === "string" && Array.isArray(d.ranges) && d.ranges.every((r: unknown) => typeof r === "string") && (d.note === null || typeof d.note === "string")),
  status: (v) => typeof v === "string",
  reopensOn: (v) => v === null || typeof v === "string",
  phone: (v) => v === null || typeof v === "string",
  whatsapp: (v) => v === null || typeof v === "string",
  website: (v) => v === null || typeof v === "string",
  instagram: (v) => v === null || typeof v === "string",
  bookingMethod: (v) => v === null || typeof v === "string",
  priceBand: (v) => v === null || typeof v === "number",
  pricePerHeadMinor: (v) => v === null || typeof v === "number",
  groupCapacity: (v) => v === null || typeof v === "number",
  ageLimit: (v) => v === null || typeof v === "number",
  description: (v) => v === null || typeof v === "string",
  tags: (v) => Array.isArray(v) && v.every((t) => typeof t === "string"),
  parkingNote: (v) => v === null || typeof v === "string",
  securityNote: (v) => v === null || typeof v === "string",
};

export function checkListing(b: UpdateListingBody, today: string, tagSlugs: readonly string[]): FieldErrors {
  const e: FieldErrors = {};
  // Shapes first, so a wrong type is a plain 400, never a crash.
  for (const [k, v] of Object.entries(b) as [ListingFieldName, unknown][]) {
    if (Object.hasOwn(TYPES, k) && v !== undefined && !TYPES[k](v)) e[k] = "That value isn't the right kind.";
  }
  if (Object.keys(e).length) return e;
  if (b.hours !== undefined && b.hours !== null && !weekOk(b.hours)) e.hours = "Use times like 12:00 and 22:30, at most 3 a day.";
  if (b.specialDays !== undefined) {
    const p = checkSpecialDays(b.specialDays, today);
    if (p.length) e.specialDays = p[0];
  }
  if (b.status !== undefined && b.status !== "open" && b.status !== "closed_temporarily") e.status = "Pick open or closed for now. Closed for good is a request (Help).";
  if (b.reopensOn !== undefined && b.reopensOn !== null) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.reopensOn)) e.reopensOn = "Pick the day you open again.";
    else if (b.reopensOn < today) e.reopensOn = "That day has passed.";
  }
  for (const k of ["phone", "whatsapp"] as const) {
    const v = b[k];
    if (v !== undefined && v !== null && !PHONE.test(v.trim())) e[k] = "Check the number, like 0712 345 678 or +254 712 345 678.";
  }
  if (b.website !== undefined && b.website !== null && !httpsUrl(b.website.trim())) e.website = "Paste the full address, starting with https://";
  if (b.instagram !== undefined && b.instagram !== null && !HANDLE.test(b.instagram.trim())) e.instagram = "Just the handle, like @saffronyard.";
  if (b.bookingMethod !== undefined && b.bookingMethod !== null && !BOOKING_METHODS.includes(b.bookingMethod)) e.bookingMethod = "Pick how guests book.";
  if (b.priceBand !== undefined && b.priceBand !== null && !(Number.isInteger(b.priceBand) && b.priceBand >= 1 && b.priceBand <= 4)) e.priceBand = "Pick a price band.";
  if (b.pricePerHeadMinor !== undefined && b.pricePerHeadMinor !== null && !(Number.isInteger(b.pricePerHeadMinor) && b.pricePerHeadMinor > 0 && b.pricePerHeadMinor <= LIMITS.pricePerHeadMinor)) e.pricePerHeadMinor = "Use whole shillings, like 1800.";
  if (b.groupCapacity !== undefined && b.groupCapacity !== null && !(Number.isInteger(b.groupCapacity) && b.groupCapacity >= 2 && b.groupCapacity <= LIMITS.groupCapacity)) e.groupCapacity = "Use a number of people, 2 or more.";
  if (b.ageLimit !== undefined && b.ageLimit !== null && !(Number.isInteger(b.ageLimit) && b.ageLimit >= 0 && b.ageLimit <= 25)) e.ageLimit = "Use an age from 0 to 25, or leave it blank.";
  if (b.description !== undefined && b.description !== null && b.description.length > LIMITS.description) e.description = `Keep it under ${LIMITS.description} characters.`;
  if (b.description && /(\+?\d[\d\s-]{8,}\d)/.test(b.description)) e.description = "Put numbers in the contact fields, not the description.";
  for (const k of ["parkingNote", "securityNote"] as const) {
    const v = b[k];
    if (v !== undefined && v !== null && v.length > LIMITS.note) e[k] = `Keep it under ${LIMITS.note} characters.`;
  }
  if (b.tags !== undefined) {
    if (b.tags.length > LIMITS.tags) e.tags = `Pick at most ${LIMITS.tags}.`;
    else if (b.tags.some((t) => !tagSlugs.includes(t))) e.tags = "One of those tags is not on our list.";
  }
  return e;
}

/** Blank text fields are sent as null (cleared), never as "". */
export const blankToNull = (s: string): string | null => (s.trim() ? s.trim() : null);

/** "@SaffronYard" → "saffronyard"; the stored handle has no @. */
export const normHandle = (s: string) => s.trim().replace(/^@/, "").toLowerCase();

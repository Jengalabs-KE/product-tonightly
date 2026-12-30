/**
 * The verification queue (X1, flow F-11): urgency order, evidence highlighting and the shape of a
 * candidate the console expects.
 *
 * Candidate shape (the console's contract with the writers: discovery B26, the finder B28, user
 * reports). `candidates.fields` holds the normalised fields named in FIELD_ORDER for its kind.
 * `candidates.evidence` is:
 *   { text?: string,          what the source said, as read (page excerpt, poster text, feed item)
 *     url?: string,           the page or post it came from
 *     poster_url?: string,    a link to the poster (never re-hosted without consent)
 *     notes?: string[],       what the writer wants the curator to know before deciding (a takedown note is a warning)
 *     organiser_contact?: string, a public business contact for "Ask the organiser"
 *     fields?: { [field]: { quote: string } | string } }   the words each field was read from
 */

import { show } from "./format.ts";
import { FIELD_NAME, inWords } from "./words.ts";

export interface QueueRow {
  id: string;
  urgent: boolean;
  due_by: string;
  created_at: string;
  state: string;
  starts_at: string | null;
  kind: string | null;
}

export const URGENT_WINDOW_H = 48;

/** Urgent if the writer said so, or the event now starts within 48 hours (the clock moves on). */
export function isUrgent(row: Pick<QueueRow, "urgent" | "starts_at">, now: Date = new Date()): boolean {
  if (row.urgent) return true;
  if (!row.starts_at) return false;
  const t = new Date(row.starts_at).getTime();
  if (Number.isNaN(t)) return false; // a writer's malformed date: not urgent, never a crash
  return t >= now.getTime() - 6 * 3_600_000 && t <= now.getTime() + URGENT_WINDOW_H * 3_600_000;
}

/** Events in the next 48 hours first (soonest start first), then by due time, then oldest first. */
export function sortQueue<T extends QueueRow>(rows: readonly T[], now: Date = new Date()): T[] {
  return [...rows].sort((a, b) => {
    const ua = isUrgent(a, now);
    const ub = isUrgent(b, now);
    if (ua !== ub) return ua ? -1 : 1;
    if (ua && ub && a.starts_at && b.starts_at && a.starts_at !== b.starts_at) {
      return new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime();
    }
    const d = new Date(a.due_by).getTime() - new Date(b.due_by).getTime();
    if (d !== 0) return d;
    return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
  });
}

export const FIELD_ORDER: Record<string, string[]> = {
  event: [
    "title", "category", "starts_at", "ends_at", "venue_text", "place_id", "organiser_name", "price_from_minor",
    "currency", "ticket_url", "age_limit", "dress_code", "performers", "description", "status",
  ],
  place: [
    "name", "category", "subcategory", "address", "lat", "lng", "phone", "whatsapp", "website", "instagram",
    "hours", "status", "opens_on", "price_band", "price_per_head_minor", "booking_method", "description",
  ],
  venue_change: ["place_id", "type", "effective_date", "opens_on"],
  deal: ["place_id", "title", "terms", "days", "valid_from", "valid_to"],
};

/** Fields a curator may correct before publishing (the API refuses anything else). */
export const EDITABLE: Record<string, string[]> = {
  event: [
    "title", "category", "starts_at", "ends_at", "venue_text", "organiser_name", "price_from_minor", "ticket_url",
    "age_limit", "dress_code", "description", "status",
  ],
  place: [
    "name", "category", "subcategory", "address", "phone", "whatsapp", "website", "instagram", "status", "opens_on",
    "price_band", "price_per_head_minor", "booking_method", "description",
  ],
  venue_change: ["type", "effective_date", "opens_on"],
  deal: ["title", "terms", "valid_from", "valid_to"],
};

export function orderedFields(kind: string | null, fields: Record<string, unknown>): string[] {
  const order = FIELD_ORDER[kind ?? ""] ?? [];
  const rest = Object.keys(fields).filter((k) => !order.includes(k) && k !== "source_url").sort();
  return [...order.filter((k) => k in fields), ...rest];
}

export interface Evidence {
  text?: string;
  url?: string;
  poster_url?: string;
  organiser_contact?: string;
  /** A duplicate question from the one-record job: the two places it names. */
  keep_id?: string;
  hide_id?: string;
  next_step?: string;
  /** Shown at the top. Only the takedown notes are a red warning (isTakedownNote). */
  notes: string[];
  fields: Record<string, string>;
}

/** "may be a removed listing: ..." and "the venue may be a removed listing: ..." (discovery's writer.py, migration pf18_01). */
export const isTakedownNote = (note: string): boolean => note.includes("may be a removed listing");

export function parseEvidence(raw: unknown): Evidence {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const fields: Record<string, string> = {};
  const f = o.fields && typeof o.fields === "object" ? (o.fields as Record<string, unknown>) : {};
  for (const [k, v] of Object.entries(f)) {
    if (typeof v === "string" && v.trim()) fields[k] = v;
    else if (v && typeof v === "object" && typeof (v as { quote?: unknown }).quote === "string") fields[k] = (v as { quote: string }).quote;
  }
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v : undefined);
  return {
    text: str(o.text), url: str(o.url), poster_url: str(o.poster_url), organiser_contact: str(o.organiser_contact),
    keep_id: str(o.keep_id), hide_id: str(o.hide_id), next_step: str(o.next_step),
    notes: (Array.isArray(o.notes) ? o.notes : [o.notes]).flatMap((n) => str(n) ?? []), fields,
  };
}

export interface Segment {
  text: string;
  field?: string;
}

/**
 * Splits the source text into plain and highlighted pieces: each field's quote is marked where it
 * first appears (case-insensitive). Overlapping quotes keep the one that starts first.
 */
export function highlightEvidence(text: string, quotes: Record<string, string>): Segment[] {
  const lower = text.toLowerCase();
  const hits: { start: number; end: number; field: string }[] = [];
  for (const [field, quote] of Object.entries(quotes)) {
    const q = quote.trim().toLowerCase();
    if (!q) continue;
    const start = lower.indexOf(q);
    if (start >= 0) hits.push({ start, end: start + q.length, field });
  }
  hits.sort((a, b) => a.start - b.start || b.end - a.end);
  const out: Segment[] = [];
  let at = 0;
  for (const h of hits) {
    if (h.start < at) continue;
    if (h.start > at) out.push({ text: text.slice(at, h.start) });
    out.push({ text: text.slice(h.start, h.end), field: h.field });
    at = h.end;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}

/** Plain words for the reason codes plan/02 allows on a queue item. */
export const REASON_LABELS: Record<string, string> = {
  mid_confidence: "Confidence 0.60–0.90",
  new_venue: "New venue",
  opening_soon: "Opening soon",
  closure: "Closure",
  new_source: "New source (first 20)",
  payment_to_personal_number: "Pays a personal number",
  age_18_imagery: "18+ imagery",
  private_party_like: "Looks like a private party",
  children: "Aimed at children",
  free_at_new_venue: "Free event at a new venue",
  paid_business_event_unknown_organiser: "Paid business event, unknown organiser",
  government_or_brand_claim: "Claims a government or brand partner",
  finder_write_back: "Found by Tilly",
  user_report: "User report",
};

/** Reasons that mean "a person must look", whatever the score (plan/03 section 10.1). */
export const ALWAYS_HUMAN = new Set([
  "new_venue", "opening_soon", "closure", "new_source", "payment_to_personal_number", "age_18_imagery",
  "private_party_like", "children", "free_at_new_venue", "paid_business_event_unknown_organiser",
  "government_or_brand_claim", "finder_write_back",
]);

export const REJECT_REASONS = [
  "Duplicate of a listing we have",
  "Not a real event or place",
  "Wrong or unclear date",
  "Looks like a scam (payment to a personal number)",
  "Private party, not public",
  "Not suitable (children or explicit content)",
  "The organiser or venue opted out",
  "Past event",
] as const;

/** Stored in cents, shown and typed in whole money (shillings). */
export const PRICE_FIELDS: readonly string[] = ["price_from_minor", "price_per_head_minor"];
/** Stored in world time, shown and typed in Nairobi time. The other dates are days only, with no time zone. */
export const TIME_FIELDS: readonly string[] = ["starts_at", "ends_at"];
const NAIROBI = "+03:00"; // UTC+3 all year
const NAIROBI_MS = 3 * 3_600_000;

/** What the edit box holds for a stored value: the same money and the same clock the page shows. */
export function editText(field: string, value: unknown): string {
  const text = show(value);
  if (text === "—") return "";
  if (PRICE_FIELDS.includes(field)) {
    const n = Number(text);
    return Number.isFinite(n) ? String(n / 100) : text;
  }
  if (TIME_FIELDS.includes(field)) {
    const t = new Date(text).getTime();
    return Number.isNaN(t) ? text : new Date(t + NAIROBI_MS).toISOString().slice(0, 16);
  }
  return text;
}

/** Edits typed in the form arrive as text; turn each into the value type the field holds. */
export function coerceEdit(field: string, raw: string): unknown {
  const v = raw.trim();
  if (v === "") return null;
  const name = inWords(FIELD_NAME, field);
  const label = name.charAt(0).toUpperCase() + name.slice(1);
  const price = PRICE_FIELDS.includes(field);
  if (price || ["age_limit", "price_band", "group_capacity"].includes(field)) {
    const n = Number(v.replace(/[, ]/g, ""));
    if (!Number.isFinite(n)) throw new Error(`${label}: give a number.`);
    return Math.round(price ? n * 100 : n);
  }
  if (TIME_FIELDS.includes(field)) {
    // 05/03/2027 is 5 March to the person typing and 3 May to the computer: ask, never guess.
    if (!/^\d{4}-\d{2}-\d{2}(T|\s|$)/.test(v)) throw new Error(`${label}: write the year first, like 2027-03-05T19:00`);
    // A time with no zone is Nairobi time, however it is written. A day alone is refused: the computer would add 3 AM.
    const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(Z|[+-]\d{2}:\d{2})?$/i.exec(v);
    if (!m) throw new Error(`${label}: write the day and the time, like 2027-03-05T19:00`);
    const d = new Date(`${m[1]}T${m[2]}${m[3]?.toUpperCase() ?? NAIROBI}`);
    if (Number.isNaN(d.getTime())) throw new Error(`${label}: give a date and a time.`);
    return d.toISOString();
  }
  return v;
}

/** The edits to send: only boxes whose text differs from what they held when they opened. */
export function changedEdits(fields: Record<string, unknown>, typed: Record<string, string>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(typed)) {
    if (v.trim() !== "" && v !== editText(k, fields[k])) out[k] = coerceEdit(k, v);
  }
  return out;
}

/**
 * A checked submission becomes a candidate in the verification queue (plan/03 10.1, plan/01 3.1).
 *
 * Every submission is checked by a person: the `submissions` source is human-only. The reason codes
 * tell the curator why, using the "always human" list: new venues, 18+ with a poster, children,
 * anything that looks like a private party, a request to pay a personal M-Pesa number, claims of a
 * government or brand partnership, paid business events with no organiser, free events at a venue
 * we do not list. The candidate's fields use the names the console expects (apps/admin, B21).
 */
import type { EventFields, PlaceFields } from "@tonightly/contracts";
import type { Tx } from "../../lib/db";

export const URGENT_HOURS = 48;

const PRIVATE_PARTY = /\b(birthday|house ?party|my (place|house|crib)|rsvp|surprise party|bring a friend|bash at)\b/i;
const CHILDREN = /\b(kids?|children|child|family fun( day)?|toddlers?)\b/i;
const PERSONAL_PAYMENT = /\b(send|pay|lipa|m-?pesa|till)\b[^\n]{0,40}(\+?254|0)7\d{2}[ -]?\d{3}[ -]?\d{3}/i;
/**
 * Phone numbers, removed from evidence: a private person's number is never kept. Kenyan mobiles
 * (07.., 01.., +254 7.., 254 (0) 1..), Nairobi landlines (020 ...), and any number written with a "+"
 * country code, with spaces, dashes or brackets between the digits. Dates ("2026-12-12") and prices
 * ("1 000 - 2 500") are left alone.
 */
const SEP = "[\\s().-]*";
const PHONE = new RegExp(
  [
    `(?:\\+?254${SEP}(?:\\(0\\)${SEP})?|\\(?0)[17](?:${SEP}\\d){8}(?!\\d)`,
    `\\(?020\\)?${SEP}\\d(?:${SEP}\\d){6}(?!\\d)`,
    `\\+\\d{1,3}${SEP}(?:\\(0\\)${SEP})?\\d(?:${SEP}\\d){6,11}(?!\\d)`,
  ].join("|"),
  "g",
);
const EVIDENCE_TEXT_MAX = 600;
const BRAND_CLAIM = /\b(ministry of|county government|government of kenya|official partner|in partnership with|sponsored by|powered by)\b/i;

export interface QueueInput {
  kind: "event" | "place";
  submissionId: string;
  cityId: string | null;
  fields: EventFields | PlaceFields;
  /** What was sent and read: the curator sees this as the evidence. */
  link: string | null;
  text: string | null;
  posterPath: string | null;
  confidence: number | null;
  fieldEvidence: Record<string, string>;
  readerFlags: string[];
}

export function reasonCodes(q: QueueInput): string[] {
  const words = [q.text ?? "", ...Object.values(q.fields).filter((v): v is string => typeof v === "string")].join("\n");
  const codes = new Set<string>(q.readerFlags);
  if (q.kind === "place") codes.add("new_venue");
  if (q.kind === "event") {
    const f = q.fields as EventFields;
    if ((f.ageLimit ?? 0) >= 18 && q.posterPath) codes.add("age_18_imagery");
    if (f.category === "family" || CHILDREN.test(words)) codes.add("children");
    if (f.priceFromMinor === 0 && !f.placeId) codes.add("free_at_new_venue");
    if (f.category === "business" && (f.priceFromMinor ?? 0) > 0 && !f.organiser) codes.add("paid_business_event_unknown_organiser");
  }
  if (PRIVATE_PARTY.test(words)) codes.add("private_party_like");
  if (PERSONAL_PAYMENT.test(words)) codes.add("payment_to_personal_number");
  if (BRAND_CLAIM.test(words)) codes.add("government_or_brand_claim");
  if (!codes.size) codes.add("mid_confidence");
  return [...codes].sort();
}

function candidateFields(q: QueueInput): Record<string, unknown> {
  if (q.kind === "event") {
    const f = q.fields as EventFields;
    return dropEmpty({
      title: f.title, category: f.category, starts_at: f.startsAt, ends_at: f.endsAt, venue_text: f.venueName, place_id: f.placeId,
      organiser_name: f.organiser, price_from_minor: f.priceFromMinor, currency: f.currency ?? (f.priceFromMinor !== undefined ? "KES" : undefined),
      ticket_url: f.ticketUrl, age_limit: f.ageLimit, dress_code: f.dressCode, performers: f.performers, description: f.description,
      city_id: q.cityId ?? undefined,
    });
  }
  const f = q.fields as PlaceFields;
  return dropEmpty({
    // B21's publish reads the area as `locality`.
    name: f.name, category: f.category, subcategory: f.subcategory, address: f.address, locality: f.areaName, lat: f.lat, lng: f.lng,
    phone: f.phone, website: f.website, instagram: f.instagram, description: f.description, city_id: q.cityId ?? undefined,
  });
}

function dropEmpty(o: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null));
}

const HOUR = 3600_000;
/** Kenya keeps East Africa Time all year (no daylight saving). */
const NAIROBI_OFFSET = 3 * HOUR;

/**
 * When a person must look at it (plan/03 10.1): an event starting within 48 hours within 2 working
 * hours (09:00 to 23:00 Nairobi); anything else by 23:00 the same day, or the next day's 23:00
 * when it arrives after 21:00.
 */
export function dueBy(nowMs: number, urgent: boolean): Date {
  const local = nowMs + NAIROBI_OFFSET;
  const midnight = local - (((local % (24 * HOUR)) + 24 * HOUR) % (24 * HOUR));
  const open = midnight + 9 * HOUR;
  const close = midnight + 23 * HOUR;
  if (!urgent) return new Date((local < midnight + 21 * HOUR ? close : close + 24 * HOUR) - NAIROBI_OFFSET);
  let t = local < open ? open : local >= close ? open + 24 * HOUR : local;
  const dayClose = t >= open + 24 * HOUR ? close + 24 * HOUR : close;
  const left = 2 * HOUR - (dayClose - t);
  t = left <= 0 ? t + 2 * HOUR : dayClose + 10 * HOUR + left;
  return new Date(t - NAIROBI_OFFSET);
}

export function evidenceText(text: string | null): string | undefined {
  if (!text) return undefined;
  const clean = text.replace(PHONE, "[number removed]").trim();
  return clean.length > EVIDENCE_TEXT_MAX ? `${clean.slice(0, EVIDENCE_TEXT_MAX - 1)}…` : clean;
}

/** Writes the candidate and its queue row; returns the candidate's ID. */
export async function queueSubmission(tx: Tx, q: QueueInput): Promise<string> {
  const [src] = await tx<{ id: string }[]>`select id from public.sources where key = 'submissions'`;
  if (!src) throw new Error("the submissions source is missing (migration b31_02)");
  let matchId: string | null = null;
  if (q.kind === "place") {
    const name = (q.fields as PlaceFields).name ?? "";
    // `for share` holds the match until the candidate is saved: a takedown in progress is waited for
    // (and its place is then not matched), a later one waits for us and clears the candidate. The
    // database does not store a candidate matched to a removed place, so the insert would return nothing.
    const [m] = await tx<{ id: string }[]>`
      select id from public.places where listing_status = 'live' and lower(name) = lower(${name})
         and city_id is not distinct from ${q.cityId}::uuid
       order by last_verified desc nulls last limit 1
         for share`;
    matchId = m?.id ?? null;
  }
  const evidence = dropEmpty({
    // What was sent, with phone numbers taken out and kept short (it may be copied to the listing's source).
    text: evidenceText(q.text),
    url: q.link ?? undefined,
    // Staff open the poster with GET /staff/submissions/:id/poster (a 10-minute link); never re-hosted
    // without the submitter's consent. The file name is not used here: it carries the account ID.
    poster_submission_id: q.posterPath ? q.submissionId : undefined,
    fields: Object.keys(q.fieldEvidence).length
      ? Object.fromEntries(Object.entries(q.fieldEvidence).map(([k, v]) => [k, { quote: evidenceText(v) }]))
      : undefined,
    sent_by: "a Tonightly user",
  });
  const [c] = await tx<{ id: string }[]>`
    insert into public.candidates (kind, fields, evidence, source_id, confidence, decision, match_id, match_score)
    values (${q.kind}, ${tx.json(candidateFields(q) as never)}, ${tx.json(evidence as never)}, ${src.id},
            ${q.confidence ?? 0.5}, 'queued', ${matchId}, ${matchId ? 1 : null})
    returning id`;
  const startsAt = q.kind === "event" ? (q.fields as EventFields).startsAt : undefined;
  const [n] = await tx<{ now: number }[]>`select (extract(epoch from now()) * 1000)::float8 as now`;
  const urgent = startsAt !== undefined && Date.parse(startsAt) < n!.now + URGENT_HOURS * HOUR;
  await tx`insert into public.verification_queue (candidate_id, reason_codes, urgent, due_by)
           values (${c!.id}, ${reasonCodes(q)}::text[], ${urgent}, ${dueBy(n!.now, urgent)})`;
  return c!.id;
}

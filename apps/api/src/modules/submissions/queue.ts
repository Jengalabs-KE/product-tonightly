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
const CHILDREN = /\b(kids?|children|child|family fun|toddlers?|under[- ]?1[0-8]s?)\b/i;
const PERSONAL_PAYMENT = /\b(send|pay|lipa|m-?pesa|till)\b[^\n]{0,40}(\+?254|0)7\d{2}[ -]?\d{3}[ -]?\d{3}/i;
const BRAND_CLAIM = /\b(ministry of|county government|government of kenya|official partner|in partnership with|sponsored by|powered by)\b/i;

export interface QueueInput {
  kind: "event" | "place";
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
      status: "scheduled",
    });
  }
  const f = q.fields as PlaceFields;
  return dropEmpty({
    name: f.name, category: f.category, subcategory: f.subcategory, address: f.address, area_name: f.areaName, lat: f.lat, lng: f.lng,
    phone: f.phone, website: f.website, instagram: f.instagram, description: f.description, status: "unverified",
  });
}

function dropEmpty(o: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null));
}

/** Writes the candidate and its queue row; returns the candidate's ID. */
export async function queueSubmission(tx: Tx, q: QueueInput): Promise<string> {
  const [src] = await tx<{ id: string }[]>`select id from public.sources where key = 'submissions'`;
  if (!src) throw new Error("the submissions source is missing (migration b31_02)");
  let matchId: string | null = null;
  if (q.kind === "place") {
    const name = (q.fields as PlaceFields).name ?? "";
    const [m] = await tx<{ id: string }[]>`
      select id from public.places where listing_status = 'live' and lower(name) = lower(${name}) order by last_verified desc nulls last limit 1`;
    matchId = m?.id ?? null;
  }
  const evidence = dropEmpty({
    text: q.text ?? undefined,
    url: q.link ?? undefined,
    // Staff open it through the console; it is never re-hosted without the submitter's consent.
    poster_path: q.posterPath ? `posters/${q.posterPath}` : undefined,
    fields: Object.keys(q.fieldEvidence).length ? Object.fromEntries(Object.entries(q.fieldEvidence).map(([k, v]) => [k, { quote: v }])) : undefined,
    sent_by: "a Tonightly user",
  });
  const [c] = await tx<{ id: string }[]>`
    insert into public.candidates (kind, fields, evidence, source_id, confidence, decision, match_id, match_score)
    values (${q.kind}, ${tx.json(candidateFields(q) as never)}, ${tx.json(evidence as never)}, ${src.id},
            ${q.confidence ?? 0.5}, 'queued', ${matchId}, ${matchId ? 1 : null})
    returning id`;
  const startsAt = q.kind === "event" ? (q.fields as EventFields).startsAt : undefined;
  // Due within 2 hours if the event starts within 48 hours; the same day otherwise (by 23:00 Nairobi,
  // or the next day's 23:00 when the evening is already late).
  await tx`
    insert into public.verification_queue (candidate_id, reason_codes, urgent, due_by)
    select ${c!.id}, ${reasonCodes(q)}::text[], u.urgent,
           case when u.urgent then now() + interval '2 hours'
                when (now() at time zone 'Africa/Nairobi')::time < time '21:00'
                  then ((now() at time zone 'Africa/Nairobi')::date + time '23:00') at time zone 'Africa/Nairobi'
                else ((now() at time zone 'Africa/Nairobi')::date + 1 + time '23:00') at time zone 'Africa/Nairobi' end
      from (select coalesce(${startsAt ?? null}::timestamptz < now() + make_interval(hours => ${URGENT_HOURS}), false) as urgent) u`;
  return c!.id;
}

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
/**
 * Asking to pay a person (T51, plan/18 section 2c), in English, Swahili and Sheng: "M-Pesa 07..",
 * "send money to", "tuma kwa 07..", "nitumie", "lipa kwa simu", Pochi la Biashara. A Paybill, a business
 * Till or Buy Goods is a business route and is fine, unless the "till" is itself a phone number.
 * Same rule as services/discovery/src/discovery/privacy.py (asks_personal_mpesa).
 */
const PAY_WORDS =
  /\bm-?pesa\b|\bsend\s+(?:the\s+)?(?:money|cash|payment|pesa|ksh|kes|\d)|\bsend\s+to\b|\bpay\s+(?:to|via|on|through|using)\b|\b(?:ni)?tum(?:a|ia|ie)\b|\blipa\b|\bpochi\b|\bpersonal\s+(?:number|till|line)\b/gi;
const BUSINESS_PAY = /pay\s*bill|\btill\b|buy\s*goods|business\s+(?:number|no)|account\s*(?:no|number|name)?/i;
const BUSINESS_LABEL_END = /(?:pay\s*bill|\btill|buy\s*goods)\s*(?:no\.?|number|#)?\s*[:.-]?\s*$/i;
const PERSONAL_TILL = /\bpersonal\s+till\b|\bpochi\s+la\s+biashara\b/i;
const PAY_BEFORE = /\b(?:pay|send|lipa|tuma)\s*(?:to|kwa|on|via)?\s*[:-]?\s*$/i;
const PAY_WINDOW = 60;
/**
 * Phone numbers, removed from evidence: a private person's number is never kept. Kenyan mobiles
 * (07.., 01.., +254 7.., 254 (0) 1..), Nairobi landlines (020 ...), and any number written with a "+"
 * country code, with spaces, dashes or brackets between the digits. Dates ("2026-12-12") and prices
 * ("1 000 - 2 500") are left alone.
 */
const SEP = "[\\s()./-]*";
const PHONE = new RegExp(
  [
    `(?:\\+?254${SEP}(?:\\(0\\)${SEP})?|\\(?0)[17](?:${SEP}\\d){8}(?!\\d)`,
    `\\(?020\\)?${SEP}\\d(?:${SEP}\\d){6}(?!\\d)`,
    `\\+\\d{1,3}${SEP}(?:\\(0\\)${SEP})?\\d(?:${SEP}\\d){6,11}(?!\\d)`,
  ].join("|"),
  "g",
);
const EVIDENCE_TEXT_MAX = 600;

function phoneSpans(text: string): [number, number][] {
  return [...text.matchAll(new RegExp(PHONE.source, "g"))].map((m) => [m.index!, m.index! + m[0].length]);
}

export function removePhones(text: string): string {
  return text.replace(new RegExp(PHONE.source, "g"), "[number removed]");
}

/** True when the words ask for payment to a personal number or till. */
export function asksPersonalPayment(text: string): boolean {
  const phones = phoneSpans(text);
  if (!phones.length) return false;
  if (PERSONAL_TILL.test(text)) return true;
  if (phones.some(([s]) => BUSINESS_LABEL_END.test(text.slice(Math.max(0, s - 30), s)))) return true;
  if (phones.some(([s]) => PAY_BEFORE.test(text.slice(Math.max(0, s - 20), s)))) return true; // "Pay 0712 345 678"
  for (const m of text.matchAll(new RegExp(PAY_WORDS.source, "gi"))) {
    const start = m.index!;
    const end = start + m[0].length;
    for (const [s, e] of phones) {
      if (s >= end && s <= end + PAY_WINDOW) {
        const between = text.slice(end, s);
        if (BUSINESS_LABEL_END.test(between) || !BUSINESS_PAY.test(between)) return true;
      } else if (start >= e && start <= e + 20 && !BUSINESS_PAY.test(text.slice(e, start))) {
        return true; // "0712 345 678 (M-Pesa)"
      }
    }
  }
  return false;
}

/**
 * Not an official ticket page (T51): messaging apps, link shorteners and link-in-bio pages, social
 * profiles or posts, and any link carrying a phone number or a till. Same lists as discovery's
 * privacy.ticket_link.
 */
const NOT_TICKET_HOSTS = [
  "wa.me", "whatsapp.com", "t.me", "telegram.me", "telegram.org", "telegram.dog", "m.me", "signal.me", "signal.group",
  "bit.ly", "bitly.com", "tinyurl.com", "t.co", "goo.gl", "ow.ly", "buff.ly", "is.gd", "cutt.ly", "rebrand.ly", "shorturl.at",
  "tiny.cc", "rb.gy", "t.ly", "s.id", "lnkd.in", "shorte.st", "v.gd", "linktr.ee", "beacons.ai", "bio.link", "linkin.bio",
  "lnk.bio", "tap.bio",
  "instagram.com", "instagr.am", "facebook.com", "fb.com", "fb.me", "tiktok.com", "x.com", "twitter.com", "snapchat.com",
  "threads.net", "youtube.com", "youtu.be",
];
const PAY_IN_URL = /(?:till|paybill|pay-bill|m-?pesa|lipa|pochi|send-?money)\W{0,3}\d{5,}/i;

function decoded(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** The link if it is an official ticket page (the ticket site's event page, or the venue's or organiser's own site). */
export function officialTicketUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return undefined;
  }
  if ((u.protocol !== "https:" && u.protocol !== "http:") || u.username || u.password) return undefined;
  const host = u.hostname.toLowerCase().replace(/\.$/, "").replace(/^www\./, "");
  if (NOT_TICKET_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) return undefined;
  const rest = decoded(`${u.pathname}?${u.search}#${u.hash}`);
  if (PAY_IN_URL.test(rest) || phoneSpans(rest.replace(/[=&/?#,;:_+]/g, " ")).length) return undefined;
  return url.trim();
}

/**
 * The event fields as they may be kept and shown: phone numbers taken out of every text field, and the
 * ticket link only if it is an official page. `personalPayment` is true when the words ask to pay a
 * person; with no official ticket page the event then has no payment route (T51).
 */
export function safeEventFields(f: EventFields, text: string | null = null): { fields: EventFields; personalPayment: boolean; linkRemoved: boolean } {
  const words = [text ?? "", ...Object.entries(f).filter(([k, v]) => k !== "ticketUrl" && typeof v === "string").map(([, v]) => v as string)];
  if (Array.isArray(f.performers)) words.push(...f.performers.filter((p): p is string => typeof p === "string"));
  const personalPayment = asksPersonalPayment(words.join("\n"));
  const ticketUrl = officialTicketUrl(f.ticketUrl);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(f)) {
    if (k === "ticketUrl") continue;
    if (typeof v === "string") out[k] = removePhones(v);
    else if (Array.isArray(v)) out[k] = v.map((x) => (typeof x === "string" ? removePhones(x) : x));
    else out[k] = v;
  }
  if (ticketUrl) out.ticketUrl = ticketUrl;
  return { fields: out as EventFields, personalPayment, linkRemoved: !!f.ticketUrl && !ticketUrl };
}

/** True for a link that carries a phone number (wa.me/2547.., tel:, ?phone=07..): a personal contact. */
function linkHasPhone(url: string): boolean {
  return phoneSpans(decoded(url).replace(/[=&/?#,;:_+]/g, " ")).length > 0;
}

function cleanValue(v: unknown): unknown {
  if (typeof v === "string") return removePhones(v);
  if (Array.isArray(v)) return v.map(cleanValue);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, cleanValue(x)]));
  return v;
}

export interface DraftInput {
  link?: string | null;
  text?: string | null;
  readFrom: string;
  extracted: { fields?: Record<string, unknown>; confidence?: number; evidence?: Record<string, string>; flags?: string[] } | null;
}

/**
 * What a draft may keep in its stored `payload` and `extracted` (T51, Kenya Data Protection Act): no phone
 * number anywhere. The request to pay a person is worked out from the raw words first, and kept as
 * `payload.personalPayment`, so cleaning cannot hide it from the curator. Pure: it is the exact object written.
 */
export function cleanDraftForStorage(d: DraftInput): {
  payload: { link?: string; text?: string; readFrom: string; personalPayment: boolean };
  extracted: DraftInput["extracted"];
} {
  const ex = d.extracted;
  const exFields = (ex?.fields ?? {}) as Record<string, unknown>;
  const rawTicket = typeof exFields.ticketUrl === "string" ? exFields.ticketUrl : undefined;
  const words = [
    d.text ?? "",
    ...Object.entries(exFields).filter(([k, v]) => k !== "ticketUrl" && typeof v === "string").map(([, v]) => v as string),
    ...Object.values(ex?.evidence ?? {}),
  ];
  let personalPayment = asksPersonalPayment(words.join("\n"));
  if (ex?.flags?.includes("personal_mpesa")) personalPayment = true;
  // A contact link (WhatsApp, a number in the URL) as the ticket link is a personal pay route too.
  if (rawTicket && !officialTicketUrl(rawTicket)) personalPayment = true;
  const keepLink = d.link && !linkHasPhone(d.link) ? d.link : undefined;
  if (d.link && !keepLink) personalPayment = personalPayment || /\bwa\.me\b|whatsapp\.com|^tel:|^sms:/i.test(d.link) || linkHasPhone(d.link);
  const extracted = ex
    ? {
        ...ex,
        fields: Object.fromEntries(
          Object.entries(exFields)
            .filter(([k]) => k !== "ticketUrl")
            .map(([k, v]) => [k, cleanValue(v)])
            .concat(rawTicket && officialTicketUrl(rawTicket) ? [["ticketUrl", rawTicket]] : []),
        ),
        evidence: ex.evidence ? (cleanValue(ex.evidence) as Record<string, string>) : ex.evidence,
      }
    : null;
  return {
    payload: {
      ...(keepLink ? { link: keepLink } : {}),
      ...(d.text ? { text: removePhones(d.text) } : {}),
      readFrom: d.readFrom,
      personalPayment,
    },
    extracted,
  };
}

/**
 * The fields kept in `payload.fields` once sent: an event's through safeEventFields (numbers out, ticket
 * link official or none); a place's with numbers out of every text field except `phone`, the venue's own
 * business line that the submitter typed into the phone box. `personalPayment` is the earlier flag or this one.
 */
export function cleanConfirmedFields(
  kind: "event" | "place",
  fields: EventFields | PlaceFields,
  earlierPersonalPayment: boolean,
): { kept: EventFields | PlaceFields; personalPayment: boolean } {
  if (kind === "event") {
    const s = safeEventFields(fields as EventFields);
    return { kept: s.fields, personalPayment: earlierPersonalPayment || s.personalPayment };
  }
  const entries = Object.entries(fields).map(([k, v]) => [k, k === "phone" || k === "website" || k === "instagram" ? v : cleanValue(v)]);
  const words = Object.entries(fields).filter(([k, v]) => k !== "phone" && typeof v === "string").map(([, v]) => v as string).join("\n");
  return { kept: Object.fromEntries(entries) as PlaceFields, personalPayment: earlierPersonalPayment || asksPersonalPayment(words) };
}

const BRAND_CLAIM =/\b(ministry of|county government|government of kenya|official partner|in partnership with|sponsored by|powered by)\b/i;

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
  /** Worked out from the raw words at create (the stored text has its numbers removed). */
  personalPayment?: boolean;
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
  if (q.personalPayment || asksPersonalPayment(words)) codes.add("payment_to_personal_number");
  // A WhatsApp, phone or number-carrying "ticket link" is a personal pay route too.
  if (q.kind === "event" && (q.fields as EventFields).ticketUrl && !officialTicketUrl((q.fields as EventFields).ticketUrl))
    codes.add("payment_to_personal_number");
  if (BRAND_CLAIM.test(words)) codes.add("government_or_brand_claim");
  if (!codes.size) codes.add("mid_confidence");
  return [...codes].sort();
}

function candidateFields(q: QueueInput): Record<string, unknown> {
  if (q.kind === "event") {
    // No number in any field the curator sees or publishing copies, and an official ticket link or none.
    const f = safeEventFields(q.fields as EventFields).fields;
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
    // A link that carries a phone number (wa.me/2547.., tel:) is a personal contact: not kept.
    url: q.link && !phoneSpans(decoded(q.link).replace(/[=&/?#,;:_+]/g, " ")).length ? q.link : undefined,
    // Staff open the poster with GET /staff/submissions/:id/poster (a 10-minute link); never re-hosted
    // without the submitter's consent. The file name is not used here: it carries the account ID.
    poster_submission_id: q.posterPath ? q.submissionId : undefined,
    fields: Object.keys(q.fieldEvidence).length
      ? Object.fromEntries(Object.entries(q.fieldEvidence).map(([k, v]) => [k, { quote: evidenceText(v) }]))
      : undefined,
    sent_by: "a Plansy user",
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

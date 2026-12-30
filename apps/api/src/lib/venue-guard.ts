/**
 * pt4: during the friends' test nothing may reach a real venue.
 *
 * The rule, in one place: a venue may be booked or contacted only when it is made-up (on the demo list,
 * its name ends "(demo)") AND every contact it has is in the reserved made-up range. On whenever the
 * tester setting is on (TESTER_CODES=on). There is no switch that lets a real venue through while it is.
 *
 * It is checked at the last point before something leaves:
 *   - `venueOutlet`, around the whole API: every JSON answer and every redirect. A real venue's number,
 *     links and message texts are taken out here, whichever route built the answer.
 *   - `guardAnswer`, for each line of the streamed Ask (a stream never passes the outlet as one body).
 *   - `mayRemind`, for each reminder as it is sent: none asks a tester to call a real venue.
 *   - `venueVerdicts`, for the booking agent's own send, and `requireMadeUp`, for every write that starts a booking,
 *     asks the desk, or sets an alert. A refused write says so in plain words.
 *   - config.ts refuses to start when a real sender (WhatsApp, SMS, email, calls) is set up with testers on.
 * `test/venue-guard.test.ts` keeps the list of ways out and fails when a new one is not on it.
 *
 * The other direction (a made-up place reaching real people) is pf20's work, not this file's.
 */
import type { Context, MiddlewareHandler } from "hono";
import { TEST_NO_BOOKING } from "@tonightly/contracts";
import type { Deps } from "../deps";
import type { Tx } from "./db";
import { ApiError } from "./errors";

export const venueGuardOn = (deps: { config?: { testerCodes?: boolean } }): boolean => deps.config?.testerCodes === true;

export const noBookingInTest = () => new ApiError(409, "conflict", TEST_NO_BOOKING);

// What counts as a made-up contact ---------------------------------------------------------------

/** The reserved venue numbers, +254 000 2NNNNN (packages/fixtures/src/phones.ts). No operator has 000. */
const MADE_UP_NUMBER = /^\+?2540002\d{5}$/;
/** Names that can never be registered (RFC 2606). */
const MADE_UP_HOST = /(^|\.)(example|invalid|test|example\.(com|org|net))$/i;

/** True only for a number, link or email address that can reach nobody. */
export function isMadeUpContact(raw: string): boolean {
  const s = raw.trim();
  if (MADE_UP_NUMBER.test(s.replace(/^(tel|sms):/i, "").replace(/[\s()-]/g, ""))) return true;
  const mail = /^(?:mailto:)?[^\s@/?,]+@([^\s@/?,]+)$/i.exec(s);
  if (mail) return MADE_UP_HOST.test(mail[1]!);
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return false;
  }
  if ((u.protocol !== "https:" && u.protocol !== "http:") || u.username || u.password) return false;
  if (u.hostname === "wa.me") return MADE_UP_NUMBER.test(u.pathname.slice(1));
  return MADE_UP_HOST.test(u.hostname);
}

// Which venues may be contacted --------------------------------------------------------------------

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UUIDS = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** For each id that is a place, event or thing to do: may its venue be contacted? Other ids are left out. */
export type Verdicts = ReadonlyMap<string, boolean>;

/** Which of these are made-up. Empty contacts are left out in the query: the driver reads a null in a list as the text "NULL". */
export async function venueVerdicts(tx: Tx, ids: readonly string[]): Promise<Verdicts> {
  const out = new Map<string, boolean>();
  if (!ids.length) return out;
  const rows = await tx<{ id: string; madeUp: boolean; contacts: string[] }[]>`
    select p.id, (d.place_id is not null and p.name ~ '\\(demo\\)$') as made_up, array_remove(array[p.phone, p.whatsapp, p.website]::text[], null) as contacts
      from public.places p left join public.demo_venues d on d.place_id = p.id where p.id = any(${ids as string[]}::uuid[])
    union all
    select e.id, (d.place_id is not null and p.name ~ '\\(demo\\)$'), array_remove(array[p.phone, p.whatsapp, p.website, e.ticket_url]::text[], null)
      from public.events e left join public.places p on p.id = e.place_id left join public.demo_venues d on d.place_id = p.id
     where e.id = any(${ids as string[]}::uuid[])
    union all
    select a.id, (d.place_id is not null and p.name ~ '\\(demo\\)$'), array_remove(array[p.phone, p.whatsapp, p.website, a.booking_url]::text[], null)
      from public.activities a left join public.places p on p.id = a.place_id left join public.demo_venues d on d.place_id = p.id
     where a.id = any(${ids as string[]}::uuid[])`;
  for (const r of rows) out.set(r.id, r.madeUp === true && r.contacts.every((c) => c.trim() === "" || isMadeUpContact(c)));
  return out;
}

/** May this place or event be booked or messaged? Always yes with the tester setting off. */
export async function mayContact(deps: { config?: { testerCodes?: boolean } }, tx: Tx, id: string): Promise<boolean> {
  return !venueGuardOn(deps) || (await venueVerdicts(tx, [id])).get(id) === true;
}

/** Refuses a booking, a desk request or an alert at a real venue while testers are on. */
export async function requireMadeUp(deps: { config?: { testerCodes?: boolean } }, tx: Tx, id: string): Promise<void> {
  if (!(await mayContact(deps, tx, id))) throw noBookingInTest();
}

/** Reminders that send the reader to the venue: to call, to ask for a table, to change one. */
export const VENUE_NUDGES: ReadonlySet<string> = new Set([
  "plan_rsvp_prompt", "plan_helper_request", "plan_self_check", "plan_resize_offer", "plan_booking_handoff", "freed_up",
]);

/** May this reminder go out? One that sends someone to a venue goes only for a made-up one while testers are on. */
export async function mayRemind(deps: { config?: { testerCodes?: boolean } }, tx: Tx, row: { type: string; payload: Record<string, unknown> | null }): Promise<boolean> {
  if (!venueGuardOn(deps) || !VENUE_NUDGES.has(row.type)) return true;
  const p = row.payload ?? {};
  const named = [p.placeId, p.eventId].filter((x): x is string => typeof x === "string" && UUID.test(x));
  let ids = named;
  if (!ids.length && typeof p.planId === "string" && UUID.test(p.planId)) {
    // No venue in the message: the plan's booking, else its pick.
    const rows = await tx<{ id: string | null }[]>`
      select b.place_id as id from public.bookings b where b.plan_id = ${p.planId}
      union select coalesce(i.place_id, i.event_id) from public.plans pl join public.pitches i on i.id = pl.decided_pitch_id where pl.id = ${p.planId}`;
    ids = rows.map((r) => r.id).filter((x): x is string => x !== null);
  }
  const v = await venueVerdicts(tx, ids);
  return ids.length > 0 && ids.every((id) => v.get(id) === true);
}

// What is taken out of an answer --------------------------------------------------------------------

/** Fields that hold a venue's number or a link to it, or to a page that carries its number. */
export const CONTACT_KEYS: ReadonlySet<string> = new Set([
  "phone", "telephone", "whatsapp", "email", "website", "instagram", "facebook", "tiktok",
  "ticketUrl", "bookingUrl", "pageUrl", "moreUrl", "reviewsLink",
]);
/** Lists of links to a venue's posts and ticket pages: a real venue's are dropped whole. */
export const LINK_LISTS: ReadonlySet<string> = new Set(["links"]);
/** Where a fact came from, as a list or as one source. The label or name stays; a link out of Plansy goes. */
export const SOURCE_LISTS: ReadonlySet<string> = new Set(["sources", "source"]);
/** Words written for the person to send to the venue. */
export const MESSAGE_KEYS: ReadonlySet<string> = new Set(["messageToSend"]);
/** Tilly's buttons that contact or book a venue. */
export const CONTACT_ACTIONS: ReadonlySet<string> = new Set(["request_table", "book", "message_venue", "call_yourself", "tickets"]);
/** A venue's own words, where a number or address is often typed in. */
export const TEXT_KEYS: ReadonlySet<string> = new Set(["description", "address", "venueText", "dressCode", "organiserName", "why", "subtitle", "cautions"]);
/** What someone typed about their own venue, shown back to them alone. */
const OWN_FORM_KEYS: ReadonlySet<string> = new Set(["fields"]);

const DIALS = /^\s*(tel|sms|mailto|whatsapp):|(^|\/\/|\.)wa\.me\/(\+?\d|message\/)|api\.whatsapp\.com|chat\.whatsapp\.com/i;
/** Kept as they are: a post box (never one that starts with 0, as a phone number does) and a full date, with its time. */
const DAY = "(?:0?[1-9]|[12]\\d|3[01])";
const MONTH = "(?:0?[1-9]|1[0-2])";
const YEAR = "(?:19|20)\\d{2}";
const KEPT = [
  "\\bbox\\s*(?:no\\.?\\s*)?[1-9]\\d{0,5}(?:\\s*[-\\u2010-\\u2015,]\\s*\\d{5})?(?!\\d)",
  `\\b(?:${YEAR}(?<s1>[-/.])${MONTH}\\k<s1>${DAY}|${DAY}(?<s2>[-/.])${MONTH}\\k<s2>${YEAR})(?!\\d)(?:(?:T|,?\\s+)\\d{1,2}[:.]\\d{2}(?!\\d))?`,
].join("|");
/** Taken out: an email, a link, a web address with no "www", an "@name", and nine digits or more however they are spaced. */
const REACHES = [
  "[^\\s@]+@[^\\s@]+\\.[a-z]{2,}",
  "\\b(?:https?:\\/\\/|www\\.|wa\\.me\\/)\\S+",
  "\\b(?:[a-z0-9][a-z0-9-]{0,62}\\.)+(?:[a-z]{2}|com|net|org|info|biz|africa|app|link|site|online|shop|store|club|bar|cafe|restaurant|menu|events|live|page|website)\\b(?:[/?](?:\\S*[^\\s.,;:!?)])?)?",
  "@(?!\\d{1,2}(?:[:.]\\d{2})?\\s?[ap]m\\b)(?=[\\d_.]*[a-z])[a-z0-9_.]*[a-z0-9_]",
  "\\+?\\d(?:[\\s().\\/\\u2010-\\u2015\\u2212-]{0,3}\\d){8,}",
].join("|");
const IN_TEXT = new RegExp(`(?<kept>${KEPT})|${REACHES}`, "gi");
const HIDDEN = "[hidden in this test]";

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const camel = (k: string) => k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
const get = (o: Json, name: string): unknown => {
  for (const k of Object.keys(o)) if (camel(k) === name) return o[k];
  return undefined;
};
const cleanText = (v: string) =>
  v.replace(IN_TEXT, (m, ...rest) => ((rest.at(-1) as { kept?: string }).kept !== undefined || isMadeUpContact(m) ? m : HIDDEN));

/** Whether the venue an object is about may be contacted. Its own ids first, else what holds it. */
function verdictOf(o: Json, held: boolean, v: Verdicts): boolean {
  for (const k of ["placeId", "eventId", "activityId", "refId", "id"]) {
    const id = get(o, k);
    if (typeof id !== "string") continue;
    const known = v.get(id);
    if (known !== undefined) return known;
    // A named venue we do not know is never taken for a made-up one.
    if (k !== "id") return false;
  }
  return held;
}

/** Our own page for the thing a source is about, in place of a link to the venue's site. */
function ownPage(o: Json): string {
  for (const [k, path] of [["placeId", "places"], ["eventId", "events"], ["activityId", "activities"]] as const) {
    const id = get(o, k);
    if (typeof id === "string") return `/${path}/${id}`;
  }
  return "";
}

/**
 * The answer with every contact of a real venue taken out. `held` is the verdict for the venue in the
 * address of the request, for answers that do not repeat its id.
 */
export function withoutRealVenues(value: unknown, v: Verdicts, held = false): unknown {
  if (Array.isArray(value)) return value.map((x) => withoutRealVenues(x, v, held));
  if (typeof value === "string") return DIALS.test(value) && !(held && isMadeUpContact(value)) ? "" : value;
  if (!isObject(value)) return value;
  const ok = verdictOf(value, held, v);
  const out: Json = {};
  let bookable = false;
  for (const [key, val] of Object.entries(value)) {
    const k = camel(key);
    if (OWN_FORM_KEYS.has(k)) out[key] = val;
    else if (CONTACT_KEYS.has(k) && (typeof val === "string" || val === null || k === "reviewsLink")) {
      if (k === "phone" || k === "ticketUrl" || k === "bookingUrl") bookable = true;
      out[key] = typeof val === "string" && ok && isMadeUpContact(val) ? val : null;
    } else if (MESSAGE_KEYS.has(k)) {
      out[key] = messageFor(value, ok, v) ? val : null;
    } else if (k === "nameChange" && isObject(val)) {
      out[key] = ok ? val : null;
    } else if (k === "toSend" && Array.isArray(val)) {
      out[key] = val.filter((x) => isObject(x) && verdictOf(x, false, v));
    } else if (LINK_LISTS.has(k) && Array.isArray(val)) {
      out[key] = val.filter((x) => !isObject(x) || typeof x.url !== "string" || (ok && isMadeUpContact(x.url)));
    } else if (SOURCE_LISTS.has(k) && Array.isArray(val)) {
      const page = ownPage(value);
      const listed = page !== "" && val.some((x) => isObject(x) && x.url === page);
      out[key] = val.flatMap((x) => {
        if (!isObject(x) || typeof x.url !== "string" || x.url.startsWith("/") || (ok && isMadeUpContact(x.url))) return [x];
        // Our own page is on the list under its own name: "Their website" is never put on it as a second name.
        if ("label" in x && listed) return [];
        return [{ ...x, url: "label" in x ? page : null }];
      });
    } else if (SOURCE_LISTS.has(k) && isObject(val)) {
      const safe = typeof val.url !== "string" || val.url.startsWith("/") || (ok && isMadeUpContact(val.url));
      out[key] = withoutRealVenues(safe ? val : { ...val, url: null }, v, ok);
    } else if (k === "actions" && Array.isArray(val)) {
      out[key] = val.filter((x) => {
        if (!isObject(x) || !CONTACT_ACTIONS.has(String(x.kind))) return true;
        return ok && (typeof x.url !== "string" || isMadeUpContact(x.url));
      });
    } else if (TEXT_KEYS.has(k) && typeof val === "string") out[key] = ok ? val : cleanText(val);
    else if (TEXT_KEYS.has(k) && Array.isArray(val)) out[key] = ok ? val : val.map((x) => (typeof x === "string" ? cleanText(x) : x));
    else out[key] = withoutRealVenues(val, v, ok);
  }
  // The page of a real venue says why it cannot be booked, and no app draws its booking buttons.
  if (bookable && !ok) {
    out.bookingNote = TEST_NO_BOOKING;
    if ("bookingMethod" in out) out.bookingMethod = null;
  }
  return out;
}

/** A message text beside a booking or a plan (cancel, move) takes that booking's venue. */
function messageFor(o: Json, ok: boolean, v: Verdicts): boolean {
  if (ok) return true;
  const beside = isObject(o.booking) ? verdictOf(o.booking, false, v) : null;
  if (beside !== null) return beside;
  return isObject(o.plan) && typeof o.plan.id === "string" && v.get(`plan:${o.plan.id}`) === true;
}

/** Plans whose every booking is at a made-up venue, for a message text that names only the plan. */
async function planVerdicts(tx: Tx, ids: readonly string[]): Promise<[string, boolean][]> {
  const rows = await tx<{ planId: string; placeId: string }[]>`
    select distinct plan_id, place_id from public.bookings where plan_id = any(${ids as string[]}::uuid[])`;
  const places = await venueVerdicts(tx, rows.map((r) => r.placeId));
  const by = new Map<string, boolean>();
  for (const r of rows) by.set(`plan:${r.planId}`, (by.get(`plan:${r.planId}`) ?? true) && places.get(r.placeId) === true);
  return [...by];
}

/** One answer, checked. `path` is the address it answers, for the venue named there. */
export async function guardAnswer<T>(deps: Deps, value: T, path = ""): Promise<T> {
  if (!venueGuardOn(deps)) return value;
  const text = JSON.stringify(value) ?? "";
  const inPath = path.match(UUIDS) ?? [];
  const ids = [...new Set([...inPath, ...(text.match(UUIDS) ?? [])].map((s) => s.toLowerCase()))].filter((s) => UUID.test(s));
  // No ids, no venue to look up: "/health" must still answer when the database is down.
  if (!ids.length) return withoutRealVenues(value, new Map()) as T;
  const v = await deps.db.service(null, async (tx) => {
    const m = new Map(await venueVerdicts(tx, ids));
    if (text.includes('"messageToSend"')) for (const [k, ok] of await planVerdicts(tx, ids)) m.set(k, ok);
    return m;
  });
  const named = inPath.map((id) => v.get(id.toLowerCase())).filter((x) => x !== undefined);
  return withoutRealVenues(value, v, named.length > 0 && named.every(Boolean)) as T;
}

// The outlet ----------------------------------------------------------------------------------------

/** Map and ride links are built from the place's position only (modules/linkouts/targets.ts). */
const MAP_HOSTS: ReadonlySet<string> = new Set(["www.google.com", "maps.apple.com", "www.openstreetmap.org", "m.uber.com"]);
/** Staff tools show the record as it is: they are for keeping the listing right, behind the staff sign-in. */
const STAFF_PATH = /^\/(admin|staff)(\/|$)/;

/** Puts an empty answer in place of the unchecked one, so a refusal or an error in the check carries none of its body or link. */
function setAside(c: Context): void {
  const headers = new Headers(c.res.headers);
  for (const h of ["location", "content-length", "content-type"]) headers.delete(h);
  c.res = undefined;
  c.res = new Response(null, { headers });
}

/** Around every route of the API. If the check itself fails, the answer is an error, never the unchecked body. */
export function venueOutlet(deps: Deps): MiddlewareHandler {
  return async (c, next) => {
    await next();
    if (!venueGuardOn(deps) || STAFF_PATH.test(c.req.path)) return;
    const to = c.res.headers.get("location");
    if (to && !to.startsWith("/")) {
      const host = URL.canParse(to) ? new URL(to).hostname : "";
      const id = c.req.path.match(UUIDS)?.[0]?.toLowerCase() ?? "";
      const redirect = c.res;
      setAside(c);
      const ok = MAP_HOSTS.has(host) || (id !== "" && isMadeUpContact(to) && (await deps.db.service(null, (tx) => mayContact(deps, tx, id))));
      if (!ok) throw noBookingInTest();
      c.res = undefined;
      c.res = redirect;
      return;
    }
    if (!(c.res.headers.get("content-type") ?? "").includes("application/json")) return;
    const body: unknown = await c.res.json();
    const headers = new Headers(c.res.headers);
    headers.delete("content-length");
    const status = c.res.status;
    setAside(c);
    const safe = JSON.stringify(await guardAnswer(deps, body, c.req.path));
    c.res = undefined;
    c.res = new Response(safe, { status, headers });
  };
}

/**
 * Freshness rules (ps25, plan/17 T25). Method and assumptions: docs/product/23-freshness-and-area.md.
 *
 * Pure: no database, no clock. Every check takes the moment `at` it is asked for. Times are compared
 * as instants (milliseconds since the epoch), never as local wall-clock times; dates are only turned
 * into words at the edge, in the city's time zone.
 *
 * The SQL holds the same numbers (supabase/migrations/20261209092500_ps25_freshness.sql:
 * ranking.take_max_age, ranking.event_pool, ranking.search); a unit test reads that file and checks.
 */

const DAY_MS = 86_400_000;

/** Takes and user photos older than this are not pushed at people (feeds, rows, suggestion signals). */
export const TAKE_MAX_AGE_DAYS = 90;
/** User photos follow the Takes rule. Venue-owned photos are not aged by it. */
export const PHOTO_MAX_AGE_DAYS = TAKE_MAX_AGE_DAYS;
/** An event leaves browse lists, search, feeds and Tilly at its start time: no grace after start. */
export const EVENT_GRACE_AFTER_START_MS = 0;
/** The default time zone when a city's own is not known (launch city: Nairobi). */
export const DEFAULT_TIME_ZONE = "Africa/Nairobi";

/** Where an item is shown. Only "pushed" screens are aged; a place's own page, ratings, the author's
 * profile and data export are not. */
export type Surface = "browse" | "search" | "feed" | "suggestion" | "place_page" | "ratings" | "own_profile" | "export" | "event_page" | "saved" | "plan";
const PUSHED: ReadonlySet<Surface> = new Set(["browse", "search", "feed", "suggestion"]);

/** Does the age rule apply on this surface? */
export function isPushed(surface: Surface): boolean {
  return PUSHED.has(surface);
}

type When = Date | string | number;
function ms(t: When): number {
  const v = t instanceof Date ? t.getTime() : typeof t === "number" ? t : Date.parse(t);
  if (!Number.isFinite(v)) throw new RangeError("invalid time");
  return v;
}

/** An event is current until it starts: starting now or later is current, started a moment ago is not. */
export function isEventCurrent(event: { startsAt: When }, at: When): boolean {
  return ms(event.startsAt) + EVENT_GRACE_AFTER_START_MS >= ms(at);
}

/** A Take is current for 90 days after it was posted (and not before it was posted). */
export function isTakeCurrent(take: { createdAt: When }, at: When): boolean {
  const age = ms(at) - ms(take.createdAt);
  return age >= 0 && age < TAKE_MAX_AGE_DAYS * DAY_MS;
}

/** A user photo follows the Take rule; a venue's own photo (or a partner's) never ages out. */
export function isPhotoCurrent(photo: { createdAt: When; origin: "venue" | "user" | "partner" | "link_only" }, at: When): boolean {
  if (photo.origin !== "user") return true;
  const age = ms(at) - ms(photo.createdAt);
  return age >= 0 && age < PHOTO_MAX_AGE_DAYS * DAY_MS;
}

/** Should this item show on this surface at `at`? Only pushed surfaces apply the age rules. */
export function showOn(
  surface: Surface,
  item: { kind: "event"; startsAt: When } | { kind: "take"; createdAt: When } | { kind: "photo"; createdAt: When; origin: "venue" | "user" | "partner" | "link_only" },
  at: When,
): boolean {
  if (!isPushed(surface)) return true;
  if (item.kind === "event") return isEventCurrent(item, at);
  if (item.kind === "take") return isTakeCurrent(item, at);
  return isPhotoCurrent(item, at);
}

/**
 * The event time window a list asks the database for.
 * - No `from`: "starts from now on" (`startsFrom` = at). The start-time rule.
 * - An explicit `from`: the caller's range, unchanged (`explicit` = true).
 * `to` defaults to `at + defaultDays`.
 */
export function eventWindow(q: { from?: string; to?: string }, at: Date, defaultDays: number): { from: string; to: string; explicit: boolean } {
  const to = q.to ?? new Date(at.getTime() + defaultDays * DAY_MS).toISOString();
  if (q.from) return { from: q.from, to, explicit: true };
  return { from: at.toISOString(), to, explicit: false };
}

/**
 * The lower bound for suggestions (Tilly): an event that has started is never suggested, even when
 * the asked-for window opened earlier. The later of `from` and `at`.
 */
export function suggestFrom(from: string | undefined, at: Date): string {
  if (!from) return at.toISOString();
  return ms(from) > at.getTime() ? new Date(ms(from)).toISOString() : at.toISOString();
}

/** "5 Dec 2026", the calendar date of the instant in the given time zone. */
export function dateInZone(t: When, timeZone: string = DEFAULT_TIME_ZONE): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone }).format(new Date(ms(t)));
}

/**
 * The place page's check line. "Checked <date>" only for a check by a person or the venue
 * (`lastVerified`). A date a source last listed the place (`lastSeen`) is not a check: it says so.
 */
export function placeCheckedLine(p: { lastVerified: string | null; lastSeen: string | null }, timeZone: string = DEFAULT_TIME_ZONE): string {
  if (p.lastVerified) return `Checked ${dateInZone(p.lastVerified, timeZone)}`;
  if (p.lastSeen) return `Not checked yet · seen in a source ${dateInZone(p.lastSeen, timeZone)}`;
  return "Not checked yet";
}

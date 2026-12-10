/**
 * Area advisories: the pure rules (no database). docs/product/25-area-advisory.md.
 *
 * - The day that counts is the outing's day in Nairobi time: the plan's or the ask's time, else now.
 *   For an event it is the event's own start.
 * - An advisory is on from 00:00 on its first day to the end of its last day, Nairobi time, and off
 *   from the moment staff lift it.
 * - "hide" beats "warn" when both apply to one area on one day.
 * - "hide" leaves the area's places and events out of suggestions; "warn" keeps them, each with the
 *   staff message, shown as written.
 */

export const ADVISORY_TZ = "Africa/Nairobi";
export type AdvisoryLevel = "warn" | "hide";

export interface Advisory {
  id: string;
  areaId: string;
  areaName: string;
  cityId: string;
  citySlug: string;
  level: AdvisoryLevel;
  /** Staff-written, 10 to 200 characters. Shown as written. */
  message: string;
  /** YYYY-MM-DD, Nairobi time, both included. */
  firstDay: string;
  lastDay: string;
  /** Set when staff lifted it: off from then on. */
  liftedAt: string | null;
}

export type Decision = { action: "keep" } | { action: "warn"; advisory: Advisory } | { action: "hide"; advisory: Advisory };

const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: ADVISORY_TZ, year: "numeric", month: "2-digit", day: "2-digit" });

/** The calendar day of a moment in Nairobi, as YYYY-MM-DD. */
export function nairobiDay(at: Date): string {
  return dayFmt.format(at);
}

/** A day plus n days (YYYY-MM-DD arithmetic, no time zone involved). */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** On for this moment: not lifted, and the moment's Nairobi day is inside first..last day. */
export function isActive(a: Advisory, at: Date): boolean {
  if (a.liftedAt !== null) return false;
  const day = nairobiDay(at);
  return a.firstDay <= day && day <= a.lastDay;
}

/** On for any day in from..to (YYYY-MM-DD, both included). */
export function overlapsDays(a: Advisory, from: string, to: string): boolean {
  return a.liftedAt === null && a.firstDay <= to && a.lastDay >= from;
}

export function activeAt(list: readonly Advisory[], at: Date): Advisory[] {
  return list.filter((a) => isActive(a, at));
}

/** What to do with one area at one moment. "hide" wins over "warn"; the earliest-listed advisory of the winning level is the one shown. */
export function decide(list: readonly Advisory[], areaId: string | null | undefined, at: Date): Decision {
  if (!areaId) return { action: "keep" };
  const on = list.filter((a) => a.areaId === areaId && isActive(a, at));
  const hide = on.find((a) => a.level === "hide");
  if (hide) return { action: "hide", advisory: hide };
  const warn = on.find((a) => a.level === "warn");
  return warn ? { action: "warn", advisory: warn } : { action: "keep" };
}

/** The outing's time: one moment, or a window of days (a weekend, next week). */
export type When = Date | { from: Date; to: Date };

export const whenStart = (w: When): Date => (w instanceof Date ? w : w.from);

/** At most this many days of a window are checked (a month and a bit). */
const MAX_WINDOW_DAYS = 45;
const NIGHT_TAIL_MS = 5 * 3600_000;

/**
 * One moment per Nairobi day the window covers (the end counts as exclusive, as the Explore window's
 * does). A single moment is itself. Noon is used for the days of a window: Nairobi has no clock change.
 */
export function momentsOf(w: When): Date[] {
  if (w instanceof Date) return [w];
  const first = nairobiDay(w.from);
  // A night runs to 05:00 the next morning: those small hours belong to the evening's day, so the
  // window's last day is the day of (end - 5 hours - 1 ms), never earlier than the first day.
  const lastRaw = nairobiDay(new Date(w.to.getTime() - NIGHT_TAIL_MS - 1));
  const last = lastRaw > first ? lastRaw : first;
  const out: Date[] = [w.from];
  for (let d = addDays(first, 1), n = 1; d <= last && n < MAX_WINDOW_DAYS; d = addDays(d, 1), n++) out.push(new Date(`${d}T12:00:00+03:00`));
  return out;
}

/**
 * What to do with one area over several moments. Hidden on every one: "hide". Hidden or warned on
 * only some: "warn", with the message (the item is still offered, and the caution says why).
 */
export function decideMoments(list: readonly Advisory[], areaId: string | null | undefined, moments: readonly Date[]): Decision {
  const ds = moments.map((m) => decide(list, areaId, m));
  const first = ds[0];
  if (first && ds.every((d) => d.action === "hide")) return first;
  const some = ds.find((d) => d.action === "hide") ?? ds.find((d) => d.action === "warn");
  return some ? { action: "warn", advisory: (some as Extract<Decision, { advisory: Advisory }>).advisory } : { action: "keep" };
}

export interface Applied<T> {
  /** The items that stay, in their order, each with the advisory to show when its area is warned. */
  kept: { item: T; note?: Advisory }[];
  /** How many were left out for a hidden area. */
  hidden: number;
}

/** Applies the advisories to a list: hidden areas' items go, warned areas' items stay with the note. */
export function applyAdvisories<T>(
  items: readonly T[],
  list: readonly Advisory[],
  areaOf: (item: T) => string | null | undefined,
  atOf: (item: T) => Date,
): Applied<T> {
  const kept: Applied<T>["kept"] = [];
  let hidden = 0;
  for (const item of items) {
    const d = list.length ? decide(list, areaOf(item), atOf(item)) : ({ action: "keep" } as Decision);
    if (d.action === "hide") hidden++;
    else if (d.action === "warn") kept.push({ item, note: d.advisory });
    else kept.push({ item });
  }
  return { kept, hidden };
}

/** "Warn" decisions only ever add a note; a "hide" on a record the person named (a place page, a named venue) becomes a note too. */
export function noteFor(list: readonly Advisory[], areaId: string | null | undefined, from: string, to: string): Advisory | undefined {
  if (!areaId) return undefined;
  const on = list.filter((a) => a.areaId === areaId && overlapsDays(a, from, to));
  return on.find((a) => a.level === "hide") ?? on.find((a) => a.level === "warn");
}

/** A line of at most `max` characters: "<Area>: <message>", or the message alone when both do not fit. */
export function labelled(a: Advisory, max = 200): string {
  const line = `${a.areaName}: ${a.message}`;
  return line.length <= max ? line : a.message.slice(0, max);
}

/**
 * What Tilly says when a person names a hidden area: why there is nothing there, and other areas.
 * The staff message is quoted as written; the rest is a fixed template (never a model).
 */
export function hiddenAreaMessage(a: Advisory, others: readonly string[]): string {
  const offer = others.length ? ` Try ${others.slice(0, -1).join(", ")}${others.length > 1 ? " or " : ""}${others[others.length - 1]} instead.` : " Try another area or day.";
  return `I'm leaving ${a.areaName} out that day. ${a.message}${offer}`;
}

/** Up to `max` other area names in the same city that are not hidden at that moment. */
export function otherAreas(
  areas: readonly { id: string; name: string; cityId?: string }[],
  list: readonly Advisory[],
  hiddenAreaId: string,
  at: Date,
  max = 3,
): string[] {
  const cityId = areas.find((a) => a.id === hiddenAreaId)?.cityId;
  return areas
    .filter((a) => a.id !== hiddenAreaId && (cityId === undefined || a.cityId === undefined || a.cityId === cityId))
    .filter((a) => decide(list, a.id, at).action !== "hide")
    .slice(0, max)
    .map((a) => a.name);
}

/** The public shape (never who raised it). */
export function toPublic(a: Advisory) {
  return { id: a.id, areaId: a.areaId, areaName: a.areaName, cityId: a.cityId, level: a.level, message: a.message, firstDay: a.firstDay, lastDay: a.lastDay };
}

export function toNote(a: Advisory) {
  return { id: a.id, areaId: a.areaId, level: a.level, message: a.message };
}

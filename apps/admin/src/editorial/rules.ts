/**
 * The editorial lane's rules (docs/product/24-editorial-lane.md). Pure: no database, no clock of its
 * own. Admin uses them to warn before it asks; the database enforces every one again in
 * supabase/migrations/20261209092900_ps29_editorial.sql with the same numbers and sentences.
 */

/** Publish needs at least this many picks for an area and month. */
export const MIN_PICKS = 10;
/** An area's month holds at most this many picks. */
export const MAX_PICKS = 20;
/** A reason, after trimming, is this long at least... */
export const REASON_MIN = 10;
/** ...and at most this long. */
export const REASON_MAX = 200;
/** A person must have checked the place within this many days. */
export const RECHECK_DAYS = 90;
/** A curator can prepare the current month and this many months ahead. */
export const MONTHS_AHEAD = 2;
/** The launch city's time zone: the month turns at midnight here, not at midnight UTC. */
export const TIME_ZONE = "Africa/Nairobi";

const DAY_MS = 86_400_000;
const MONTH_RE = /^(\d{4})-(\d{2})-01$/;

/** The calendar month `now` falls in, in the city's time zone, as "YYYY-MM-01". */
export function editorialMonth(now: Date, timeZone: string = TIME_ZONE): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit" }).formatToParts(now);
  const y = parts.find((p) => p.type === "year")?.value;
  const m = parts.find((p) => p.type === "month")?.value;
  return `${y}-${m}-01`;
}

/** "YYYY-MM-01" moved by n months. */
export function addMonths(month: string, n: number): string {
  const m = MONTH_RE.exec(month);
  if (!m) throw new Error(`not a month: ${month}`);
  const total = Number(m[1]) * 12 + (Number(m[2]) - 1) + n;
  const y = Math.floor(total / 12);
  const mm = (total % 12) + 1;
  return `${String(y).padStart(4, "0")}-${String(mm).padStart(2, "0")}-01`;
}

/** The months a curator can work on now: this month and the next MONTHS_AHEAD. */
export function workableMonths(now: Date, timeZone: string = TIME_ZONE): string[] {
  const first = editorialMonth(now, timeZone);
  return Array.from({ length: MONTHS_AHEAD + 1 }, (_, i) => addMonths(first, i));
}

/** Why a month cannot be prepared or published now. Null when it can. */
export function monthProblem(month: string, now: Date, timeZone: string = TIME_ZONE): string | null {
  if (!MONTH_RE.test(month)) return "pick a month";
  const months = workableMonths(now, timeZone);
  if (month < months[0]!) return "that month has ended";
  if (month > months[months.length - 1]!) return `you can prepare at most ${MONTHS_AHEAD} months ahead`;
  return null;
}

/** The reason as it is stored: spaces at both ends dropped, runs of spaces and line breaks made one space. */
export function cleanReason(raw: string | null | undefined): string {
  return (raw ?? "").replace(/\s+/g, " ").trim();
}

/** Why a reason is refused. Null when it is fine. */
export function reasonProblem(raw: string | null | undefined): string | null {
  const r = cleanReason(raw);
  if (r.length === 0) return "a reason is required";
  if (r.length < REASON_MIN) return `the reason is too short (${REASON_MIN} characters at least)`;
  if (r.length > REASON_MAX) return `the reason is too long (${REASON_MAX} characters at most)`;
  return null;
}

/** Why a month with `count` picks cannot be published. Null when the count is right. */
export function publishProblem(count: number): string | null {
  if (count < MIN_PICKS) return `too few picks to publish: ${count} of at least ${MIN_PICKS}`;
  if (count > MAX_PICKS) return `too many picks to publish: ${count} of at most ${MAX_PICKS}`;
  return null;
}

/** What admin can see of a place. The database also checks takedowns, which admin cannot read. */
export interface PickPlace {
  id: string;
  name: string;
  area_id: string | null;
  listing_status: string;
  status: string;
  last_verified: string | null;
  /** The venue opted out, said STOP or paused. Only the database knows; absent means "not known here". */
  opted_out?: boolean;
}

/** Why a place may not be shown as a pick in this area. Empty means it may (apart from a takedown). */
export function placeProblems(p: PickPlace, areaId: string, now: Date): string[] {
  const out: string[] = [];
  if (p.listing_status !== "live") out.push(`its listing is ${p.listing_status}`);
  if (p.opted_out === true) out.push("the venue opted out or paused");
  if (p.status === "closed_temporarily" || p.status === "closed_permanently") out.push(`it is ${p.status.replaceAll("_", " ")}`);
  if (p.area_id !== areaId) out.push("it is not in this area");
  const checked = p.last_verified ? new Date(p.last_verified).getTime() : NaN;
  if (p.last_verified === null || Number.isNaN(checked)) out.push("no person has checked it yet");
  else if (checked < now.getTime() - RECHECK_DAYS * DAY_MS) {
    out.push(`its last check was ${Math.floor((now.getTime() - checked) / DAY_MS)} days ago, and picks need a check within ${RECHECK_DAYS} days`);
  }
  return out;
}

/** Why this place cannot be added to the month. Empty means admin may ask the database. */
export function addProblems(p: PickPlace, areaId: string, picked: readonly string[], reason: string, now: Date): string[] {
  const out: string[] = [];
  if (picked.includes(p.id)) out.push("that place is already picked for this area and month");
  if (picked.length >= MAX_PICKS) out.push(`the month is full (${MAX_PICKS} picks at most)`);
  const r = reasonProblem(reason);
  if (r) out.push(r);
  return [...out, ...placeProblems(p, areaId, now)];
}

export interface MonthState {
  count: number;
  published: boolean;
  canPublish: boolean;
  /** Why it cannot be published, in plain words. */
  blockers: string[];
  /** A published month below the minimum: it keeps showing, but the curator should add a pick soon. */
  warning: string | null;
}

export function monthState(
  picks: readonly { published: boolean; place: PickPlace | null }[],
  areaId: string,
  month: string,
  now: Date,
  timeZone: string = TIME_ZONE,
): MonthState {
  const count = picks.length;
  const published = picks.length > 0 && picks.every((p) => p.published);
  const blockers: string[] = [];
  const m = monthProblem(month, now, timeZone);
  if (m) blockers.push(m);
  const c = publishProblem(count);
  if (c) blockers.push(c);
  for (const p of picks) {
    if (!p.place) {
      blockers.push("a picked place is no longer in the app");
      continue;
    }
    const probs = placeProblems(p.place, areaId, now);
    if (probs.length) blockers.push(`${p.place.name}: ${probs.join(", ")}`);
  }
  const warning =
    published && count < MIN_PICKS
      ? `This month is live with ${count} picks, below the ${MIN_PICKS} it needs. It keeps showing; add a replacement soon.`
      : null;
  return { count, published, canPublish: !published && blockers.length === 0, blockers, warning };
}

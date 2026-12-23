// The date and staleness rules of data-rules.ts that need no schema library, in their own module so
// that a web page using only these does not download every schema (first-screen budget,
// apps/web/scripts). data-rules.ts re-exports them: import from the package as before.
export const DATA_TIME_ZONE = "Africa/Nairobi";

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** The stale limits, decided once (README open question 4; brief Question 8). */
export const STALE_LIMITS = {
  /** A place is stale when last checked more than 7 days ago. */
  placeMs: 7 * DAY,
  /** Trends are stale when the last hourly run is more than 2 hours old: one missed run is not stale. */
  trendMs: 2 * HOUR,
  // Events: stale when the daily run did not finish today, Nairobi time (isEventsStale).
} as const;

export function parts(at: Date): { y: number; m: number; d: number; wd: string; h: number; min: number } {
  const p = new Intl.DateTimeFormat("en-GB", {
    timeZone: DATA_TIME_ZONE, year: "numeric", month: "numeric", day: "numeric", weekday: "short", hour: "numeric", minute: "numeric", hourCycle: "h23",
  }).formatToParts(at);
  const n = (t: string) => Number(p.find((x) => x.type === t)?.value);
  return { y: n("year"), m: n("month"), d: n("day"), wd: p.find((x) => x.type === "weekday")?.value ?? "", h: n("hour"), min: n("minute") };
}
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const WEEKDAYS_LONG: Record<string, string> = { Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday" };
export const toDate = (at: string | Date) => (typeof at === "string" ? new Date(at) : at);

/** "2026-12-08": the Nairobi calendar day an instant falls on. */
export function nairobiDayKey(at: string | Date): string {
  const p = parts(toDate(at));
  return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}
/** "8 Dec". */
export function dayMonth(at: string | Date): string {
  const p = parts(toDate(at));
  return `${p.d} ${MONTHS[p.m - 1]}`;
}
/** "Tue 8 Dec". */
export function weekdayDayMonth(at: string | Date): string {
  return `${parts(toDate(at)).wd} ${dayMonth(at)}`;
}

export function isPlaceStale(lastCheckedAt: string | null, now: Date): boolean {
  return lastCheckedAt === null || now.getTime() - Date.parse(lastCheckedAt) > STALE_LIMITS.placeMs;
}

/**
 * U47: what follows a place's price a head. A price on a place checked in the last 7 days stands alone; an older one
 * says how old the check is; one never checked says so. Nothing is added when the server sent no date.
 */
export function priceAge(lastVerified: string | null | undefined, now: Date): string {
  if (lastVerified === undefined) return "";
  if (lastVerified === null) return ", not checked";
  if (!isPlaceStale(lastVerified, now)) return "";
  const p = parts(toDate(lastVerified));
  return `, as of ${MONTHS[p.m - 1]} ${p.y}`;
}

/**
 * U38: the price on a plan's card. An event's figure is its lowest ticket, a place's is what people spend a
 * head, and 0 is free. `money` is the amount as the screen writes it ("KSh 2,200"); null with no price.
 */
export function cardPrice(minor: number | null, money: string | null, isEvent: boolean): string | null {
  if (minor === 0) return "Free";
  if (!money) return null;
  return isEvent ? `from ${money}` : `about ${money} a head`;
}
/** When the card's place or event was last checked. Nothing is said when the server sent no answer. */
export function cardChecked(checkedAt: string | null | undefined, now: Date): string | null {
  if (checkedAt === undefined) return null;
  if (checkedAt === null) return "not checked yet";
  const year = parts(toDate(checkedAt)).y;
  return `checked ${dayMonth(checkedAt)}${year === parts(now).y ? "" : ` ${year}`}`;
}

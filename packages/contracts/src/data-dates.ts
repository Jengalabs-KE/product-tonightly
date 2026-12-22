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

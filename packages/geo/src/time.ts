/**
 * Time-of-day bands for Nairobi traffic. Nairobi is UTC+3 all year (no daylight saving).
 */
export const NAIROBI_UTC_OFFSET_MINUTES = 180;

export type TimeBand =
  | "night" // 22:00–05:00 weekdays, 02:00–06:00 weekends
  | "early" // 05:00–06:30 weekdays, 06:00–10:00 weekends
  | "morning_rush" // 06:30–09:30 weekdays
  | "day" // 09:30–16:00 weekdays
  | "evening_rush" // 16:00–20:00 Mon–Thu, 16:00–21:00 Friday
  | "evening" // 20:00–22:00 Mon–Thu, 19:00–22:00 Sunday
  | "weekend_day" // 10:00–17:00 Saturday, 10:00–19:00 Sunday
  | "weekend_evening" // Friday 21:00–22:30, Saturday 17:00–22:00: busy roads, people going out
  | "weekend_night"; // Friday 22:30 – Saturday 02:00, Saturday 22:00 – Sunday 02:00

export interface NairobiClock {
  /** 0 = Sunday … 6 = Saturday, in Nairobi. */
  day: number;
  /** Minutes after local midnight, 0–1439. */
  minute: number;
}

export function nairobiClock(at: Date): NairobiClock {
  const ms = at.getTime();
  if (!Number.isFinite(ms)) throw new RangeError("`at` is not a valid date");
  const local = new Date(ms + NAIROBI_UTC_OFFSET_MINUTES * 60_000);
  return { day: local.getUTCDay(), minute: local.getUTCHours() * 60 + local.getUTCMinutes() };
}

const hm = (h: number, m = 0) => h * 60 + m;

export function timeBand(at: Date): TimeBand {
  const { day, minute: m } = nairobiClock(at);
    // After midnight, Saturday and Sunday mornings still belong to the night before.
  if ((day === 6 || day === 0) && m < hm(2)) return "weekend_night";
  if (day === 0) {
    if (m < hm(6)) return "night";
    if (m < hm(10)) return "early";
    if (m < hm(19)) return "weekend_day";
    return m < hm(22) ? "evening" : "night";
  }
  if (day === 6) {
    if (m < hm(6)) return "night";
    if (m < hm(10)) return "early";
    if (m < hm(17)) return "weekend_day";
    return m < hm(22) ? "weekend_evening" : "weekend_night";
  }
  // Monday to Friday.
  if (m < hm(5)) return "night";
  if (m < hm(6, 30)) return "early";
  if (m < hm(9, 30)) return "morning_rush";
  if (m < hm(16)) return "day";
  if (day === 5) return m < hm(21) ? "evening_rush" : m < hm(22, 30) ? "weekend_evening" : "weekend_night";
  if (m < hm(20)) return "evening_rush";
  if (m < hm(22)) return "evening";
  return "night";
}

/** True for Friday evening rush, the slowest slot of the week. */
export function isFridayEvening(at: Date): boolean {
  const { day, minute } = nairobiClock(at);
  return day === 5 && minute >= hm(16) && minute < hm(21);
}

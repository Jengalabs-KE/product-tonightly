// City-time helpers: wall-clock times in the city as ISO instants for the API.
// The time windows (Now, Today, Tonight, a picked day, This weekend) live in windows.ts, and only there.
import { CITY_TZ, cityParts } from "./format";

/** Minutes the city's clock is ahead of UTC at this instant. */
export function offsetMinutes(at: Date, tz = CITY_TZ): number {
  const p = cityParts(at, tz);
  const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.hh, p.mm);
  return Math.round((asUtc - Math.floor(at.getTime() / 60000) * 60000) / 60000);
}

/** The instant of a wall-clock time in the city: day offset from today, hour and minute. */
export function cityTime(now: Date, dayOffset: number, hh: number, mm = 0, tz = CITY_TZ): Date {
  const p = cityParts(now, tz);
  const wall = Date.UTC(p.y, p.m - 1, p.d + dayOffset, hh, mm);
  return new Date(wall - offsetMinutes(now, tz) * 60000);
}

/** Rounded down to 5 minutes, so the same range is asked for (and cached) for 5 minutes. */
const floor5 = (ms: number) => new Date(Math.floor(ms / 300_000) * 300_000).toISOString();

/** The next seven days of listings, with three hours back for things already on. Not a time window: those are in windows.ts. */
export function weekRange(now: Date): { from: string; to: string } {
  return { from: floor5(now.getTime() - 3 * 3600_000), to: cityTime(now, 8, 5).toISOString() };
}

/** "2026-12-05" in the city's calendar. */
export function cityDate(at: Date, dayOffset = 0): string {
  const p = cityParts(new Date(at.getTime() + dayOffset * 86_400_000));
  return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}

/** ISO instant for a wall-clock time on a city date; minutes past 1440 run into the next day. */
export function wallToIso(date: string, minutes: number, tz = CITY_TZ): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const noon = new Date(Date.UTC(y, m - 1, d, 12));
  const off = offsetMinutes(noon, tz);
  return new Date(Date.UTC(y, m - 1, d, 0, minutes) - off * 60000).toISOString();
}

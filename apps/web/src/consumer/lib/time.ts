// Time windows in the city's time ("tonight", "this weekend") as ISO instants for the API.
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

/** Tonight: from 3pm today (or three hours ago, for things already on) to 5am tomorrow. */
export function tonightRange(now: Date): { from: string; to: string } {
  const from = Math.max(now.getTime() - 3 * 3600_000, cityTime(now, 0, 15).getTime());
  return { from: new Date(from).toISOString(), to: cityTime(now, 1, 5).toISOString() };
}

/** The coming weekend, Friday 5pm to Monday 5am (or the rest of it, when it has started). */
export function weekendRange(now: Date): { from: string; to: string } {
  const dow = cityParts(now).dow; // 0 = Monday
  const toFriday = dow <= 4 ? 4 - dow : -(dow - 4);
  const start = cityTime(now, toFriday, 17);
  const end = cityTime(now, toFriday + 3, 5);
  return { from: new Date(Math.max(start.getTime(), now.getTime() - 3 * 3600_000)).toISOString(), to: end.toISOString() };
}

export function weekRange(now: Date): { from: string; to: string } {
  return { from: new Date(now.getTime() - 3 * 3600_000).toISOString(), to: cityTime(now, 8, 5).toISOString() };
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

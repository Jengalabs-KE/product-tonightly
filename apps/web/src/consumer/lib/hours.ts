// Opening hours, as the API reads them (apps/api, B09 assumption 7): {"0": ["HH:MM-HH:MM"], ...}
// with 0 = Monday, in the city's time. Anything else counts as unknown: we never guess "open".
// A day that is missing or [] is closed. A null day is not known: a venue website's hours we could not read.
import { CITY_TZ, cityParts } from "./format";

export type DayHours = { day: number; ranges: Array<[number, number]>; unknown?: true };

/** Before this time of day, a day that is not known may still be running from the night before. */
const EARLY = 6 * 60;

const RANGE = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/;
export const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Parsed week, or null when the hours are missing or not in the known shape. */
export function parseHours(hours: Record<string, unknown> | null | undefined): DayHours[] | null {
  if (!hours) return null;
  const week: DayHours[] = [];
  let any = false;
  for (let d = 0; d < 7; d++) {
    const raw = hours[String(d)];
    if (raw === undefined) {
      week.push({ day: d, ranges: [] });
      continue;
    }
    if (raw === null) {
      week.push({ day: d, ranges: [], unknown: true });
      continue;
    }
    if (!Array.isArray(raw)) return null;
    const ranges: Array<[number, number]> = [];
    for (const r of raw) {
      const m = typeof r === "string" ? RANGE.exec(r.trim()) : null;
      if (!m) return null;
      const a = Number(m[1]) * 60 + Number(m[2]);
      let b = Number(m[3]) * 60 + Number(m[4]);
      if (a >= 24 * 60 || b > 24 * 60 + 59) return null;
      if (b <= a) b += 24 * 60; // runs past midnight
      ranges.push([a, b]);
      any = true;
    }
    week.push({ day: d, ranges });
  }
  return any ? week : null;
}

/** "Open now · until 11pm", "Closed now · opens 12pm", or null when hours are unknown. */
export function openState(hours: Record<string, unknown> | null | undefined, now: Date = new Date(), tz = CITY_TZ): { open: boolean; text: string } | null {
  const week = parseHours(hours);
  if (!week) return null;
  const p = cityParts(now, tz);
  const minute = p.hh * 60 + p.mm;
  const today = week[p.dow]!;
  const yesterday = week[(p.dow + 6) % 7]!;
  for (const [a, b] of today.ranges) if (minute >= a && minute < b) return { open: true, text: `Open now · until ${fmt(b)}` };
  for (const [, b] of yesterday.ranges) if (b > 24 * 60 && minute < b - 24 * 60) return { open: true, text: `Open now · until ${fmt(b)}` };
  if (today.unknown || (yesterday.unknown && minute < EARLY)) return null; // it may be open: we do not say
  const later = today.ranges.find(([a]) => a > minute);
  if (later) return { open: false, text: `Closed now · opens ${fmt(later[0])}` };
  for (let i = 1; i <= 7; i++) {
    const d = week[(p.dow + i) % 7]!;
    if (d.unknown) break; // the next opening may be on this day
    if (d.ranges.length) return { open: false, text: `Closed now · opens ${i === 1 ? "tomorrow" : DAY_NAMES[d.day]} ${fmt(d.ranges[0]![0])}` };
  }
  return { open: false, text: "Closed now" };
}

/** "12pm – 10:30pm". */
export function fmt(minutes: number): string {
  const m = minutes % (24 * 60);
  const h = Math.floor(m / 60);
  const mm = m % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${mm ? `:${String(mm).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
}

export function rangesText(ranges: Array<[number, number]>): string {
  return ranges.length ? ranges.map(([a, b]) => `${fmt(a)} – ${fmt(b)}`).join(", ") : "Closed";
}

/** One day's line in the week table. */
export function dayText(d: DayHours): string {
  return d.unknown ? "Not known" : rangesText(d.ranges);
}

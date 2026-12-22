/**
 * Opening hours as the API sends them. Two shapes are read:
 * - the schema's: {"mon": [["08:00", "23:30"]], ..., "special": []}
 * - B09's note: {"0": ["08:00-23:30"]} with 0 = Monday.
 * Anything else is "hours not known": we never guess that a place is open.
 * A day that is missing or [] is closed. A null day is not known: a venue website's hours we could not read.
 */
import { addDays, cityParts, clock, CITY_TZ, DAY_LONG } from "./time";

export type DayHours = { day: number; ranges: Array<[number, number]>; unknown?: true };

/** Before this time of day, a day that is not known may still be running from the night before. */
const EARLY = 6 * 60;

const KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const HM = /^(\d{1,2}):(\d{2})$/;

function minutes(s: unknown): number | null {
  const m = typeof s === "string" ? HM.exec(s.trim()) : null;
  if (!m) return null;
  const v = Number(m[1]) * 60 + Number(m[2]);
  return v <= 24 * 60 ? v : null;
}

function range(raw: unknown): [number, number] | null {
  let a: number | null = null;
  let b: number | null = null;
  if (Array.isArray(raw) && raw.length === 2) {
    a = minutes(raw[0]);
    b = minutes(raw[1]);
  } else if (typeof raw === "string" && raw.includes("-")) {
    const [x, y] = raw.split("-");
    a = minutes(x);
    b = minutes(y);
  }
  if (a === null || b === null || a >= 24 * 60) return null;
  if (b <= a) b += 24 * 60; // runs past midnight
  return [a, b];
}

/** The parsed week (Monday first), or null when hours are missing or not in a known shape. */
export function parseHours(hours: Record<string, unknown> | null | undefined): DayHours[] | null {
  if (!hours || typeof hours !== "object") return null;
  const week: DayHours[] = [];
  let any = false;
  for (let d = 0; d < 7; d++) {
    const named = hours[KEYS[d]!];
    const raw = named !== undefined ? named : hours[String(d)];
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
      const p = range(r);
      if (!p) return null;
      ranges.push(p);
      any = true;
    }
    week.push({ day: d, ranges });
  }
  return any ? week : null;
}

/** Today's special entry ({date, ranges, note}), if the hours have one: it replaces the weekly hours. */
export function specialFor(hours: Record<string, unknown> | null | undefined, date: string): { ranges: Array<[number, number]>; note: string | null } | null {
  const list = hours && Array.isArray(hours.special) ? (hours.special as unknown[]) : [];
  for (const raw of list) {
    const e = raw as { date?: unknown; ranges?: unknown; note?: unknown };
    if (e?.date !== date) continue;
    const ranges: Array<[number, number]> = [];
    for (const r of Array.isArray(e.ranges) ? e.ranges : []) {
      const p = range(r);
      if (p) ranges.push(p);
    }
    return { ranges, note: typeof e.note === "string" && e.note ? e.note : null };
  }
  return null;
}

export type OpenState = { open: boolean; text: string; closesSoon?: boolean };

/** "Open now · until 11pm", "Closed now · opens 12pm", or null when hours are not known. */
export function openState(hours: Record<string, unknown> | null | undefined, now: Date = new Date(), tz = CITY_TZ): OpenState | null {
  const week = parseHours(hours);
  if (!week) return null;
  const p = cityParts(now, tz);
  const minute = p.hh * 60 + p.mm;
  // Special days replace the weekly hours, for today and for last night's late hours.
  const special = specialFor(hours, p.date);
  const lastNight = specialFor(hours, addDays(p.date, -1));
  const today = special ? { day: p.dow, ranges: special.ranges } : week[p.dow]!;
  const yesterday = lastNight ? { day: (p.dow + 6) % 7, ranges: lastNight.ranges } : week[(p.dow + 6) % 7]!;
  for (const [, b] of yesterday.ranges) {
    if (b > 24 * 60 && minute < b - 24 * 60) return { open: true, text: `Open now · until ${clock(b)}`, closesSoon: b - 24 * 60 - minute <= 60 };
  }
  if (special && !special.ranges.length) return { open: false, text: special.note ? `Closed today · ${special.note}` : "Closed today" };
  for (const [a, b] of today.ranges) if (minute >= a && minute < b) return { open: true, text: `Open now · until ${clock(b)}`, closesSoon: b - minute <= 60 };
  // A special entry for the day is known even when the weekly day is not.
  if ((!special && week[p.dow]!.unknown) || (!lastNight && week[(p.dow + 6) % 7]!.unknown && minute < EARLY)) return null;
  const later = today.ranges.find(([a]) => a > minute);
  if (later) return { open: false, text: `Closed now · opens ${clock(later[0])}` };
  for (let i = 1; i <= 7; i++) {
    const d = week[(p.dow + i) % 7]!;
    if (d.unknown) break; // the next opening may be on this day
    if (d.ranges.length) return { open: false, text: `Closed now · opens ${i === 1 ? "tomorrow" : DAY_LONG[d.day]} ${clock(d.ranges[0]![0])}` };
  }
  return { open: false, text: "Closed now" };
}

export function rangesText(ranges: Array<[number, number]>): string {
  return ranges.length ? ranges.map(([a, b]) => `${clock(a)} – ${clock(b)}`).join(", ") : "Closed";
}

/** Seven lines, Monday first, for the Overview tab. */
export function weekLines(hours: Record<string, unknown> | null | undefined): Array<{ day: string; text: string; today: boolean }> | null {
  const week = parseHours(hours);
  if (!week) return null;
  const today = cityParts(new Date()).dow;
  return week.map((d) => ({ day: DAY_LONG[d.day]!, text: d.unknown ? "Not known" : rangesText(d.ranges), today: d.day === today }));
}

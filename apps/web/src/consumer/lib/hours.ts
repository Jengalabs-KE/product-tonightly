// Opening hours, as the API sends them. Two shapes are read (the same as on the phone):
// {"mon": [["08:00", "23:30"]], ..., "special": [{date, ranges, note}]} and {"0": ["08:00-23:30"]} with
// 0 = Monday, in the city's time. Anything else counts as unknown: we never guess "open".
import { isPlaceStale } from "@tonightly/contracts";
import { CITY_TZ, cityParts } from "./format";

export const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Add days to "YYYY-MM-DD". */
export function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

/** The city's date, "YYYY-MM-DD". */
export function dateKey(now: Date, tz = CITY_TZ): string {
  const p = cityParts(now, tz);
  return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}

const shortDate = (date: string): string => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));

export type DayHours = { day: number; ranges: Array<[number, number]> };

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
    const raw = hours[KEYS[d]!] ?? hours[String(d)];
    if (raw === undefined || raw === null) {
      week.push({ day: d, ranges: [] });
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

/**
 * "Open now · until 11pm", "Closed now · opens 12pm", or null when hours are not known. `lastVerified` is the
 * last check by a person or the venue. Older than 7 days, or never: the hours are only what the place
 * usually does ("Usually open till 11pm"), never "Open now" (the shared rule, data-rules.ts).
 */
export function openState(hours: Record<string, unknown> | null | undefined, now: Date, lastVerified: string | null, tz = CITY_TZ): OpenState | null {
  const week = parseHours(hours);
  const p = cityParts(now, tz);
  const date0 = dateKey(now, tz);
  const minute = p.hh * 60 + p.mm;
  // Special days replace the weekly hours, for today and for last night's late hours.
  const special = specialFor(hours, date0);
  const lastNight = specialFor(hours, addDays(date0, -1));
  if (!week && !special) return null;
  const stale = isPlaceStale(lastVerified, now);
  const openTill = (b: number): string => (stale ? `Usually open till ${fmt(b)}` : `Open now · until ${fmt(b)}`);
  const opens = (when: string): string => (stale ? `Usually opens ${when}` : `Closed now · opens ${when}`);
  const today = special?.ranges ?? week?.[p.dow]!.ranges ?? [];
  const yesterday = lastNight?.ranges ?? week?.[(p.dow + 6) % 7]!.ranges ?? [];
  for (const [, b] of yesterday) {
    if (b > 24 * 60 && minute < b - 24 * 60) return { open: true, text: openTill(b), closesSoon: b - 24 * 60 - minute <= 60 };
  }
  if (special && !special.ranges.length) return { open: false, text: special.note ? `Closed today · ${special.note}` : "Closed today" };
  for (const [a, b] of today) if (minute >= a && minute < b) return { open: true, text: openTill(b), closesSoon: b - minute <= 60 };
  const later = today.find(([a]) => a > minute);
  if (later) return { open: false, text: opens(fmt(later[0])) };
  for (let i = 1; i <= 7; i++) {
    const dow = (p.dow + i) % 7;
    const first = (specialFor(hours, addDays(date0, i))?.ranges ?? week?.[dow]!.ranges ?? [])[0];
    if (first) return { open: false, text: opens(`${i === 1 ? "tomorrow" : DAY_NAMES[dow]} ${fmt(first[0])}`) };
  }
  return { open: false, text: stale ? "Hours may have changed" : "Closed now" };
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

/** Seven lines, Monday first. A special day in the next seven days replaces that line, with its date. */
export function weekLines(hours: Record<string, unknown> | null | undefined, now: Date = new Date(), tz = CITY_TZ): Array<{ day: string; text: string; today: boolean }> | null {
  const week = parseHours(hours);
  if (!week) return null;
  const p = cityParts(now, tz);
  const date0 = dateKey(now, tz);
  return week.map((d) => {
    const date = addDays(date0, (d.day - p.dow + 7) % 7);
    const special = specialFor(hours, date);
    const text = special ? `${rangesText(special.ranges)} (${shortDate(date)} only)` : rangesText(d.ranges);
    return { day: DAY_NAMES[d.day]!, text, today: d.day === p.dow };
  });
}

/** The special days from `from` on, in the order they are stored. */
export function specialDays(hours: Record<string, unknown> | null | undefined, from: string): Array<{ date: string; ranges: Array<[number, number]> }> {
  const list = hours && Array.isArray(hours.special) ? (hours.special as Array<{ date?: unknown } | null>) : [];
  const dates = list.map((e) => e?.date).filter((d): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= from);
  return dates.map((date) => ({ date, ranges: specialFor(hours, date)?.ranges ?? [] }));
}

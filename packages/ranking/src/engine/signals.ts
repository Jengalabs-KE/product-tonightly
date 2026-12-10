/**
 * The engine's facts, one function each: hours at a time, distance, trending (T22) and its three
 * rows. Pure: no clock, no database.
 */
import type { Activity, ActivityCounts, EngineItem, WeeklyHours } from "./types.js";

const MIN = 60_000;

// ---------------------------------------------------------------------------------------------
// City time and hours
// ---------------------------------------------------------------------------------------------

const formatters = new Map<string, Intl.DateTimeFormat>();

/** Weekday (0 is Sunday), minute of the day and city date of an instant, in the city's time. */
export function cityClock(at: Date, timeZone: string): { weekday: number; minute: number; date: string } {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone, calendar: "gregory", numberingSystem: "latn", hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short",
    });
    formatters.set(timeZone, f);
  }
  const v: Record<string, string> = {};
  for (const p of f.formatToParts(at)) v[p.type] = p.value;
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(v.weekday ?? "");
  return {
    weekday,
    minute: (Number(v.hour) % 24) * 60 + Number(v.minute),
    date: `${v.year}-${v.month}-${v.day}`,
  };
}

function toMinute(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return NaN;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** Open at one instant by weekly hours. */
export function openAtInstant(hours: WeeklyHours, at: Date, timeZone: string): boolean {
  const { weekday, minute } = cityClock(at, timeZone);
  const spansOf = (d: number) => hours[((d + 7) % 7) as 0] ?? [];
  for (const [a, b] of spansOf(weekday)) {
    const from = toMinute(a);
    let to = toMinute(b);
    if (Number.isNaN(from) || Number.isNaN(to)) continue;
    if (to <= from) to += 1440;
    if (minute >= from && minute < to) return true;
  }
  // Yesterday's spans that run past midnight.
  for (const [a, b] of spansOf(weekday - 1)) {
    const from = toMinute(a);
    const to = toMinute(b);
    if (Number.isNaN(from) || Number.isNaN(to) || to > from) continue;
    if (minute < to) return true;
  }
  return false;
}

/**
 * Open for the asked time: open for at least an hour of the window (or the whole window when it is
 * shorter), checked every 15 minutes. Null when the hours are not known.
 */
export function openForWindow(item: EngineItem, start: Date, end: Date, timeZone: string): boolean | null {
  const hours = item.hours;
  const known = hours && typeof hours === "object" && Object.keys(hours).length > 0;
  if (!known) return typeof item.openAtAsk === "boolean" ? item.openAtAsk : null;
  const span = Math.max(0, end.getTime() - start.getTime());
  const need = Math.min(60 * MIN, span);
  const step = 15 * MIN;
  let run = 0;
  for (let t = start.getTime(); t < end.getTime() || t === start.getTime(); t += step) {
    if (openAtInstant(hours!, new Date(t), timeZone)) {
      run += step;
      if (run >= need || need === 0) return true;
    } else run = 0;
    if (span === 0) break;
  }
  return false;
}

// ---------------------------------------------------------------------------------------------
// Distance
// ---------------------------------------------------------------------------------------------

export function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = 6371;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.min(1, Math.sqrt(h)));
}

// ---------------------------------------------------------------------------------------------
// Trending (T22)
// ---------------------------------------------------------------------------------------------

/** Pitches and Takes say more than a save. */
const ACTIVITY_WEIGHTS: ActivityCounts = { saves: 1, pitches: 1.5, takes: 1.5 };
/** Smoothing, so a place going from 0 to 1 is not "up 100%". */
const SMOOTH = 3;
export const TRENDING_DEFAULTS = Object.freeze({
  floor: 6,
  /** This week must be at least this many times the place's own normal week. */
  ownLift: 1.5,
  /** ...and at least its category's normal week. */
  categoryLift: 1,
});

export function weighted(c: ActivityCounts | undefined | null): number {
  if (!c) return 0;
  const n = (x: number) => (Number.isFinite(x) && x > 0 ? x : 0);
  return n(c.saves) * ACTIVITY_WEIGHTS.saves + n(c.pitches) * ACTIVITY_WEIGHTS.pitches + n(c.takes) * ACTIVITY_WEIGHTS.takes;
}

export interface TrendingFacts {
  trending: boolean;
  /** 0 to 1: how far above its own normal, once trending. 0 when not. */
  score: number;
  recent: number;
  ownLift: number;
  categoryLift: number | null;
}

/**
 * Trending = a rise in saves, pitches and Takes against the place's own normal week and its
 * category's, above a minimum-activity floor (T22). A big venue with steady activity is not
 * trending however busy it is; a small place that rises above its own level and the floor is.
 */
export function trendingOf(activity: Activity | null | undefined, floor: number = TRENDING_DEFAULTS.floor): TrendingFacts {
  if (!activity) return { trending: false, score: 0, recent: 0, ownLift: 1, categoryLift: null };
  const recent = weighted(activity.recent);
  const base = weighted(activity.baseline);
  const ownLift = (recent + SMOOTH) / (base + SMOOTH);
  const categoryLift = activity.categoryBaseline ? (recent + SMOOTH) / (weighted(activity.categoryBaseline) + SMOOTH) : null;
  const trending = recent >= floor && ownLift >= TRENDING_DEFAULTS.ownLift && (categoryLift === null || categoryLift >= TRENDING_DEFAULTS.categoryLift);
  const score = trending ? Math.min(1, (ownLift - 1) / 3) : 0;
  return { trending, score: Math.round(score * 1000) / 1000, recent, ownLift, categoryLift };
}

export type TrendRow = "trending" | "new_and_rising" | "reliable";

/**
 * The three rows (T22): Trending (a rise, above the floor), New and rising (listed in the last 8
 * weeks and busier than its first weeks, above half the floor), Reliable (rated 4.2 or more on 20 or
 * more Takes, with steady activity). An item sits in one row at most; null for none.
 */
export function trendRow(item: EngineItem, floor: number = TRENDING_DEFAULTS.floor): TrendRow | null {
  const t = trendingOf(item.activity, floor);
  if (t.trending) return "trending";
  const weeks = item.listedWeeks;
  if (typeof weeks === "number" && weeks <= 8 && t.recent >= floor / 2 && t.ownLift > 1) return "new_and_rising";
  if ((item.rating ?? 0) >= 4.2 && (item.ratingCount ?? 0) >= 20) return "reliable";
  return null;
}

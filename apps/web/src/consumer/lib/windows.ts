// The shared time windows (docs/product/20-explore-and-things-to-do.md, part 2): ONE meaning of Now, Today,
// Tonight, a picked day and This weekend, in the city's time. Explore, the events page, Ask and the home page
// all read this file; no page works out its own "tonight".
//
// Every value lives in WINDOW_SETTINGS below. When the settings move to the server (app_config, key
// explore.time, with a per-city override), this object is the one thing to fill from there.
import { CITY_TZ, cityParts, dayLabel } from "./format";
import { wallToIso } from "./time";

/** The windows of the Explore request. "Tomorrow" is not one: it is `day` with tomorrow's city date. */
export type WindowName = "now" | "today" | "tonight" | "day" | "weekend";

export type WindowSettings = {
  /** The city's time zone. Windows are worked out in it, so a city with clock changes gets the right hours. */
  timeZone: string;
  /** The city day starts at this hour; a night ends at it the next morning. */
  dayStartHour: number;
  /** The day half ends and the night half starts at this hour. */
  nightStartHour: number;
  /** Now: open or on now, or starting within this many minutes. */
  nowAheadMinutes: number;
  /** The weekend starts on this weekday (Monday = 0) at `nightStartHour`. */
  weekendStartDow: number;
  /** The weekend ends on this weekday (Monday = 0) at `dayStartHour`: the end of the city day before it. */
  weekendEndDow: number;
  /** A range that starts "now" is rounded down to this many minutes, so reads share a cache entry. */
  roundMinutes: number;
  /**
   * With `includeStarted`, Tonight and the weekend in progress start this many minutes back: the events route
   * keeps only events that START in the range, so without it an event already on is lost.
   */
  startedLookBackMinutes: number;
  /**
   * The city's public holidays, as city dates. The place for pex25: a holiday beside the weekend joins it.
   * Nothing reads this yet, and the weekend days above are the place for a city's own weekend.
   */
  holidays: readonly string[];
};

export const WINDOW_SETTINGS: Readonly<WindowSettings> = Object.freeze({
  timeZone: CITY_TZ,
  dayStartHour: 5,
  nightStartHour: 17,
  nowAheadMinutes: 120,
  weekendStartDow: 4, // Friday
  weekendEndDow: 0, // Monday
  roundMinutes: 5,
  startedLookBackMinutes: 180,
  holidays: Object.freeze([]),
});

export type WindowRange = { from: string; to: string };
export type WindowOptions = {
  /** Only with `day`: the city date, "2026-12-05". Left out or not a date: the city day now. */
  date?: string;
  /**
   * Only with `tonight` and `weekend`, for event reads: once the window has started, `from` goes back
   * `startedLookBackMinutes`, never before the window's own start. Off by default.
   */
  includeStarted?: boolean;
  settings?: Readonly<WindowSettings>;
};

const DAY_MS = 86_400_000;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A city date as a day number (days since 1970), or null when it is not a real date. */
function dayNumber(date: string | undefined): number | null {
  const m = date ? DATE.exec(date) : null;
  if (!m) return null;
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Date(ms).toISOString().slice(0, 10) === date ? ms / DAY_MS : null;
}
const dateOf = (dayNo: number) => new Date(dayNo * DAY_MS).toISOString().slice(0, 10);
/** Monday = 0. */
const dowOf = (dayNo: number) => (new Date(dayNo * DAY_MS).getUTCDay() + 6) % 7;

/** The city day in progress as a day number: before the day's start hour it is still yesterday. */
function cityDayNumber(now: Date, s: Readonly<WindowSettings>): number {
  const p = cityParts(now, s.timeZone);
  return Date.UTC(p.y, p.m - 1, p.d) / DAY_MS - (p.hh < s.dayStartHour ? 1 : 0);
}

/** "2026-12-05": the city day in progress (at 02:00 on Sunday it is still Saturday), moved by `offset` days. */
export function cityDay(now: Date, offset = 0, settings: Readonly<WindowSettings> = WINDOW_SETTINGS): string {
  return dateOf(cityDayNumber(now, settings) + offset);
}

/** True for a real city date such as "2026-12-05". */
export function isCityDate(date: string | undefined): date is string {
  return dayNumber(date) !== null;
}

/** Days from the city day now to a city date (0 = today, 1 = tomorrow), or null when it is not a date. */
export function daysAhead(date: string | undefined, now: Date, settings: Readonly<WindowSettings> = WINDOW_SETTINGS): number | null {
  const n = dayNumber(date);
  return n === null ? null : n - cityDayNumber(now, settings);
}

// The three instants of a city day, in ms.
const dayStart = (dayNo: number, s: Readonly<WindowSettings>) => Date.parse(wallToIso(dateOf(dayNo), s.dayStartHour * 60, s.timeZone));
const nightStart = (dayNo: number, s: Readonly<WindowSettings>) => Date.parse(wallToIso(dateOf(dayNo), s.nightStartHour * 60, s.timeZone));
const dayEnd = (dayNo: number, s: Readonly<WindowSettings>) => dayStart(dayNo + 1, s);

const iso = (ms: number) => new Date(ms).toISOString();
/** "Now" as a range start: rounded down, so the same range is asked for (and cached) for a few minutes. */
const rounded = (now: Date, s: Readonly<WindowSettings>) => Math.floor(now.getTime() / (s.roundMinutes * 60_000)) * s.roundMinutes * 60_000;

/** A picked city day as its two halves: day (05:00 to 17:00) and night (17:00 to 05:00 the next morning). */
export function dayHalves(date: string, settings: Readonly<WindowSettings> = WINDOW_SETTINGS): { day: WindowRange; night: WindowRange } | null {
  const n = dayNumber(date);
  if (n === null) return null;
  return {
    day: { from: iso(dayStart(n, settings)), to: iso(nightStart(n, settings)) },
    night: { from: iso(nightStart(n, settings)), to: iso(dayEnd(n, settings)) },
  };
}

/**
 * The start and end of a window, as instants. The one function every page uses.
 *
 * - now: from now to two hours ahead (open or on now, or starting soon).
 * - today: from now to 17:00. After 17:00, and between 00:00 and 05:00, the daytime is over: null.
 * - tonight: 17:00 to 05:00. Before 17:00 it starts at 17:00 today; during the night it runs from now to 05:00.
 * - day: that city day, 05:00 to 05:00 the next morning; the day in progress starts from now.
 * - weekend: Friday 17:00 to Monday 05:00; asked during it, from now to its end.
 */
export function windowRange(window: "now" | "tonight" | "day" | "weekend", now: Date, opts?: WindowOptions): WindowRange;
export function windowRange(window: WindowName, now: Date, opts?: WindowOptions): WindowRange | null;
export function windowRange(window: WindowName, now: Date, opts: WindowOptions = {}): WindowRange | null {
  const s = opts.settings ?? WINDOW_SETTINGS;
  const today = cityDayNumber(now, s);
  const from = rounded(now, s);

  if (window === "now") return { from: iso(from), to: iso(from + s.nowAheadMinutes * 60_000) };

  if (window === "today") {
    const end = nightStart(today, s);
    return now.getTime() < end ? { from: iso(from), to: iso(end) } : null;
  }

  // Where Tonight and the weekend count "now" from: further back when events already on are wanted.
  const since = opts.includeStarted ? rounded(new Date(now.getTime() - s.startedLookBackMinutes * 60_000), s) : from;

  if (window === "tonight") {
    return { from: iso(Math.max(since, nightStart(today, s))), to: iso(dayEnd(today, s)) };
  }

  if (window === "day") {
    const day = dayNumber(opts.date) ?? today;
    const start = dayStart(day, s);
    const end = dayEnd(day, s);
    // The day in progress starts from now. A day that is over keeps its own hours.
    return { from: iso(now.getTime() < end ? Math.max(from, start) : start), to: iso(end) };
  }

  // The weekend. A city's own weekend days are the two settings; a public holiday beside the weekend
  // (pex25, `settings.holidays`) will move `startDay` back or `endDay` on, here and nowhere else.
  const length = (s.weekendEndDow - s.weekendStartDow + 7) % 7 || 7;
  let startDay = today - ((dowOf(today) - s.weekendStartDow + 7) % 7);
  if (now.getTime() >= dayStart(startDay + length, s)) startDay += 7;
  const endDay = startDay + length;
  return { from: iso(Math.max(since, nightStart(startDay, s))), to: iso(dayStart(endDay, s)) };
}

/** "17:00": the city's clock, 24-hour. */
export function clock24(at: Date | string | number, tz: string = WINDOW_SETTINGS.timeZone): string {
  const p = cityParts(at, tz);
  return `${String(p.hh).padStart(2, "0")}:${String(p.mm).padStart(2, "0")}`;
}

const NAMES: Record<WindowName, string> = { now: "Now", today: "Today", tonight: "Tonight", day: "", weekend: "This weekend" };

/** The window in words, as the Explore reply labels it: "Tonight, Sat 5 Dec, 17:00 to 05:00". */
export function windowLabel(window: WindowName, now: Date, opts: WindowOptions = {}): string {
  const s = opts.settings ?? WINDOW_SETTINGS;
  const r = windowRange(window, now, opts);
  if (!r) return "Today's daytime is over";
  const tz = s.timeZone;
  if (window === "weekend") return `${NAMES.weekend}, ${dayLabel(r.from, tz)} ${clock24(r.from, tz)} to ${dayLabel(r.to, tz)} ${clock24(r.to, tz)}`;
  // Name the city day the window belongs to: at 02:00 on Sunday, tonight is still Saturday's night.
  // Now is the clock's own day: at 02:00 on Sunday it says Sunday.
  const day = dayLabel(Date.parse(r.from) - (window === "now" ? 0 : s.dayStartHour * 3_600_000), tz);
  return [NAMES[window], day, `${clock24(r.from, tz)} to ${clock24(r.to, tz)}`].filter(Boolean).join(", ");
}

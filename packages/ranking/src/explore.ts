/**
 * Explore rules (docs/product/20, parts 2 and 3) as plain code.
 *
 * - One request shape (`ExploreRequest`): the Explore screen, the Today feeds that show a window,
 *   the web and Tilly's `find_things` all send it, so "tonight" means the same list everywhere.
 * - One meaning of each time window, in city time (`resolveExploreWindow`): the time zone of the
 *   city the person is looking at, never the phone's or the server's.
 * - One function over candidates the database has already scored (`applyExploreRules`): the status
 *   rule, the hard limits, the Tonight rule and the mix rule.
 *
 * Pure: no database, no network and no clock. The instant is always passed in. City time is worked
 * out with the platform's `Intl.DateTimeFormat` and a time zone name; the machine's own zone is
 * never read. Deterministic: the same input in any order gives the same output.
 */

export const EXPLORE_WINDOWS = ["now", "today", "tonight", "tomorrow", "day", "weekend"] as const;
export type ExploreWindowName = (typeof EXPLORE_WINDOWS)[number];

/** In the order of the day. */
export const DAY_PARTS = ["morning", "afternoon", "sundowner", "evening", "late"] as const;
export type DayPart = (typeof DAY_PARTS)[number];

export const EXPLORE_KINDS = ["place", "event", "activity"] as const;
export type ExploreKind = (typeof EXPLORE_KINDS)[number];

export type ExploreWhere =
  | "city"
  | "near_me"
  | { areas: string[] }
  | { point: { lat: number; lng: number }; radiusKm: number };

export interface ExploreFilters {
  /** The most a head, in the city's currency. A hard limit: counted under `budget`. */
  pricePerHeadMax?: number;
  /** Free only. A hard limit: counted under `budget`. */
  free?: boolean;
  groupSize?: number;
  kids?: boolean;
  /** The youngest person going. A hard limit: counted under `age`. */
  minAge?: number;
  setting?: "indoor" | "outdoor";
  bookable?: boolean;
}

export type ExploreSource = "explore" | "today" | "web" | "tilly" | "plan";

/** The one Explore request. It carries no free text. Every field has a default. */
export interface ExploreRequest {
  /** City slug. Default: the person's city, else the launch city (the API fills it in). */
  city?: string;
  /** Default `now`. */
  window?: ExploreWindowName;
  /** Only with `window: "day"`: the city date, `2026-12-06`. */
  date?: string;
  /** Narrow the window to these day parts. Default: all in the window. */
  dayParts?: DayPart[];
  /** Default `city`. */
  where?: ExploreWhere;
  /** Default: all three. */
  kinds?: ExploreKind[];
  /** Categories or thing-to-do kinds. */
  categories?: string[];
  filters?: ExploreFilters;
  /** Default `me`. A Plan uses its group size and each member's hard limits, without saying whose. */
  for?: "me" | { plan: string };
  /** How many cards. Default 20 (8 from Tilly), at most 40. */
  limit?: number;
  cursor?: string;
  /** For counts only. It never changes the order. Default `explore`. */
  source?: ExploreSource;
}

export const EXPLORE_LIMITS = { default: 20, tilly: 8, max: 40 } as const;

/** The request with every default filled in (the city and the cursor stay as sent). */
export function withExploreDefaults(request: ExploreRequest): ExploreRequest & {
  window: ExploreWindowName;
  where: ExploreWhere;
  kinds: ExploreKind[];
  for: "me" | { plan: string };
  limit: number;
  source: ExploreSource;
} {
  const source = request.source ?? "explore";
  if (Array.isArray(request.kinds)) {
    const unknown = request.kinds.find((k) => !(EXPLORE_KINDS as readonly string[]).includes(k));
    if (unknown !== undefined) throw new RangeError(`explore: unknown kind ${String(unknown)}`);
  }
  const asked = EXPLORE_KINDS.filter((k) => request.kinds?.includes(k));
  const fallback = source === "tilly" ? EXPLORE_LIMITS.tilly : EXPLORE_LIMITS.default;
  const limit = typeof request.limit === "number" && request.limit >= 1
    ? Math.min(EXPLORE_LIMITS.max, Math.floor(request.limit))
    : fallback;
  return {
    ...request,
    window: request.window ?? "now",
    where: request.where ?? "city",
    kinds: asked.length > 0 ? asked : [...EXPLORE_KINDS],
    for: request.for ?? "me",
    limit,
    source,
  };
}

/**
 * Every hour and minute value of the Explore time rules. They live in settings
 * (`explore.time.*`), not in code; these are the shape and the defaults.
 * A clock time is minutes after city midnight: 05:00 is 300, 17:00 is 1020, 24:00 is 1440.
 */
export interface ExploreTimeSettings {
  /** The city day starts here (05:00). Before it, the app still says the day before. */
  cityDayStartMinute: number;
  /** Where the day span of Tomorrow and a picked day starts (06:00). */
  daytimeStartMinute: number;
  /** Where Today ends and Tonight starts (17:00). */
  daytimeEndMinute: number;
  /** A part whose `to` is not after its `from` ends on the next calendar day (Late: 23:00 to 05:00). */
  dayParts: Record<DayPart, { from: number; to: number }>;
  /** Now: open or on now, or starting within this many minutes (120). */
  nowLookAheadMinutes: number;
  /** Now: reachable means travel within this many minutes (45). Travel is the database's check. */
  nowTravelMinutes: number;
  /** An event with no end time is taken to last this long (180). */
  eventDefaultMinutes: number;
  /** An event with no end time has ended this long after its start (360). */
  eventEndedAfterMinutes: number;
  /** An event has every day part it overlaps by at least this (30). */
  eventMinOverlapMinutes: number;
  /** A place has a day part when it is open at least this long inside it (60). */
  placeMinOverlapMinutes: number;
  /** Weekdays of the weekend, 0 is Sunday (Saturday and Sunday). A city can set its own. */
  weekendDays: number[];
  /** The weekend starts this many days before its first day (1: Friday for a Saturday start)... */
  weekendStartDaysBefore: number;
  /** ...at this time (17:00). */
  weekendStartMinute: number;
  /** The weekend ends on its last day at this time (24:00). */
  weekendEndMinute: number;
}

export const EXPLORE_TIME_DEFAULTS: ExploreTimeSettings = Object.freeze({
  cityDayStartMinute: 5 * 60,
  daytimeStartMinute: 6 * 60,
  daytimeEndMinute: 17 * 60,
  dayParts: Object.freeze({
    morning: Object.freeze({ from: 6 * 60, to: 12 * 60 }),
    afternoon: Object.freeze({ from: 12 * 60, to: 17 * 60 }),
    sundowner: Object.freeze({ from: 17 * 60, to: 19 * 60 }),
    evening: Object.freeze({ from: 19 * 60, to: 23 * 60 }),
    late: Object.freeze({ from: 23 * 60, to: 5 * 60 }),
  }),
  nowLookAheadMinutes: 120,
  nowTravelMinutes: 45,
  eventDefaultMinutes: 180,
  eventEndedAfterMinutes: 360,
  eventMinOverlapMinutes: 30,
  placeMinOverlapMinutes: 60,
  weekendDays: Object.freeze([6, 0]) as unknown as number[],
  weekendStartDaysBefore: 1,
  weekendStartMinute: 17 * 60,
  weekendEndMinute: 24 * 60,
}) as ExploreTimeSettings;

/** What Explore needs to know about a city's calendar. */
export interface CityCalendar {
  /** IANA name: `Africa/Nairobi`. */
  timeZone: string;
  /** Public holidays as city dates, `YYYY-MM-DD`. */
  holidays: readonly string[];
  /** Weekdays of this city's weekend, 0 is Sunday. Default: the setting (Saturday and Sunday). */
  weekendDays?: readonly number[];
}

export interface ExploreSpan {
  /** `day` and `night` for Tomorrow and a picked day; `all` for a window of one span. */
  name: "day" | "night" | "all";
  start: Date;
  end: Date;
}

export interface ExploreWindow {
  name: ExploreWindowName;
  /** The instant the window was worked out for. The rules read the time from here, never a clock. */
  at: Date;
  start: Date;
  end: Date;
  /** One span, or the day and the night of one day. Empty when there is no window of cards. */
  spans: ExploreSpan[];
  timeZone: string;
  /** The city date the window belongs to. At 01:00 on Sunday, tonight still belongs to Saturday. */
  cityDate: string;
  /** The day parts the window covers, narrowed to the ones asked for. */
  dayParts: DayPart[];
  /** "Tonight, Sat 5 Dec, 17:00 to 05:00". */
  label: string;
  /** Today after the day has ended: no window of cards, two offers instead. */
  dayOver?: true;
  offers?: ExploreWindowName[];
}

/** A row the database has already scored. Which fields are read depends on the kind. */
export interface ExploreCandidate {
  kind: ExploreKind;
  id: string;
  score: number;
  category?: string | null;
  areaId?: string | null;
  /** `cancelled` and `ended` never show. */
  status?: string | null;
  /** Events: the start, and the end when it is known. A string must carry its offset. */
  startsAt?: Date | string | null;
  endsAt?: Date | string | null;
  /** Places and things to do: when it is open around the window, as instants. */
  openSpans?: { start: Date | string; end: Date | string }[] | null;
  /** Things to do: the curated day parts. A place can carry its own when it has no open spans. */
  dayParts?: DayPart[] | null;
  /** In the city's currency, per head. Events: the lowest ticket price. */
  pricePerHead?: number | null;
  free?: boolean | null;
  /** The youngest age let in. */
  ageLimit?: number | null;
  /** Hard limits the database found this row to break: `allergy`, `diet`, `faith`, `age`. */
  limitsHit?: string[] | null;
  /** The weighted parts behind the score. Never returned. */
  parts?: Record<string, unknown>;
  flags?: string[];
  display?: Record<string, unknown>;
}

/** What leaves: no score, no weight, no parts, no limit that was hit. */
export interface ExploreCard {
  kind: ExploreKind;
  id: string;
  category?: string;
  areaId?: string;
  status?: string;
  startsAt?: string;
  endsAt?: string;
  flags: string[];
  display: Record<string, unknown>;
}

export interface ExploreResult {
  cards: ExploreCard[];
  /** How many were left out and why: `{ "budget": 3, "hours": 2 }`. Each row is counted once. */
  leftOut: Record<string, number>;
}

export interface ExploreRuleOptions {
  /** Cards on one screen, for the area share of the mix rule. Default 10. */
  screen?: number;
  /** The same settings the window was worked out with. */
  settings?: ExploreTimeSettings;
}

// ---------------------------------------------------------------------------------------------
// City time
// ---------------------------------------------------------------------------------------------

const MIN = 60_000;
const DAY = 86_400_000;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

const formatters = new Map<string, Intl.DateTimeFormat>();

/**
 * The city's wall clock at an instant, as milliseconds on a UTC scale: 17:00 on 5 Dec in the city
 * comes back as `Date.UTC(2026, 11, 5, 17)`. Throws a RangeError for an unknown time zone.
 */
function needZone(timeZone: unknown): asserts timeZone is string {
  if (typeof timeZone !== "string" || timeZone === "") {
    throw new RangeError("explore: the city needs a time zone name, never the machine's own");
  }
}

function wallOf(ms: number, timeZone: string): number {
  needZone(timeZone);
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      calendar: "gregory",
      numberingSystem: "latn",
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatters.set(timeZone, f);
  }
  const v = { year: 0, month: 1, day: 1, hour: 0, minute: 0, second: 0 };
  for (const p of f.formatToParts(new Date(ms))) {
    if (p.type in v) v[p.type as keyof typeof v] = Number(p.value);
  }
  return Date.UTC(v.year, v.month - 1, v.day, v.hour % 24, v.minute, v.second);
}

function offsetOf(ms: number, timeZone: string): number {
  return wallOf(ms, timeZone) - Math.floor(ms / 1000) * 1000;
}

const instants = new Map<string, number>();

/**
 * The instant of a wall-clock time in the city. A time the clock repeats (clocks go back) takes
 * the first; a time the clock skips (clocks go forward) moves on by the size of the jump.
 */
function instantOf(wall: number, timeZone: string): number {
  const key = `${timeZone}|${wall}`;
  const known = instants.get(key);
  if (known !== undefined) return known;
  const before = wall - offsetOf(wall - DAY, timeZone);
  const after = wall - offsetOf(wall + DAY, timeZone);
  let out = before;
  if (before !== after) {
    const okBefore = wallOf(before, timeZone) === wall;
    const okAfter = wallOf(after, timeZone) === wall;
    if (okBefore && okAfter) out = Math.min(before, after);
    else if (okAfter) out = after;
    else if (!okBefore) out = Math.max(before, after);
  }
  if (instants.size > 4096) instants.clear();
  instants.set(key, out);
  return out;
}

/** A calendar date is kept as its UTC midnight; `minute` counts from the city's midnight. */
function at(day: number, minute: number, timeZone: string): number {
  return instantOf(day + minute * MIN, timeZone);
}

function localOf(ms: number, timeZone: string): { calDay: number; minute: number } {
  const wall = wallOf(ms, timeZone);
  const calDay = Math.floor(wall / DAY) * DAY;
  return { calDay, minute: Math.floor((wall - calDay) / MIN) };
}

/** The city day an instant belongs to: before the day start it is still the day before. */
function cityDayOf(ms: number, timeZone: string, s: ExploreTimeSettings): number {
  const { calDay, minute } = localOf(ms, timeZone);
  return minute < s.cityDayStartMinute ? calDay - DAY : calDay;
}

function dateString(day: number): string {
  return new Date(day).toISOString().slice(0, 10);
}

function parseCityDate(text: unknown): number {
  if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return NaN;
  const day = Date.parse(`${text}T00:00:00Z`);
  return Number.isNaN(day) || dateString(day) !== text ? NaN : day;
}

function two(n: number): string {
  return String(n).padStart(2, "0");
}

function dayLabel(day: number): string {
  const d = new Date(day);
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

function clockLabel(minute: number): string {
  return `${two(Math.floor(minute / 60))}:${two(minute % 60)}`;
}

/** An instant in the city's own time with its offset: `2026-12-05T17:00:00+03:00`. */
export function cityIso(instant: Date, timeZone: string): string {
  const ms = instant.getTime();
  needZone(timeZone);
  if (Number.isNaN(ms)) throw new RangeError("cityIso: not a valid instant");
  const wall = wallOf(ms, timeZone);
  const offset = Math.round((wall - Math.floor(ms / 1000) * 1000) / MIN);
  const abs = Math.abs(offset);
  return `${new Date(wall).toISOString().slice(0, 19)}${offset < 0 ? "-" : "+"}${two(Math.floor(abs / 60))}:${two(abs % 60)}`;
}

// ---------------------------------------------------------------------------------------------
// Day parts
// ---------------------------------------------------------------------------------------------

/** One day part of one city day, as instants. */
function partSpan(day: number, part: DayPart, timeZone: string, s: ExploreTimeSettings): [number, number] {
  const { from, to } = s.dayParts[part];
  const startDay = from >= s.cityDayStartMinute ? day : day + DAY;
  const endDay = to > from ? startDay : startDay + DAY;
  return [at(startDay, from, timeZone), at(endDay, to, timeZone)];
}

function overlap(a: number, b: number, c: number, d: number): number {
  return Math.max(0, Math.min(b, d) - Math.max(a, c));
}

function partsOf(a: number, b: number, timeZone: string, minMs: number, s: ExploreTimeSettings): DayPart[] {
  if (!(b > a)) return [];
  const longest = new Map<DayPart, number>();
  const loose = new Map<DayPart, number>();
  const last = cityDayOf(b, timeZone, s);
  let day = cityDayOf(a, timeZone, s) - DAY;
  // Ten city days show every day part a longer span can have.
  for (let n = 0; day <= last && n < 10; day += DAY, n++) {
    for (const part of DAY_PARTS) {
      const [from, to] = partSpan(day, part, timeZone, s);
      const inside = overlap(a, b, from, to);
      // The hour between the day start and the morning belongs to no day part. It counts toward
      // the morning only when no day part reaches the minimum.
      const before = part === "morning" ? overlap(a, b, at(day, s.cityDayStartMinute, timeZone), from) : 0;
      if (inside > (longest.get(part) ?? 0)) longest.set(part, inside);
      if (inside + before > (loose.get(part) ?? 0)) loose.set(part, inside + before);
    }
  }
  const need = Math.max(1, minMs);
  const reached = DAY_PARTS.filter((p) => (longest.get(p) ?? 0) >= need);
  if (reached.length > 0) return reached;
  let pick: DayPart | undefined;
  let most = 0;
  for (const p of DAY_PARTS) {
    const v = loose.get(p) ?? 0;
    if (v > most) {
      most = v;
      pick = p;
    }
  }
  return pick ? [pick] : [];
}

/**
 * The day parts a span has, in the order of the day: every day part it overlaps by at least
 * `minOverlapMinutes` in one go (30 for events, 60 for places). An overlap under the minimum does
 * not count.
 *
 * A span that reaches the minimum in no day part takes the one it overlaps most (the earlier one on
 * a tie), so a 20-minute event still has a day part. The hour from 05:00 to 06:00 belongs to no day
 * part; for this last rule it counts as morning, so something open only then is shown as morning.
 */
export function dayPartsBetween(
  start: Date,
  end: Date,
  city: Pick<CityCalendar, "timeZone">,
  minOverlapMinutes: number,
  settings: ExploreTimeSettings = EXPLORE_TIME_DEFAULTS,
): DayPart[] {
  needZone(city.timeZone);
  return partsOf(start.getTime(), end.getTime(), city.timeZone, minOverlapMinutes * MIN, settings);
}

// ---------------------------------------------------------------------------------------------
// Windows
// ---------------------------------------------------------------------------------------------

type RawSpan = { name: ExploreSpan["name"]; start: number; end: number };

function weekendRun(now: number, calDay: number, city: CityCalendar, s: ExploreTimeSettings): { first: number; last: number } {
  const days = new Set((city.weekendDays && city.weekendDays.length > 0 ? city.weekendDays : s.weekendDays)
    .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6));
  if (days.size === 0 || days.size === 7) throw new RangeError("explore: the weekend needs one to six weekdays");
  const holidays = new Set(city.holidays);
  const weekendDay = (d: number) => days.has(new Date(d).getUTCDay());
  const off = (d: number) => weekendDay(d) || holidays.has(dateString(d));
  // A run is a row of days off that holds a weekend day: a holiday beside the weekend joins it,
  // a holiday in the middle of the week does not make one.
  let from = calDay;
  for (let tries = 0; tries < 400; tries++) {
    let first = from;
    for (let n = 0; n < 400 && !off(first); n++) first += DAY;
    let last = first;
    for (let n = 0; n < 400 && off(first - DAY); n++) first -= DAY;
    for (let n = 0; n < 400 && off(last + DAY); n++) last += DAY;
    let holds = false;
    for (let d = first; d <= last; d += DAY) holds ||= weekendDay(d);
    if (holds && at(last, s.weekendEndMinute, city.timeZone) > now) return { first, last };
    from = last + DAY;
  }
  throw new RangeError("explore: no weekend found in the city calendar");
}

/**
 * Work out a window in city time.
 *
 * - `now`: from the instant to 2 hours ahead.
 * - `today`: from the instant to 17:00. After 17:00 (and before 05:00, which still belongs to the
 *   day before) the daytime is over: `dayOver` with the offers Tonight and Tomorrow, no spans.
 * - `tonight`: 17:00 to 05:00. Asked during the night, it is the night in progress, from the instant.
 * - `tomorrow`, `day`: the day (06:00 to 17:00) and the night (17:00 to 05:00) as two spans. A span
 *   already under way starts at the instant; a span already over is left out.
 * - `weekend`: Friday 17:00 to Sunday 24:00; a public holiday beside it joins. Asked during the
 *   weekend, it runs from the instant. Asked after it, it is the next one.
 *
 * Throws a RangeError for an instant that is not valid, an unknown time zone, an unknown window,
 * or `day` without a real `date`.
 */
export function resolveExploreWindow(
  request: ExploreRequest,
  instant: Date,
  city: CityCalendar,
  settings: ExploreTimeSettings = EXPLORE_TIME_DEFAULTS,
): ExploreWindow {
  const s = settings;
  const tz = city.timeZone;
  needZone(tz);
  const now = instant.getTime();
  if (Number.isNaN(now)) throw new RangeError("explore: the instant is not a valid date");
  const name = request.window ?? "now";
  const { calDay, minute } = localOf(now, tz);
  const today = minute < s.cityDayStartMinute ? calDay - DAY : calDay;
  const clock = (ms: number) => clockLabel(localOf(ms, tz).minute);

  let cityDay = today;
  let spans: RawSpan[] = [];
  let label = "";
  let dayOver = false;

  const dayAndNight = (day: number, lead: string) => {
    const dayStart = at(day, s.daytimeStartMinute, tz);
    const dayEnd = at(day, s.daytimeEndMinute, tz);
    const nightEnd = at(day + DAY, s.cityDayStartMinute, tz);
    cityDay = day;
    spans = [
      { name: "day" as const, start: Math.max(now, dayStart), end: dayEnd },
      { name: "night" as const, start: Math.max(now, dayEnd), end: nightEnd },
    ].filter((x) => x.end > x.start);
    const first = spans[0];
    label = first ? `${lead}${dayLabel(day)}, ${clock(first.start)} to ${clock(nightEnd)}` : `${lead}${dayLabel(day)}, over`;
  };

  switch (name) {
    case "now": {
      const end = now + s.nowLookAheadMinutes * MIN;
      spans = [{ name: "all", start: now, end }];
      label = `Now, ${dayLabel(today)}, ${clock(now)} to ${clock(end)}`;
      break;
    }
    case "today": {
      const end = at(today, s.daytimeEndMinute, tz);
      if (now >= end) {
        dayOver = true;
        label = "Today's daytime is over";
      } else {
        spans = [{ name: "all", start: now, end }];
        label = `Today, ${dayLabel(today)}, ${clock(now)} to ${clock(end)}`;
      }
      break;
    }
    case "tonight": {
      const start = Math.max(now, at(today, s.daytimeEndMinute, tz));
      const end = at(today + DAY, s.cityDayStartMinute, tz);
      spans = [{ name: "all", start, end }];
      label = `Tonight, ${dayLabel(today)}, ${clock(start)} to ${clock(end)}`;
      break;
    }
    case "tomorrow":
      dayAndNight(today + DAY, "Tomorrow, ");
      break;
    case "day": {
      const day = parseCityDate(request.date);
      if (Number.isNaN(day)) throw new RangeError("explore: window `day` needs a city date like 2026-12-06");
      dayAndNight(day, "");
      break;
    }
    case "weekend": {
      const run = weekendRun(now, calDay, city, s);
      const start = Math.max(now, at(run.first - s.weekendStartDaysBefore * DAY, s.weekendStartMinute, tz));
      const end = at(run.last, s.weekendEndMinute, tz);
      spans = [{ name: "all", start, end }];
      cityDay = cityDayOf(start, tz, s);
      const from = localOf(start, tz);
      // 24:00 on the last day reads better than 00:00 on the day after.
      const endLabel = s.weekendEndMinute % (24 * 60) === 0 && s.weekendEndMinute > 0
        ? `${dayLabel(run.last + (s.weekendEndMinute / (24 * 60) - 1) * DAY)} 24:00`
        : `${dayLabel(localOf(end, tz).calDay)} ${clock(end)}`;
      label = `This weekend, ${dayLabel(from.calDay)} ${clockLabel(from.minute)} to ${endLabel}`;
      break;
    }
    default:
      throw new RangeError(`explore: unknown window ${String(name)}`);
  }

  const covered = new Set<DayPart>();
  for (const x of spans) for (const p of partsOf(x.start, x.end, tz, MIN, s)) covered.add(p);
  const asked = askedParts(request);
  const first = spans[0];
  const last = spans[spans.length - 1];
  const out: ExploreWindow = {
    name,
    at: new Date(now),
    start: new Date(first ? first.start : now),
    end: new Date(last ? last.end : now),
    spans: spans.map((x) => ({ name: x.name, start: new Date(x.start), end: new Date(x.end) })),
    timeZone: tz,
    cityDate: dateString(cityDay),
    dayParts: DAY_PARTS.filter((p) => covered.has(p) && (!asked || asked.has(p))),
    label,
  };
  if (dayOver) {
    out.dayOver = true;
    out.offers = ["tonight", "tomorrow"];
  }
  return out;
}

function askedParts(request: ExploreRequest): Set<DayPart> | null {
  if (Array.isArray(request.dayParts)) {
    const unknown = request.dayParts.find((p) => !(DAY_PARTS as readonly string[]).includes(p));
    if (unknown !== undefined) throw new RangeError(`explore: unknown day part ${String(unknown)}`);
  }
  const asked = DAY_PARTS.filter((p) => request.dayParts?.includes(p));
  return asked.length > 0 ? new Set(asked) : null;
}

// ---------------------------------------------------------------------------------------------
// Rules over scored candidates
// ---------------------------------------------------------------------------------------------

/** A string must say its own offset (`Z` or `+03:00`), so the machine's zone is never used. */
function toMs(value: unknown): number {
  if (value instanceof Date) return value.getTime();
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}(:?\d{2})?)$/i.test(value)) {
    return Date.parse(value);
  }
  return NaN;
}

/** A number from a number or from numeric text (the `pg` driver sends bigint and numeric as text). */
function num(value: unknown): number | undefined {
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (typeof value === "bigint") return Number(value);
  if (typeof value === "string" && /^\s*[+-]?(\d+\.?\d*|\.\d+)\s*$/.test(value)) return Number(value);
  return undefined;
}

const present = (value: unknown): boolean => value !== null && value !== undefined;

/** The limit keys a row carries. Any non-empty value is a hit; a value that is not a text counts as `other`. */
function hitsOf(raw: unknown): string[] {
  if (!present(raw) || raw === false || raw === "" || raw === 0) return [];
  const out: string[] = [];
  for (const k of Array.isArray(raw) ? raw : [raw]) {
    if (typeof k === "string") {
      if (k !== "") out.push(k);
    } else if (present(k) && k !== false && k !== 0) out.push("other");
  }
  return out;
}

function scoreOf(c: ExploreCandidate): number {
  return typeof c.score === "number" && !Number.isNaN(c.score) ? c.score : -Infinity;
}

function text(a: string | null | undefined, b: string | null | undefined): number {
  const x = a ?? "";
  const y = b ?? "";
  return x < y ? -1 : x > y ? 1 : 0;
}

function byScore(a: ExploreCandidate, b: ExploreCandidate): number {
  const x = scoreOf(a);
  const y = scoreOf(b);
  return (x === y ? 0 : y > x ? 1 : -1) || text(a.id, b.id) || text(a.kind, b.kind)
    || text(a.category, b.category) || text(a.areaId, b.areaId);
}

function label(value: string | null | undefined): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

/** Cancelled and ended never show: not in the cards and not in the counts. */
function isGone(c: ExploreCandidate, now: number, s: ExploreTimeSettings): boolean {
  const status = typeof c.status === "string" ? c.status.trim().toLowerCase() : "";
  // `postponed` and `moved` events and `closed_temporarily` places are for the SQL half to decide
  // (it must not send a postponed event with its old start time).
  if (status === "cancelled" || status === "canceled" || status === "ended" || status === "closed_permanently") return true;
  if (c.kind !== "event") return false;
  const start = toMs(c.startsAt);
  if (Number.isNaN(start)) return false;
  const end = toMs(c.endsAt);
  if (end > start) return now >= end;
  return now >= start + s.eventEndedAfterMinutes * MIN;
}

interface Fit {
  now: boolean;
  timeZone: string;
  /** The window's spans, joined where they touch. */
  spans: [number, number][];
  asked: Set<DayPart> | null;
  parts: Set<DayPart>;
  settings: ExploreTimeSettings;
}

/**
 * A short row across the 17:00 or 05:00 edge of a window can fall under the minimum on both sides
 * (an event 16:40 to 17:20 has 20 minutes in Today and 20 in Tonight). Then the window that holds
 * the larger share gets it; on a tie the earlier window. Only a real edge counts, not the instant
 * the window was asked at.
 */
function edgeShareWins(from: number, to: number, start: number, end: number, share: number, fit: Fit): boolean {
  if (fit.now) return false;
  const s = fit.settings;
  const isEdge = (ms: number) => {
    const m = localOf(ms, fit.timeZone).minute;
    return m === s.daytimeEndMinute || m === s.cityDayStartMinute;
  };
  if (to > end && isEdge(end)) return share >= to - end;
  if (from < start && isEdge(start)) return share > start - from;
  return false;
}

function timesFit(times: [number, number][], minMs: number, fit: Fit): boolean {
  for (const [from, to] of times) {
    for (const [start, end] of fit.spans) {
      const lo = Math.max(from, start);
      const hi = Math.min(to, end);
      if (hi <= lo) continue;
      // Now: open or on at any point of the look-ahead. Other windows: the minimum, or all of the
      // row's own time or all of the window when that is shorter.
      const need = fit.now ? 1 : Math.max(1, Math.min(minMs, to - from, end - start));
      if (hi - lo < need && !edgeShareWins(from, to, start, end, hi - lo, fit)) continue;
      if (!fit.asked) return true;
      if (partsOf(lo, hi, fit.timeZone, minMs, fit.settings).some((p) => fit.asked!.has(p))) return true;
    }
  }
  return false;
}

function fitsWindow(c: ExploreCandidate, fit: Fit): boolean {
  const s = fit.settings;
  // Day parts were asked and the window has none of them left: nothing fits, known hours or not.
  if (fit.asked && fit.parts.size === 0) return false;
  if (c.kind === "event") {
    const start = toMs(c.startsAt);
    if (Number.isNaN(start)) return false;
    const end = toMs(c.endsAt);
    const times: [number, number][] = [[start, end > start ? end : start + s.eventDefaultMinutes * MIN]];
    return timesFit(times, s.eventMinOverlapMinutes * MIN, fit);
  }
  if (Array.isArray(c.openSpans)) {
    const times: [number, number][] = [];
    for (const span of c.openSpans) {
      const from = toMs(span?.start);
      const to = toMs(span?.end);
      if (to > from) times.push([from, to]);
    }
    if (!timesFit(times, s.placeMinOverlapMinutes * MIN, fit)) return false;
  }
  if (Array.isArray(c.dayParts) && !c.dayParts.some((p) => fit.parts.has(p))) return false;
  // A row with no hours and no day parts says nothing about time, so time does not remove it.
  return true;
}

/**
 * The same `kind:id` sent more than once becomes one row, before any rule, and fails closed: gone
 * when any copy is cancelled or ended (the row is then dropped and not counted), the limits any
 * copy hit, the highest price and age limit, and free only when every copy is free. The copy with
 * the best score (rows come sorted) stands for the rest. Order of first appearance is kept.
 */
function joinCopies(sorted: readonly ExploreCandidate[], now: number, s: ExploreTimeSettings): ExploreCandidate[] {
  const groups = new Map<string, ExploreCandidate[]>();
  for (const c of sorted) {
    const key = `${c.kind}:${c.id}`;
    const g = groups.get(key);
    if (g) g.push(c);
    else groups.set(key, [c]);
  }
  const out: ExploreCandidate[] = [];
  for (const copies of groups.values()) {
    if (copies.some((c) => isGone(c, now, s))) continue;
    const first = copies[0]!;
    if (copies.length === 1) {
      out.push(first);
      continue;
    }
    const hits = new Set<string>();
    let price: number | undefined;
    let age: number | undefined;
    // A value that is there but cannot be read stays unreadable (NaN) in the joined row.
    let badPrice = false;
    let badAge = false;
    for (const c of copies) {
      for (const k of hitsOf(c.limitsHit)) hits.add(k);
      const p = num(c.pricePerHead);
      if (p !== undefined) price = Math.max(price ?? -Infinity, p);
      else if (present(c.pricePerHead)) badPrice = true;
      const a = num(c.ageLimit);
      if (a !== undefined) age = Math.max(age ?? -Infinity, a);
      else if (present(c.ageLimit)) badAge = true;
    }
    const joined: ExploreCandidate = { ...first, limitsHit: [...hits].sort(), free: copies.every((c) => c.free === true) };
    if (price !== undefined) joined.pricePerHead = price;
    if (age !== undefined) joined.ageLimit = age;
    if (badPrice) joined.pricePerHead = Number.NaN;
    if (badAge) joined.ageLimit = Number.NaN;
    out.push(joined);
  }
  return out;
}

const LIMIT_ORDER =["allergy", "diet", "faith", "age", "budget"];

/** The key of the first hard limit a row breaks, or undefined. A hard limit removes; it never lowers a score. */
function hardLimit(c: ExploreCandidate, request: ExploreRequest): string | undefined {
  const f = request.filters ?? {};
  const price = num(c.pricePerHead);
  // A price that is there but cannot be read is a hit when a price limit is set.
  const priceBad = present(c.pricePerHead) && price === undefined;
  // A known price wins over the `free` flag when they disagree.
  const isFree = price !== undefined ? price === 0 : !priceBad && c.free === true;
  if (f.free === true && !isFree) return "budget";
  if (typeof f.pricePerHeadMax === "number" && (priceBad || (!isFree && price !== undefined && price > f.pricePerHeadMax))) return "budget";
  const age = num(c.ageLimit);
  const ageBad = present(c.ageLimit) && age === undefined;
  if (typeof f.minAge === "number" && (ageBad || (age !== undefined && age > 0 && f.minAge < age))) return "age";
  const hit = hitsOf(c.limitsHit);
  if (hit.length === 0) return undefined;
  return LIMIT_ORDER.find((k) => hit.includes(k)) ?? [...hit].sort()[0];
}

interface MixState {
  category: string | undefined;
  run: number;
}

const MAX_RUN = 3;

function normalScreen(screen: number | undefined): number {
  return typeof screen === "number" && screen >= 2 ? Math.floor(screen) : 10;
}

/**
 * Can the cards left (`taking` is the one about to go out, not yet taken off `counts`) be put in
 * some order with no more than 3 of one category in a row? `run` is the run of `last` once the
 * taken card is out. A category with n cards fits when n is at most the room before the first
 * other card (3, less the run when it is the last category out) plus 3 after each other card.
 * Cards with no category count as other cards: they break a run.
 */
function restCanKeepRule(
  counts: Map<string, number>,
  total: number,
  taking: string | undefined,
  run: number,
  last: string | undefined,
): boolean {
  for (const [k, n0] of counts) {
    const n = k === taking ? n0 - 1 : n0;
    if (n <= 0) continue;
    const first = k === last ? Math.max(0, MAX_RUN - run) : MAX_RUN;
    if (n > first + MAX_RUN * (total - n)) return false;
  }
  return true;
}

/**
 * The mix rule over one group, in place after what is already out: at most 3 of one category in a
 * row, and no more than half of a screen from one area. Each slot takes the best-scored card that
 * keeps the category rule and still leaves cards that can keep it (a count check), so a plain
 * reorder is found when one exists. Among those the area rule is applied as before. When no order
 * can keep the category rule, the old way stands: the category rule is kept before the area rule
 * where it can be, and when what is left is all one category, score order stands. It only reorders.
 */
function mixInto(out: ExploreCandidate[], group: ExploreCandidate[], screen: number, state: MixState): void {
  const half = Math.floor(screen / 2);
  const left = [...group];
  // Cards left per category, so a slot can tell whether the rest can still keep the category rule.
  const counts = new Map<string, number>();
  for (const c of left) {
    const k = label(c.category);
    if (k !== undefined) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  while (left.length > 0) {
    // The area share is counted over the last `screen - 1` cards (a sliding screen), so the next
    // card tries to keep any `screen` cards in a row at `half` or fewer from one area. The pick is
    // greedy with no look-ahead for the area rule, so it can still break it where a clean order exists.
    const recent = out.slice(Math.max(0, out.length - (screen - 1)));
    const inRecent = (area: string) => recent.filter((x) => label(x.areaId) === area).length;
    // A card is open when taking it breaks no category rule and the cards left can still be placed
    // with none broken. When no card is open, every card is (the old behaviour).
    const openByCategory = new Map<string, boolean>();
    const isOpen = (c: ExploreCandidate): boolean => {
      const k = label(c.category);
      const cacheKey = k ?? "";
      const known = openByCategory.get(cacheKey);
      if (known !== undefined) return known;
      let ok: boolean;
      if (k !== undefined && k === state.category && state.run >= MAX_RUN) ok = false;
      else {
        const run = k === undefined ? 0 : k === state.category ? state.run + 1 : 1;
        ok = restCanKeepRule(counts, left.length - 1, k, run, k);
      }
      openByCategory.set(cacheKey, ok);
      return ok;
    };
    const anyOpen = left.some(isOpen);
    let pick = 0;
    let best = 4;
    for (let i = 0; i < left.length && best > 0; i++) {
      const c = left[i]!;
      if (anyOpen && !isOpen(c)) continue;
      const category = label(c.category);
      const area = label(c.areaId);
      const breaks = (category !== undefined && category === state.category && state.run >= MAX_RUN ? 2 : 0)
        + (area !== undefined && inRecent(area) >= half ? 1 : 0);
      if (breaks < best) {
        best = breaks;
        pick = i;
      }
    }
    const c = left.splice(pick, 1)[0]!;
    const category = label(c.category);
    if (category !== undefined) counts.set(category, (counts.get(category) ?? 1) - 1);
    state.run = category !== undefined && category === state.category ? state.run + 1 : category !== undefined ? 1 : 0;
    state.category = category;
    out.push(c);
  }
}

/** Where a list breaks the mix rule (used by tests and by the API's own guard). Empty when it holds. */
export function exploreMixBreaks(
  cards: readonly { category?: string | null; areaId?: string | null }[],
  screen?: number,
): string[] {
  const size = normalScreen(screen);
  const half = Math.floor(size / 2);
  const out: string[] = [];
  let run = 0;
  let last: string | undefined;
  cards.forEach((c, i) => {
    const category = label(c.category);
    const area = label(c.areaId);
    run = category !== undefined && category === last ? run + 1 : category !== undefined ? 1 : 0;
    last = category;
    if (run > MAX_RUN) out.push(`card ${i}: ${run} of category ${category} in a row`);
    if (area !== undefined) {
      // Any `size` cards in a row (a sliding screen), not fixed pages.
      let n = 0;
      for (let j = Math.max(0, i - size + 1); j <= i; j++) if (label(cards[j]!.areaId) === area) n++;
      if (n > half) out.push(`card ${i}: ${n} of ${size} on the screen from area ${area}`);
    }
  });
  return out;
}

const HIDDEN_DISPLAY_KEYS = new Set(["score", "parts", "weight", "cost"]);

/** A copy of `display` with no `score`, `parts`, `weight` or `cost` key at any depth. */
function cleanDisplay(value: unknown, depth = 0): unknown {
  if (depth > 8) return value;
  if (Array.isArray(value)) return value.map((v) => cleanDisplay(v, depth + 1));
  if (value !== null && typeof value === "object") {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) return value;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (!HIDDEN_DISPLAY_KEYS.has(k.toLowerCase())) Object.defineProperty(out, k, { value: cleanDisplay(v, depth + 1), enumerable: true, writable: true, configurable: true });
    }
    return out;
  }
  return value;
}

const LEFT_OUT_KEYS = new Set(["hours", "budget", "age", "allergy", "diet", "faith"]);

function toCard(c: ExploreCandidate): ExploreCard {
  const card: ExploreCard = {
    kind: c.kind,
    id: c.id,
    flags: (Array.isArray(c.flags) ? c.flags : []).filter((f): f is string => typeof f === "string"),
    display: (cleanDisplay(c.display ?? {}) ?? {}) as Record<string, unknown>,
  };
  const category = label(c.category);
  const area = label(c.areaId);
  const status = label(c.status);
  if (category !== undefined) card.category = category;
  if (area !== undefined) card.areaId = area;
  if (status !== undefined) card.status = status;
  if (c.kind === "event") {
    const start = toMs(c.startsAt);
    const end = toMs(c.endsAt);
    if (!Number.isNaN(start)) card.startsAt = new Date(start).toISOString();
    if (end > start) card.endsAt = new Date(end).toISOString();
  }
  return card;
}

/**
 * Apply the Explore rules to candidates the database has already scored. In this order:
 *
 * (a) drop every kind that is not asked for;
 * (b) drop cancelled and ended, always: an event has ended after its end, or 6 hours after its
 *     start when it has no end. These are never counted and never returned;
 * (c) drop what does not fit the window or the asked day parts, counted under `hours`;
 * (d) apply the hard limits, each counted under its own key: `budget`, `age`, and every limit the
 *     row already carries as hit. A hard limit removes; it never lowers a score;
 * (e) order: for `tonight`, events first, then places, then things to do; every event that passed
 *     (a) to (d) is in the result and can only move among events. Other windows: by score, ties on id;
 * (f) the mix rule inside each group, which only reorders;
 * (g) cut to `limit` last. Tonight's events are never cut: with more fitting events than `limit`,
 *     the result is the events only, all of them, in order.
 *
 * Paging: the count check in (g) looks at the whole group before the cut, so a page can hold
 * lower-scored cards ahead of higher ones (5 restaurants over 15 bars: `r0, b00, b01, b02, r1, ...`).
 * The next page must therefore continue the mixed order, never restart from a score: a cursor that
 * pages by score would skip cards or repeat them.
 *
 * The time is read from `window.at`, never from a clock. A window with no spans (`dayOver`) gives
 * no cards and no counts. The categories, where, group size, kids, setting and bookable filters and
 * the cursor are the database's; this function does not read them.
 */
export function applyExploreRules(
  candidates: readonly ExploreCandidate[],
  request: ExploreRequest,
  window: ExploreWindow,
  options: ExploreRuleOptions = {},
): ExploreResult {
  if (window.spans.length === 0) return { cards: [], leftOut: {} };
  const s = options.settings ?? EXPLORE_TIME_DEFAULTS;
  const screen = normalScreen(options.screen);
  const full = withExploreDefaults(request);
  const kinds = new Set<string>(full.kinds);
  const now = window.at.getTime();

  const spans: [number, number][] = [];
  for (const x of [...window.spans].sort((a, b) => a.start.getTime() - b.start.getTime())) {
    const lastSpan = spans[spans.length - 1];
    if (lastSpan && x.start.getTime() <= lastSpan[1]) lastSpan[1] = Math.max(lastSpan[1], x.end.getTime());
    else spans.push([x.start.getTime(), x.end.getTime()]);
  }
  const asked = askedParts(request);
  const fit: Fit = {
    now: window.name === "now",
    timeZone: window.timeZone,
    spans,
    asked,
    parts: new Set(window.dayParts.filter((p) => !asked || asked.has(p))),
    settings: s,
  };

  const counts = new Map<string, number>();
  const kept: ExploreCandidate[] = [];
  for (const c of joinCopies([...candidates].filter((x) => kinds.has(x.kind)).sort(byScore), now, s)) {
    const why = fitsWindow(c, fit) ? hardLimit(c, request) : "hours";
    if (why !== undefined) {
      // A fixed list of keys leaves: an unknown limit key (a member's name, say) is `other`.
      const key = LEFT_OUT_KEYS.has(why) ? why : "other";
      counts.set(key, (counts.get(key) ?? 0) + 1);
      continue;
    }
    kept.push(c);
  }

  const groups = window.name === "tonight"
    ? EXPLORE_KINDS_TONIGHT.map((k) => kept.filter((c) => c.kind === k))
    : [kept];
  const ordered: ExploreCandidate[] = [];
  const state: MixState = { category: undefined, run: 0 };
  for (const group of groups) mixInto(ordered, group, screen, state);

  const events = window.name === "tonight" ? (groups[0]?.length ?? 0) : 0;
  const cut = ordered.slice(0, Math.max(full.limit, events));
  const leftOut: Record<string, number> = {};
  for (const k of [...counts.keys()].sort()) {
    Object.defineProperty(leftOut, k, { value: counts.get(k), enumerable: true, writable: true, configurable: true });
  }
  return { cards: cut.map(toCard), leftOut };
}

/** Tonight: events first, then places, then things to do. */
const EXPLORE_KINDS_TONIGHT: readonly ExploreKind[] = ["event", "place", "activity"];

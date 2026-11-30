/**
 * Local time in a city's time zone, without a date library. Every rule here works on the person's
 * city time: quiet hours, "today" for the daily limit, Thursday at 4pm, the day before a Plan.
 */

export const DEFAULT_TZ = "Africa/Nairobi";
const MIN = 60_000;
const DAY_MIN = 24 * 60;

export interface LocalParts {
  /** YYYY-MM-DD in the zone. */
  date: string;
  hour: number;
  minute: number;
  /** 0 = Monday ... 6 = Sunday. */
  weekday: number;
  /** Minutes after local midnight. */
  minuteOfDay: number;
}

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function formatter(tz: string): Intl.DateTimeFormat {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      weekday: "short",
    });
    fmtCache.set(tz, f);
  }
  return f;
}

const WEEKDAYS: Record<string, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

export function localParts(at: Date, tz: string = DEFAULT_TZ): LocalParts {
  const parts: Record<string, string> = {};
  for (const p of formatter(tz).formatToParts(at)) parts[p.type] = p.value;
  const hour = Number(parts.hour) % 24;
  const minute = Number(parts.minute);
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    hour,
    minute,
    weekday: WEEKDAYS[parts.weekday!] ?? 0,
    minuteOfDay: hour * 60 + minute,
  };
}

/** Offset of the zone from UTC at an instant, in minutes (Nairobi: +180). */
function offsetMinutes(at: Date, tz: string): number {
  const p: Record<string, string> = {};
  for (const x of formatter(tz).formatToParts(at)) p[x.type] = x.value;
  const asUtc = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour) % 24, Number(p.minute), Number(p.second));
  return Math.round((asUtc - Math.floor(at.getTime() / 1000) * 1000) / MIN);
}

/** The instant of a local date and time ("2027-02-05", "18:00") in a zone. */
export function zoned(date: string, time: string, tz: string = DEFAULT_TZ): Date {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const [hh, mm] = time.split(":").map(Number) as [number, number];
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  let at = new Date(guess - offsetMinutes(new Date(guess), tz) * MIN);
  // A second pass settles instants next to a daylight-saving change.
  at = new Date(guess - offsetMinutes(at, tz) * MIN);
  return at;
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Local midnight that starts the day containing `at`. */
export function startOfLocalDay(at: Date, tz: string = DEFAULT_TZ): Date {
  return zoned(localParts(at, tz).date, "00:00", tz);
}

/** ISO week label in the zone, e.g. "2027-W05" (weeks start on Monday). */
export function isoWeek(at: Date, tz: string = DEFAULT_TZ): string {
  const { date } = localParts(at, tz);
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1, d));
  const day = (t.getUTCDay() + 6) % 7;
  t.setUTCDate(t.getUTCDate() - day + 3); // the Thursday of this week decides the year
  const firstThursday = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
  const week = 1 + Math.round(((t.getTime() - firstThursday.getTime()) / 86_400_000 - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7);
  return `${t.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

export function parseHhmm(s: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s);
  if (!m) throw new RangeError(`not a time: ${s}`);
  const v = Number(m[1]) * 60 + Number(m[2]);
  if (v < 0 || v >= DAY_MIN) throw new RangeError(`not a time: ${s}`);
  return v;
}

/** A quiet span in minutes after local midnight. `to` may be smaller than `from` (it wraps midnight). */
export interface QuietSpan {
  from: number;
  to: number;
}

/**
 * A Postgres int4range of minutes after midnight, as B08 stores notification_prefs.quiet_hours
 * ("[1380,1860)" means 23:00 to 07:00). Returns null for an empty or unbounded range.
 */
export function parseQuietRange(v: string | null | undefined): QuietSpan | null {
  if (!v) return null;
  const m = /^[[(](\d+),(\d+)[)\]]$/.exec(v.trim());
  if (!m) return null;
  const a = Number(m[1]);
  const b = Number(m[2]);
  if (!(b > a)) return null;
  if (b - a >= DAY_MIN) return { from: 0, to: DAY_MIN }; // all day
  // [600,1440) is 10:00 to midnight: `to` 0 with `from` 600 wraps to exactly that.
  return { from: a % DAY_MIN, to: b % DAY_MIN };
}

function inSpan(min: number, s: QuietSpan): boolean {
  if (s.from === s.to) return false;
  if (s.from === 0 && s.to === DAY_MIN) return true;
  return s.from < s.to ? min >= s.from && min < s.to : min >= s.from || min < s.to;
}

export function inQuiet(at: Date, tz: string, spans: QuietSpan[]): boolean {
  const { minuteOfDay } = localParts(at, tz);
  return spans.some((s) => inSpan(minuteOfDay, s));
}

/**
 * The first moment at or after `at` that is outside every quiet span. Returns null if the spans
 * cover the whole day (the person asked for no messages at all, which a type switch says better).
 */
export function quietEnd(at: Date, tz: string, spans: QuietSpan[]): Date | null {
  let t = at;
  for (let i = 0; i < 8; i++) {
    const p = localParts(t, tz);
    const hit = spans.find((s) => inSpan(p.minuteOfDay, s));
    if (!hit) return t;
    if (hit.from === 0 && hit.to === DAY_MIN) return null;
    const end = hit.to % DAY_MIN;
    // The end is later today, or tomorrow if the span wraps past midnight.
    const date = end > p.minuteOfDay ? p.date : addDays(p.date, 1);
    t = zoned(date, `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`, tz);
  }
  return null;
}

/** "8pm", "7:30pm", in the zone (brand rule: numbers as digits). */
export function clockLabel(at: Date, tz: string = DEFAULT_TZ): string {
  const { hour, minute } = localParts(at, tz);
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const suffix = hour < 12 ? "am" : "pm";
  return minute === 0 ? `${h12}${suffix}` : `${h12}:${String(minute).padStart(2, "0")}${suffix}`;
}

const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** "tonight", "tomorrow", "Saturday", or "Sat 13 Feb" further out, relative to `now`. */
export function dayLabel(at: Date, now: Date, tz: string = DEFAULT_TZ): string {
  const a = localParts(at, tz);
  const n = localParts(now, tz);
  if (a.date === n.date) return a.hour >= 17 ? "tonight" : "today";
  if (a.date === addDays(n.date, 1)) return "tomorrow";
  const diff = (Date.parse(a.date) - Date.parse(n.date)) / 86_400_000;
  if (diff > 0 && diff < 7) return DAY_NAMES[a.weekday]!;
  const [y, m, d] = a.date.split("-").map(Number) as [number, number, number];
  const month = new Date(Date.UTC(y, m - 1, d)).toLocaleString("en-GB", { month: "short", timeZone: "UTC" });
  return `${DAY_NAMES[a.weekday]!.slice(0, 3)} ${d} ${month}`;
}

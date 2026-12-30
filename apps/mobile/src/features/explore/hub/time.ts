/**
 * Times in the city's own clock. Nairobi is UTC+3 all year, so the offset is fixed; this keeps the
 * app independent of the phone's time zone and of Intl time-zone support on Android.
 */
const OFFSETS: Record<string, number> = { "Africa/Nairobi": 180 };
export const CITY_TZ = "Africa/Nairobi";

export interface CityParts {
  /** 0 = Monday … 6 = Sunday. */
  dow: number;
  hh: number;
  mm: number;
  /** yyyy-mm-dd in the city. */
  date: string;
  day: number;
  month: number;
  year: number;
}

export function offsetMinutes(tz: string = CITY_TZ): number {
  return OFFSETS[tz] ?? 180;
}

export function cityParts(at: Date, tz: string = CITY_TZ): CityParts {
  const local = new Date(at.getTime() + offsetMinutes(tz) * 60_000);
  const y = local.getUTCFullYear();
  const mo = local.getUTCMonth() + 1;
  const d = local.getUTCDate();
  return {
    dow: (local.getUTCDay() + 6) % 7,
    hh: local.getUTCHours(),
    mm: local.getUTCMinutes(),
    date: `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
    day: d,
    month: mo,
    year: y,
  };
}

/** The instant of a wall-clock time in the city ("2026-12-04", 17, 0). */
export function cityTime(date: string, hh: number, mm = 0, tz: string = CITY_TZ): Date {
  const [y, mo, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, mo - 1, d, hh, mm) - offsetMinutes(tz) * 60_000);
}

export function addDays(date: string, n: number): string {
  const [y, mo, d] = date.split("-").map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, mo - 1, d + n));
  return t.toISOString().slice(0, 10);
}

export const DAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const DAY_LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "8pm", "7:30pm", "12am". */
export function clock(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${mm ? `:${String(mm).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
}

/**
 * The engine's reason line writes a time of day as "18:30" ("starts 18:30", "open from 10:00"). The app writes "6:30pm",
 * so the line is put the app's way. Only those phrases are touched: other numbers are left alone.
 */
export function plainTimes(words: string): string {
  return words.replace(/\b(starts|open at|open from) ([01]\d|2[0-3]):([0-5]\d)\b/g, (_, lead: string, h: string, m: string) => `${lead} ${clock(Number(h) * 60 + Number(m))}`);
}

/** The night an instant belongs to: anything before 5am counts as the night before. */
export function nightOf(at: Date, tz: string = CITY_TZ): string {
  const p = cityParts(at, tz);
  return p.hh < 5 ? addDays(p.date, -1) : p.date;
}

/**
 * The one rule for day words, used by every page. A night runs until 5am: "Tonight" is the night in
 * progress and "Tomorrow" the one after it. Between midnight and 5am the date is written beside the
 * word ("Tomorrow, Thu 24 Dec"). `night` is yyyy-mm-dd; null when neither word fits.
 */
export function nightWord(night: string, now: Date, tz: string = CITY_TZ, tonight = "Tonight"): string | null {
  const current = nightOf(now, tz);
  const word = night === current ? tonight : night === addDays(current, 1) ? "Tomorrow" : null;
  if (!word || cityParts(now, tz).hh >= 5) return word;
  return `${word}, ${datedDay(night)}`;
}

/** "Sat 6 Dec" for a yyyy-mm-dd date. */
export function datedDay(date: string): string {
  const p = cityParts(cityTime(date, 12));
  return `${DAY_SHORT[p.dow]} ${shortDate(date)}`;
}

/** "Tonight · 8pm", "Tomorrow · 7:30pm", "Sat 6 Dec · 4pm", with an end time when given. */
export function whenText(startsAt: string, endsAt: string | null | undefined, now: Date, tz: string = CITY_TZ): string {
  const s = new Date(startsAt);
  const p = cityParts(s, tz);
  const start = clock(p.hh * 60 + p.mm);
  let end = "";
  if (endsAt) {
    const e = cityParts(new Date(endsAt), tz);
    const sameNight = nightOf(new Date(endsAt), tz) === nightOf(s, tz) || new Date(endsAt).getTime() - s.getTime() < 12 * 3600_000;
    // Non-breaking spaces keep "8pm – 11pm" on one line.
    if (sameNight) end = `\u00A0–\u00A0${clock(e.hh * 60 + e.mm)}`;
  }
  return `${dayWord(s, now, tz)} · ${start}${end}`;
}

/** "Tonight", "Today", "Tomorrow", "Sat 6 Dec". */
export function dayWord(at: Date, now: Date, tz: string = CITY_TZ): string {
  const night = nightOf(at, tz);
  const p = cityParts(at, tz);
  return nightWord(night, now, tz, p.hh >= 17 || p.hh < 5 ? "Tonight" : "Today") ?? datedDay(night);
}

/** "Checked 2h ago", "Checked yesterday", "Checked 12 days ago". */
export function agoText(iso: string, now: Date, verb = "Checked"): string {
  const ms = now.getTime() - new Date(iso).getTime();
  if (!Number.isFinite(ms)) return `${verb}: date unknown`;
  const min = Math.max(0, Math.round(ms / 60_000));
  if (min < 2) return `${verb} just now`;
  if (min < 60) return `${verb} ${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${verb} ${h}h ago`;
  const d = Math.round(h / 24);
  if (d === 1) return `${verb} yesterday`;
  if (d < 60) return `${verb} ${d} days ago`;
  const mo = Math.round(d / 30);
  return `${verb} ${mo} months ago`;
}

/** "9 Dec" for a yyyy-mm-dd date. */
export function shortDate(date: string): string {
  const [, mo, d] = date.split("-").map(Number) as [number, number, number];
  return `${d} ${MONTH_SHORT[mo - 1]}`;
}

/** "Tonight", "Tomorrow", "Fri 4 Dec". After midnight, tonight's plan is still tonight. */
export function planDay(date: string, now: Date = new Date()): string {
  return nightWord(date, now) ?? datedDay(date);
}

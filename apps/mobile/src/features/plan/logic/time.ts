/**
 * Plan times. A Plan's window is two ISO times with an offset; the app draws it as minutes after
 * midnight of the plan date in the city's time zone (past 1440 runs into the next day), which is
 * what the UI kit's TimeRangeSlider takes. Nairobi first; every helper takes the zone so other
 * cities work the same way.
 */
import { formatClock } from "@tonightly/ui-native";
import { nightOf, nightWord } from "../../explore/hub/time";

export const DEFAULT_TZ = "Africa/Nairobi";
/** Nairobi has no daylight saving; used only if the phone has no time-zone data. */
const FALLBACK_OFFSET_MIN = 180;

/** The zone's offset from UTC in minutes at a moment (Nairobi: +180). */
export function offsetMinutes(at: Date, tz: string = DEFAULT_TZ): number {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).formatToParts(at);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? NaN);
    const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"), get("second"));
    const off = Math.round((asUtc - Math.floor(at.getTime() / 1000) * 1000) / 60000);
    return Number.isFinite(off) ? off : FALLBACK_OFFSET_MIN;
  } catch {
    return FALLBACK_OFFSET_MIN;
  }
}

/** "YYYY-MM-DD" of a moment in the zone. */
export function dayOf(at: Date, tz: string = DEFAULT_TZ): string {
  const local = new Date(at.getTime() + offsetMinutes(at, tz) * 60000);
  return local.toISOString().slice(0, 10);
}

/** Adds days to "YYYY-MM-DD". */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function pad(n: number): string {
  return String(Math.abs(n)).padStart(2, "0");
}

/** The ISO time for minutes after midnight of `day` in the zone: "2026-12-05T19:30:00+03:00". */
export function isoAt(day: string, minutes: number, tz: string = DEFAULT_TZ): string {
  const extraDays = Math.floor(minutes / 1440);
  const m = minutes - extraDays * 1440;
  const d = addDays(day, extraDays);
  // The offset that applies at that wall time (guess with noon's, then correct once).
  const guess = new Date(`${d}T${pad(Math.floor(m / 60))}:${pad(m % 60)}:00Z`);
  const off = offsetMinutes(new Date(guess.getTime() - offsetMinutes(guess, tz) * 60000), tz);
  const sign = off >= 0 ? "+" : "-";
  return `${d}T${pad(Math.floor(m / 60))}:${pad(m % 60)}:00${sign}${pad(Math.floor(Math.abs(off) / 60))}:${pad(Math.abs(off) % 60)}`;
}

/** Minutes after midnight of `day` (in the zone) for an ISO time. */
export function minutesOf(iso: string, day: string, tz: string = DEFAULT_TZ): number {
  const at = new Date(iso);
  const midnight = new Date(`${day}T00:00:00Z`).getTime() - offsetMinutes(at, tz) * 60000;
  return Math.round((at.getTime() - midnight) / 60000);
}

export interface Window {
  start: string;
  end: string;
}

/** A window as slider minutes. */
export function windowMinutes(w: Window, day: string, tz: string = DEFAULT_TZ): [number, number] {
  return [minutesOf(w.start, day, tz), minutesOf(w.end, day, tz)];
}

/** "7:30 – 10pm" (the prototype drops ":00" and repeats am/pm only when it changes). */
export function windowText(w: Window, day: string, tz: string = DEFAULT_TZ): string {
  const [a, b] = windowMinutes(w, day, tz);
  return rangeText(a, b);
}

export function clockShort(minutes: number): string {
  return formatClock(minutes).replace(":00", "");
}

export function rangeText(a: number, b: number): string {
  const sa = clockShort(a);
  const sb = clockShort(b);
  const suffix = (s: string) => s.slice(-2);
  return suffix(sa) === suffix(sb) ? `${sa.slice(0, -2)} – ${sb}` : `${sa} – ${sb}`;
}

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const LONG_DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function weekday(day: string): number {
  return new Date(`${day}T12:00:00Z`).getUTCDay();
}

/** "Fri 5 Dec". */
export function dayText(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  return `${DAY_NAMES[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** "Friday" for the invite line. */
export function longDay(day: string): string {
  return LONG_DAY[weekday(day)]!;
}

/** "Tonight", "Tomorrow", then "Fri 5 Dec" (the rule is `nightWord`). */
export function relativeDay(day: string, now: Date): string {
  return nightWord(day, now) ?? dayText(day);
}

/** The When chips on New plan: tonight, tomorrow, then the next four days ("Fri 5"). */
export function dayChoices(now: Date): Array<{ day: string; label: string }> {
  const tonight = nightOf(now);
  return Array.from({ length: 6 }, (_, i) => {
    const day = addDays(tonight, i);
    const d = new Date(`${day}T12:00:00Z`);
    return { day, label: nightWord(day, now) ?? `${DAY_NAMES[d.getUTCDay()]} ${d.getUTCDate()}` };
  });
}

/** "6pm" or "Fri, 6pm" for a deadline, seen from `now`. */
export function deadlineText(iso: string, now: Date, tz: string = DEFAULT_TZ): string {
  const at = new Date(iso);
  const day = dayOf(at, tz);
  const m = minutesOf(iso, day, tz);
  const night = nightOf(at, tz);
  const tonight = nightOf(now, tz);
  if (night === tonight) return clockShort(m);
  if (night === addDays(tonight, 1)) return `${nightWord(night, now, tz)}, ${clockShort(m)}`;
  return `${DAY_NAMES[weekday(day)]}, ${clockShort(m)}`;
}

/** The same, to stand inside a sentence (F23): "at 6pm", "tomorrow at 12pm", "on Fri at 12pm". */
export function deadlineIn(iso: string, now: Date, tz: string = DEFAULT_TZ): string {
  const [first, clock] = deadlineText(iso, now, tz).split(", ");
  if (!clock) return `at ${first}`;
  return DAY_NAMES.includes(first!) ? `on ${first} at ${clock}` : `${first![0]!.toLowerCase()}${first!.slice(1)} at ${clock}`;
}

/** On the vote page: when it closes, or that its time is up. */
export function closesLine(iso: string): string {
  const now = new Date();
  return Date.parse(iso) > now.getTime() ? `Closes ${deadlineIn(iso, now)}` : "The time to vote is up";
}

/** After "until": "until 6pm", "until tomorrow at 12pm", "until Fri at 12pm". */
export const deadlineUntil = (iso: string, now: Date, tz: string = DEFAULT_TZ) => deadlineIn(iso, now, tz).replace(/^(at|on) /, "");

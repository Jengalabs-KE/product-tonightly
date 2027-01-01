/**
 * Dates, times and money for the guest pages, in the Plan's city time.
 * Launch city is Nairobi; when Plans carry a time zone, pass it in instead of the default.
 * Brand rules (brand/BRAND.md): "Fri 5 Dec", "7:30pm", "KSh 2,400", digits for numbers.
 */
import { normalisePhone } from "@tonightly/contracts";

export const DEFAULT_TIME_ZONE = "Africa/Nairobi";

function parts(iso: string | Date, timeZone: string) {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  const f = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  const out: Record<string, string> = {};
  for (const p of f.formatToParts(d)) out[p.type] = p.value;
  return {
    weekday: out.weekday ?? "",
    day: out.day ?? "",
    month: out.month ?? "",
    hour: out.hour ?? "",
    minute: out.minute ?? "00",
    dayPeriod: (out.dayPeriod ?? "").toLowerCase().replace(/\./g, "").replace(/\s/g, ""),
  };
}

/** "7:30pm", "10pm", "12am". */
export function formatTime(iso: string | Date, timeZone = DEFAULT_TIME_ZONE): string {
  const p = parts(iso, timeZone);
  const hour = p.hour === "0" ? "12" : p.hour;
  return `${hour}${p.minute === "00" ? "" : `:${p.minute}`}${p.dayPeriod}`;
}

/** "Fri 5 Dec". */
export function formatDay(iso: string | Date, timeZone = DEFAULT_TIME_ZONE): string {
  const p = parts(iso, timeZone);
  return `${p.weekday} ${p.day} ${p.month}`;
}

/** A plan date like "2026-12-05" (no time), read as that calendar day: "Fri 5 Dec". */
export function formatPlanDate(date: string): string {
  return formatDay(`${date}T12:00:00Z`, "UTC");
}

/**
 * "7:30 – 10pm", or "7:30pm – 1am" when the halves differ. Uses an en dash with spaces,
 * as in the prototype.
 */
export function formatRange(start: string, end: string, timeZone = DEFAULT_TIME_ZONE): string {
  const a = formatTime(start, timeZone);
  const b = formatTime(end, timeZone);
  const pa = a.slice(-2);
  const pb = b.slice(-2);
  return pa === pb ? `${a.slice(0, -2)} – ${b}` : `${a} – ${b}`;
}

/** "Fri 5 Dec · 7:30 – 10pm". Either part may be missing. */
export function formatWhen(
  planDate: string | null,
  window: { start: string; end: string } | null,
  timeZone = DEFAULT_TIME_ZONE,
): string {
  if (window && window.start === window.end) return `${formatDay(window.start, timeZone)} · ${formatTime(window.start, timeZone)}`;
  if (window) return `${formatDay(window.start, timeZone)} · ${formatRange(window.start, window.end, timeZone)}`;
  if (planDate) return formatPlanDate(planDate);
  return "Date to be agreed";
}

/** Minutes after local midnight of the day that `iso` falls on, in the city's time. */
export function minutesOfDay(iso: string, timeZone = DEFAULT_TIME_ZONE): number {
  const f = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hour12: false });
  const out: Record<string, string> = {};
  for (const p of f.formatToParts(new Date(iso))) out[p.type] = p.value;
  return (Number(out.hour) % 24) * 60 + Number(out.minute);
}

/** "KSh 2,400" from minor units (cents). Whole shillings only. */
export function formatMoney(minor: number | null | undefined, currency: string | null | undefined = "KES"): string | null {
  if (minor === null || minor === undefined) return null;
  const whole = Math.round(minor / 100);
  const symbol = !currency || currency === "KES" ? "KSh" : currency;
  return `${symbol} ${whole.toLocaleString("en-GB")}`;
}

/** "food" → "Food", "night_out" → "Night out". */
export function humanise(word: string): string {
  const s = word.replace(/_/g, " ").trim();
  return s ? s[0]!.toUpperCase() + s.slice(1) : s;
}

const OCCASION: Record<string, string> = {
  breakfast: "Breakfast",
  brunch: "Brunch",
  lunch: "Lunch",
  dinner: "Dinner",
  munchies: "Munchies",
  drinks: "Drinks",
  coffee: "Coffee",
  night_out: "Night out",
  event: "An event",
  party: "A party",
  date: "Date night",
  birthday: "A birthday",
  team_outing: "Team outing",
};

/** The Plan's title, or its occasion when it has none. */
export function planTitle(title: string | null, occasion: string): string {
  return title?.trim() || OCCASION[occasion] || humanise(occasion);
}

/** "1 person", "5 people". */
export function people(n: number): string {
  return n === 1 ? "1 person" : `${n} people`;
}

/** Shows only the last three digits of a phone number: "+254 7•• ••• 214". */
export function maskPhone(input: string): string {
  const digits = input.replace(/\D/g, "");
  if (digits.length < 4) return input;
  return `•••• ${digits.slice(-3)}`;
}

/** A number the one phone reader can read (07…, 01…, +254…, pasted forms, other countries). */
export function looksLikePhone(input: string): boolean {
  return normalisePhone(input) !== null;
}

/** What the web sends to the API: the plain E.164 number, or the trimmed text when it is not a number. */
export function phoneForApi(input: string): string {
  return normalisePhone(input) ?? input.trim();
}

/** Inside a sentence: "at 6pm" today, "tomorrow at 6pm", otherwise "Tue 1 Dec at 6pm". */
export function deadlineAt(iso: string, now: Date | number = Date.now(), timeZone = DEFAULT_TIME_ZONE): string {
  const at = `at ${formatTime(iso, timeZone)}`;
  const whole = formatDeadline(iso, now, timeZone);
  const day = whole.slice(0, whole.length - formatTime(iso, timeZone).length).trim();
  return day ? `${day} ${at}` : at;
}

/** "6pm" today, "tomorrow 6pm", otherwise "Tue 1 Dec 6pm", in the city's time. */
export function formatDeadline(iso: string, now: Date | number = Date.now(), timeZone = DEFAULT_TIME_ZONE): string {
  const day = (d: Date | number | string) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(d));
  const target = day(iso);
  if (target === day(now)) return formatTime(iso, timeZone);
  if (target === day(+new Date(now) + 86_400_000)) return `tomorrow ${formatTime(iso, timeZone)}`;
  return `${formatDay(iso, timeZone)} ${formatTime(iso, timeZone)}`;
}

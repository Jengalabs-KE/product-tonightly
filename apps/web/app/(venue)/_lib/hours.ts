/**
 * Opening hours. The API stores {"0": ["12:00-22:30"], ...} with 0 = Monday, in Nairobi time
 * (B09 assumption 7; the consumer page reads the same shape). A close time at or before the open
 * time runs past midnight ("18:00-02:00").
 */
import type { SpecialDay, WeekHours } from "./types";

export const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export const DAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const KEYS = ["0", "1", "2", "3", "4", "5", "6"] as const;

export type Range = { open: string; close: string };
/** One row per weekday in the editor. */
export type DayEdit = { day: number; closed: boolean; ranges: Range[] };

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
const RANGE = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/;
const pad = (n: number) => String(n).padStart(2, "0");

/** "9:5" → "09:05"; null when it is not a time. */
export function normTime(s: string): string | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const t = `${pad(Number(m[1]))}:${m[2]}`;
  return TIME.test(t) ? t : null;
}

export function toEdit(hours: WeekHours | null): DayEdit[] {
  return KEYS.map((k, day) => {
    const raw = hours?.[k] ?? [];
    const ranges: Range[] = [];
    for (const r of raw) {
      const m = RANGE.exec(r);
      if (m) ranges.push({ open: `${pad(Number(m[1]))}:${m[2]}`, close: `${pad(Number(m[3]))}:${m[4]}` });
    }
    return { day, closed: ranges.length === 0, ranges: ranges.length ? ranges : [{ open: "12:00", close: "22:00" }] };
  });
}

export type HoursProblem = { day: number; text: string };

/** Problems in the editor's hours, in plain words, per day. */
export function checkHours(edit: DayEdit[]): HoursProblem[] {
  const out: HoursProblem[] = [];
  for (const d of edit) {
    if (d.closed) continue;
    if (d.ranges.length > 3) out.push({ day: d.day, text: `${DAYS[d.day]}: at most 3 opening times a day.` });
    const mins: Array<[number, number]> = [];
    for (const r of d.ranges) {
      const a = normTime(r.open);
      const b = normTime(r.close);
      if (!a || !b) {
        out.push({ day: d.day, text: `${DAYS[d.day]}: use times like 12:00 and 22:30.` });
        continue;
      }
      if (a === b) {
        out.push({ day: d.day, text: `${DAYS[d.day]}: opening and closing times are the same.` });
        continue;
      }
      const s = toMin(a);
      let e = toMin(b);
      if (e <= s) e += 24 * 60; // past midnight
      mins.push([s, e]);
    }
    mins.sort((x, y) => x[0] - y[0]);
    for (let i = 1; i < mins.length; i++) {
      if (mins[i]![0] < mins[i - 1]![1]) {
        out.push({ day: d.day, text: `${DAYS[d.day]}: two opening times overlap.` });
        break;
      }
    }
  }
  return out;
}

export function fromEdit(edit: DayEdit[]): WeekHours {
  const out = {} as WeekHours;
  for (const d of edit) {
    out[KEYS[d.day]!] = d.closed ? [] : d.ranges.map((r) => `${normTime(r.open)}-${normTime(r.close)}`);
  }
  return out;
}

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** "12pm", "10:30pm", "midnight". */
export function clock(t: string): string {
  const m = toMin(t);
  if (m === 0) return "midnight";
  if (m === 12 * 60) return "noon";
  const h = Math.floor(m / 60);
  const mm = m % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${mm ? `:${pad(mm)}` : ""}${h < 12 ? "am" : "pm"}`;
}

/** One line per run of days with the same hours: "Mon – Thu: 12pm – 10:30pm". */
export function summarise(hours: WeekHours | null): string[] {
  if (!hours) return [];
  const per = KEYS.map((k) => (hours[k] ?? []).map((r) => {
    const m = RANGE.exec(r);
    return m ? `${clock(`${pad(Number(m[1]))}:${m[2]}`)} – ${clock(`${pad(Number(m[3]))}:${m[4]}`)}` : r;
  }).join(", ") || "Closed");
  const lines: string[] = [];
  let i = 0;
  while (i < 7) {
    let j = i;
    while (j + 1 < 7 && per[j + 1] === per[i]) j++;
    lines.push(`${j > i ? `${DAY_SHORT[i]} – ${DAY_SHORT[j]}` : DAY_SHORT[i]}: ${per[i]}`);
    i = j + 1;
  }
  return lines;
}

export const hasHours = (h: WeekHours | null) => !!h && KEYS.some((k) => (h[k]?.length ?? 0) > 0);

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const STRICT = /^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/;

/** Problems in the holiday and one-off days. `today` is YYYY-MM-DD in Nairobi. */
export function checkSpecialDays(days: SpecialDay[], today: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  if (days.length > 30) out.push("Add at most 30 special days. Remove ones that have passed.");
  for (const d of days) {
    if (!DATE.test(d.date) || Number.isNaN(Date.parse(`${d.date}T00:00:00Z`)) || new Date(`${d.date}T00:00:00Z`).toISOString().slice(0, 10) !== d.date) {
      out.push("Pick a date for each special day.");
      continue;
    }
    if (d.date < today) out.push(`${d.date} has passed. Remove it.`);
    if (seen.has(d.date)) out.push(`${d.date} is there twice.`);
    seen.add(d.date);
    if (d.ranges.length > 3) out.push(`${d.date}: at most 3 opening times.`);
    for (const r of d.ranges) if (!STRICT.test(r) || r.slice(0, 5) === r.slice(6)) out.push(`${d.date}: use times like 12:00 and 22:30.`);
    if ((d.note ?? "").length > 80) out.push(`${d.date}: keep the note under 80 characters.`);
  }
  return out;
}

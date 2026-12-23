/** Nairobi time (UTC+3 all year, no daylight saving) and the windows an Ask can mean. */
import { nightOf, nightWord } from "../../explore/hub/time";
import type { When } from "./parse";

export const EAT_MS = 3 * 3_600_000;
const DAY = 86_400_000;

/** Midnight in Nairobi, as a UTC timestamp, for the day that holds `t`. */
export function localMidnight(t: number): number {
  return Math.floor((t + EAT_MS) / DAY) * DAY - EAT_MS;
}

/** "2026-11-30" in Nairobi. Counters reset on this key. */
export function localDayKey(t: number): string {
  return new Date(t + EAT_MS).toISOString().slice(0, 10);
}

/** 0 = Monday ... 6 = Sunday, in Nairobi. */
export function localWeekday(t: number): number {
  return (new Date(t + EAT_MS).getUTCDay() + 6) % 7;
}

export interface Window {
  from: number;
  to: number;
  /** For place hours: the Nairobi weekday and the evening hours that matter. */
  days: number[];
}

/** What "tonight", "Friday" or "this weekend" covers. No `when`: the next 7 days. */
export function windowFor(when: When | undefined, now: number): Window {
  const mid = localMidnight(now);
  const wd = localWeekday(now);
  const at = (dayOffset: number, hour: number) => mid + dayOffset * DAY + hour * 3_600_000;
  const span = (fromDay: number, toDay: number, fromHour = 0): Window => ({
    from: Math.max(now, at(fromDay, fromHour)),
    to: at(toDay + 1, 4), // the night runs to 4am
    days: Array.from({ length: toDay - fromDay + 1 }, (_, i) => (wd + fromDay + i) % 7),
  });
  if (!when) return span(0, 6);
  switch (when.kind) {
    case "tonight": return span(0, 0, 17);
    case "today": return span(0, 0);
    case "tomorrow": return span(1, 1);
    case "weekend": {
      const toFri = (4 - wd + 7) % 7;
      return wd >= 4 ? span(0, 6 - wd) : span(toFri, toFri + 2);
    }
    case "week": return span(0, 6);
    case "month": return span(0, 29);
    case "day": {
      const d = (when.weekday - wd + 7) % 7;
      return span(d, d);
    }
  }
}

const WD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "8pm", "7:30pm". */
export function clock(t: number): string {
  const d = new Date(t + EAT_MS);
  const h = d.getUTCHours();
  const m = d.getUTCMinutes();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${m ? `:${String(m).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
}

/** "Tonight · 8pm", "Tomorrow · 7:30pm", "Sat 14 Feb · 9pm". */
export function whenLabel(iso: string, now: number): string {
  const t = Date.parse(iso);
  const hour = new Date(t + EAT_MS).getUTCHours();
  const night = nightOf(new Date(t));
  const noon = Date.parse(`${night}T12:00:00+03:00`);
  const d = new Date(noon + EAT_MS);
  const day = nightWord(night, new Date(now), undefined, hour >= 17 || hour < 5 ? "Tonight" : "Today") ?? `${WD[localWeekday(noon)]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}`;
  return `${day} · ${clock(t)}`;
}

/** "checked 2h ago" (the same words as B04's freshnessLabel). */
export function freshnessLabel(checkedAt: string, now: number): string {
  const mins = Math.max(0, Math.round((now - Date.parse(checkedAt)) / 60_000));
  if (mins < 2) return "checked just now";
  if (mins < 60) return `checked ${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 36) return `checked ${h}h ago`;
  return `checked ${Math.round(h / 24)} days ago`;
}

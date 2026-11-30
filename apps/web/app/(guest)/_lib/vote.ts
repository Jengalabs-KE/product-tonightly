import type { Vote } from "@tonightly/ui-web";
import { formatTime, minutesOfDay } from "./format";
import type { PitchTotals, VoteValue } from "./types";

/** The kit shows In, Maybe, Pass. A Love cast in the app shows here as In. */
export const shown = (v: VoteValue | undefined): Vote | null => (v === "love" ? "in" : v ?? null);

/** Founder decision #4 (30 Nov 2026): totals stay live, and the page says small plans are not anonymous. */
export const TOTALS_NOTE = "Everyone in the plan sees live vote totals. In a small plan, the totals can show how each person voted.";

export function totalsLine(t: PitchTotals | undefined): string | null {
  if (!t || t.total === 0) return null;
  const ins = t.in + t.love;
  return `${ins} in · ${t.maybe} maybe · ${t.pass} pass`;
}

/** Builds the slider scale: two hours either side of the proposed window, in 15-minute steps. */
export function sliderScale(win: { start: string; end: string }) {
  const start = Date.parse(win.start);
  const end = Date.parse(win.end);
  const dayStart = start - minutesOfDay(win.start) * 60_000;
  const toMin = (t: number) => Math.round((t - dayStart) / 60_000);
  const min = Math.max(0, toMin(start) - 120);
  const max = toMin(end) + 120;
  return {
    min,
    max,
    value: [toMin(start), toMin(end)] as [number, number],
    toIso: (m: number) => new Date(dayStart + m * 60_000).toISOString(),
    fromIso: (iso: string) => Math.min(max, Math.max(min, toMin(Date.parse(iso)))),
    label: (m: number) => formatTime(new Date(dayStart + m * 60_000)),
  };
}


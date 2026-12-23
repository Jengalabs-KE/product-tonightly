import { DEFAULT_CONFIG, type EngineConfig } from "./config.js";
import { inMemberIds } from "./plan.js";
import type { EpochMs, MemberId, Occasion, Plan, TimeRange } from "./types.js";
import { MINUTE_MS } from "./util.js";

/** A time band and who it works for. */
export interface TimeBand {
  range: TimeRange;
  /** In members this band works for. */
  available: MemberId[];
  /** In members it does not work for, or who have not answered yet. */
  missing: MemberId[];
}

/** The ranges a member can do, or undefined if they have not answered. */
export function memberRanges(plan: Plan, memberId: MemberId): TimeRange[] | undefined {
  const a = plan.answers[memberId];
  if (!a) return undefined;
  if (a.kind === "cant") return [];
  if (a.kind === "works") return [plan.suggestedWindow];
  return a.ranges;
}

export function intersect(a: TimeRange, b: TimeRange): TimeRange | undefined {
  const start = Math.max(a.start, b.start);
  const end = Math.min(a.end, b.end);
  return end > start ? { start, end } : undefined;
}

export function covers(outer: TimeRange, inner: TimeRange): boolean {
  return outer.start <= inner.start && outer.end >= inner.end;
}

/** Merge overlapping or touching ranges (for example opening hours split at midnight). */
export function mergeRanges(ranges: TimeRange[]): TimeRange[] {
  const sorted = ranges
    .filter((r) => Number.isFinite(r.start) && Number.isFinite(r.end) && r.end > r.start)
    .map((r) => ({ start: r.start, end: r.end }))
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const out: TimeRange[] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && r.start <= last.end) last.end = Math.max(last.end, r.end);
    else out.push(r);
  }
  return out;
}

/** True when the opening times cover the whole range, joining touching ranges. */
export function openFor(opening: TimeRange[], range: TimeRange): boolean {
  return mergeRanges(opening).some((o) => covers(o, range));
}

/**
 * How much of the range the place is closed for: all of it, a part, or none (null). The words for the
 * group are in `CLOSED_WORDS`.
 */
export function closedDuring(opening: TimeRange[], range: TimeRange): Closed | null {
  if (openFor(opening, range)) return null;
  return mergeRanges(opening).some((o) => intersect(o, range)) ? "part" : "all";
}

export type Closed = "all" | "part";
export const CLOSED_WORDS: Record<Closed, string> = { all: "closed at the plan's time", part: "closed for part of the time" };

function lengthMin(r: TimeRange): number {
  return (r.end - r.start) / MINUTE_MS;
}

/**
 * Time options for the group, best first: the band that works for the most
 * people, and who is missing for each one. Bands shorter than
 * `config.time.minBandMinutes` are dropped unless nothing longer exists.
 */
export function timeOptions(plan: Plan, config: EngineConfig = DEFAULT_CONFIG): TimeBand[] {
  const ins = inMemberIds(plan);
  const ranges = new Map<MemberId, TimeRange[]>();
  for (const id of ins) {
    const r = memberRanges(plan, id);
    if (r) ranges.set(id, r);
  }
  const points = new Set<number>();
  for (const rs of ranges.values()) {
    for (const r of rs) {
      points.add(r.start);
      points.add(r.end);
    }
  }
  const sorted = [...points].sort((a, b) => a - b);
  // Sweep the elementary intervals; merge neighbours with the same people.
  const bands: { range: TimeRange; available: MemberId[] }[] = [];
  for (let i = 0; i + 1 < sorted.length; i++) {
    const seg = { start: sorted[i]!, end: sorted[i + 1]! };
    const available = ins.filter((id) =>
      (ranges.get(id) ?? []).some((r) => r.start <= seg.start && r.end >= seg.end),
    );
    if (available.length === 0) continue;
    const prev = bands[bands.length - 1];
    if (
      prev &&
      prev.range.end === seg.start &&
      prev.available.length === available.length &&
      prev.available.every((id, k) => id === available[k])
    ) {
      prev.range = { start: prev.range.start, end: seg.end };
    } else {
      bands.push({ range: seg, available });
    }
  }
  const all: TimeBand[] = bands.map((b) => ({
    range: b.range,
    available: b.available,
    missing: ins.filter((id) => !b.available.includes(id)),
  }));
  const long = all.filter((b) => lengthMin(b.range) >= config.time.minBandMinutes);
  const pool = long.length > 0 ? long : all;
  return pool.sort(
    (a, b) =>
      b.available.length - a.available.length ||
      lengthMin(b.range) - lengthMin(a.range) ||
      a.range.start - b.range.start,
  );
}

/** The organiser confirms the agreed window with one tap. */
export function confirmWindow(plan: Plan, by: MemberId, range: TimeRange): Plan {
  if (by !== plan.organiserId) throw new Error("Only the organiser can confirm the time");
  if (!(range.end > range.start)) throw new Error("The window must end after it starts");
  return { ...plan, agreedWindow: { ...range } };
}

/**
 * If the organiser has not confirmed within 2 hours of the time question
 * (plan creation), take the window with the most "in" members.
 */
export function autoConfirmWindow(plan: Plan, now: EpochMs, config: EngineConfig = DEFAULT_CONFIG): Plan {
  if (plan.agreedWindow) return plan;
  if (now - plan.createdAt < config.time.autoConfirmAfterMs) return plan;
  const best = timeOptions(plan, config)[0];
  return { ...plan, agreedWindow: best ? { ...best.range } : { ...plan.suggestedWindow } };
}

/** The window everything else uses: agreed if set, else suggested. */
export function activeWindow(plan: Plan): TimeRange {
  return plan.agreedWindow ?? plan.suggestedWindow;
}

/**
 * Booking slots inside the agreed range: start times, every `slotStepMinutes`,
 * where the typical stay for the occasion still fits in the range and in the
 * place's opening times (if known).
 */
export function bookingSlots(
  range: TimeRange,
  occasion: Occasion,
  opening?: TimeRange[],
  config: EngineConfig = DEFAULT_CONFIG,
): EpochMs[] {
  const stay = (config.stayMinutes[occasion] ?? config.stayMinutes.default) * MINUTE_MS;
  const step = config.time.slotStepMinutes * MINUTE_MS;
  const slots: EpochMs[] = [];
  const open = opening ? mergeRanges(opening) : undefined;
  for (let t = range.start; t + stay <= range.end; t += step) {
    const visit = { start: t, end: t + stay };
    if (open && !open.some((o) => covers(o, visit))) continue;
    slots.push(t);
  }
  // A window shorter than the stay still gets one slot at its start, if the place is open then.
  if (slots.length === 0 && range.end > range.start) {
    const openAtStart = !open || open.some((o) => o.start <= range.start && o.end > range.start);
    if (openAtStart) slots.push(range.start);
  }
  return slots;
}

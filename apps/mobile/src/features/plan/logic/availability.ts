/** Time answers drawn as the crew histogram, and the best band so far (docs/product/04 step 3). */
import { minutesOf, type Window } from "./time";
import type { AvailabilityList } from "./types";

/** Share of answering members free in each 30-minute slot of [min, max). */
export function histogram(list: AvailabilityList | null, proposed: Window | null, day: string, min: number, max: number, slot = 30): number[] {
  const slots = Math.max(1, Math.ceil((max - min) / slot));
  const counts = new Array<number>(slots).fill(0);
  const answers = (list?.answers ?? []).filter((a) => a.answer !== "cant");
  if (!answers.length) return counts;
  for (const a of answers) {
    const ranges = a.answer === "works" ? (proposed ? [proposed] : []) : a.ranges;
    for (let i = 0; i < slots; i++) {
      const s = min + i * slot;
      const free = ranges.some((r) => minutesOf(r.start, day) <= s && minutesOf(r.end, day) >= s + slot);
      if (free) counts[i]! += 1;
    }
  }
  const total = (list?.answers ?? []).length;
  return counts.map((n) => (total ? n / total : 0));
}

/**
 * The API's best band (it orders options best first). Its `missing` mixes people who said they can't
 * do it with people who have not answered, so the two are counted apart here (pwalk10 M9).
 */
export function bestOption(list: AvailabilityList | null): { range: Window; available: number; notFree: number; unanswered: number; most: boolean } | null {
  const o = list?.options[0];
  if (!o) return null;
  const answered = new Set(list!.answers.map((a) => a.userId));
  const notFree = o.missing.filter((id) => answered.has(id)).length;
  const available = o.available.length;
  return { range: o.range, available, notFree, unanswered: o.missing.length - notFree, most: available > o.missing.length };
}

// Is the night on, over, or the morning after? One answer for the plan page, its tag and steps, the night page,
// the list of plans and the guest's page. A night is on until 6am, whatever its planned end: people are still out
// and on their way home. The server calls a plan "happened" from the first "We're here", so that word alone never
// means that the night is over.
import { CITY_TZ } from "./format";
import { cityDate, wallToIso } from "./time";

/** How long the night lasts when nothing says otherwise. */
export const DEFAULT_LENGTH_MIN = 180;
/** From this long before the start the night page offers "We're here" and says when to leave. */
export const SOON_MS = 2 * 3600_000;

type Range = { start: string; end: string } | null | undefined;
export interface NightOf {
  status: string;
  /** "2026-12-05", in the city. */
  planDate?: string | null;
  agreedWindow?: Range;
  proposedWindow?: Range;
  /** The winning event's own start, when an event won. */
  startsAt?: string | null;
}

/**
 * - `before`: not yet its day. `day`: its day has come and it has not started.
 * - `on`: it has started, or somebody has said "We're here". `late`: its planned end has passed.
 * - `over`: from 6am the next morning on.
 */
export type NightStage = "before" | "day" | "on" | "late" | "over";

const DECIDED = ["locked", "booking", "booked", "happened"];

/** When it starts and ends. `endKnown` is false when the end is only a guess: then never say it. */
export function nightTimes(p: Pick<NightOf, "agreedWindow" | "proposedWindow" | "startsAt">): { startMs: number; endMs: number; endKnown: boolean } | null {
  const w = p.agreedWindow ?? p.proposedWindow;
  const event = Date.parse(p.startsAt ?? "");
  const startMs = Number.isFinite(event) ? event : Date.parse(w?.start ?? "");
  if (!Number.isFinite(startMs)) return null;
  const end = Date.parse(w?.end ?? "");
  const endKnown = end > startMs;
  return { startMs, endMs: endKnown ? end : startMs + DEFAULT_LENGTH_MIN * 60_000, endKnown };
}

/** 6am after the night ends, and midnight after that (both in the city's time). */
export function morningAfter(endMs: number, tz = CITY_TZ): { morning: number; morningEnd: number } {
  const endDay = cityDate(new Date(endMs));
  // A night that ends before 6am has its morning after the same day; otherwise the next one.
  const day = endMs < Date.parse(wallToIso(endDay, 6 * 60, tz)) ? endDay : cityDate(new Date(endMs), 1);
  return { morning: Date.parse(wallToIso(day, 6 * 60, tz)), morningEnd: Date.parse(wallToIso(day, 24 * 60, tz)) };
}

/** Null while nothing is decided, or when the plan is off. With only a date, its day is known and its hours are not. */
export function nightStage(p: NightOf, now = Date.now()): NightStage | null {
  if (!DECIDED.includes(p.status)) return null;
  const there = p.status === "happened";
  const t = nightTimes(p);
  if (!t) {
    if (!p.planDate) return there ? "over" : "before";
    if (now >= Date.parse(wallToIso(p.planDate, 30 * 60))) return "over";
    if (now >= Date.parse(wallToIso(p.planDate, 24 * 60))) return "late";
    return there ? "on" : now >= Date.parse(wallToIso(p.planDate, 0)) ? "day" : "before";
  }
  if (now >= morningAfter(t.endMs).morning) return "over";
  if (now >= t.endMs) return "late";
  if (there || now >= t.startMs) return "on";
  const today = cityDate(new Date(now));
  return t.startMs - now <= SOON_MS || today === p.planDate || today === cityDate(new Date(t.startMs)) ? "day" : "before";
}

/** The night is on: from its start, or the first "We're here", until 6am. */
export const nightIsOn = (s: NightStage | null): boolean => s === "on" || s === "late";

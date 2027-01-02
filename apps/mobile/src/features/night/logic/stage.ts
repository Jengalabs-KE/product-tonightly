/**
 * Is the night on, over, or the morning after? One answer for the plan page, the result, the booking, the list of
 * plans, the night page and home safe. A night is on from its start until 6am the next morning; its planned end only
 * changes which button leads. A plan that ends in the day (from 6am, before 6pm: a lunch, or a night that ran until 7am)
 * is past in words from its planned end; every way home stays until 6am. The server calls a plan "happened" from the first "We're here", so that word alone never
 * means that the night is over. The website has the same rule; `__tests__/stage.test.ts` holds both to one table.
 */
import { addDays, dayOf, DEFAULT_TZ, isoAt, minutesOf } from "../../plan/logic/time";

/** How long the night lasts when nothing says otherwise (window end or booking + this). */
export const DEFAULT_LENGTH_MIN = 180;
/** From this long before the start the night page offers "We're here" and says when to leave. */
export const SOON_MS = 2 * 3600_000;
const MORNING = 6 * 60;
const EVENING = 18 * 60;

/**
 * - `before`: not yet its day. `day`: its day has come and it has not started.
 * - `on`: it has started, or somebody has said "We're here". `late`: its planned end has passed, in the evening or the night.
 * - `ended`: its planned end has passed, in the day. Words speak of the past; the ways home stay until 6am.
 * - `over`: from 6am the next morning on.
 */
export type NightStage = "before" | "day" | "on" | "late" | "ended" | "over";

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

const DECIDED = ["locked", "booking", "booked", "happened"];

/** 6am after the night ends, and midnight after that. A night that ends at 2am has its morning the same day. */
export function morningAfter(end: number, tz: string): { morning: number; morningEnd: number } {
  const endDay = dayOf(new Date(end), tz);
  const day = minutesOf(new Date(end).toISOString(), endDay, tz) < MORNING ? endDay : addDays(endDay, 1);
  return { morning: Date.parse(isoAt(day, MORNING, tz)), morningEnd: Date.parse(isoAt(addDays(day, 1), 0, tz)) };
}

/** From 6am on and before 6pm, by the clock in the city. */
export function endsInTheDay(end: number, tz: string = DEFAULT_TZ): boolean {
  const min = minutesOf(new Date(end).toISOString(), dayOf(new Date(end), tz), tz);
  return min >= MORNING && min < EVENING;
}

/** The rule on plain times. `times` is null when only the date is known: then its day is known and its hours are not. */
export function stageOf(n: { there: boolean; planDate: string | null; times: { start: number; end: number; /** False or left out: the end is only a guess, and never makes a plan past. */ endKnown?: boolean } | null; tz?: string }, now: number): NightStage {
  const tz = n.tz ?? DEFAULT_TZ;
  const { times: t, planDate: date } = n;
  if (!t) {
    if (!date) return n.there ? "over" : "before";
    const at = (min: number) => Date.parse(isoAt(date, min, tz));
    if (now >= at(1440 + MORNING)) return "over";
    if (now >= at(1440)) return "late";
    return n.there ? "on" : now >= at(0) ? "day" : "before";
  }
  if (now >= morningAfter(t.end, tz).morning) return "over";
  if (now >= t.end) return t.endKnown && endsInTheDay(t.end, tz) ? "ended" : "late";
  if (n.there || now >= t.start) return "on";
  const today = dayOf(new Date(now), tz);
  return t.start - now <= SOON_MS || today === date || today === dayOf(new Date(t.start), tz) ? "day" : "before";
}

/** The same for a plan as the server gives it. Null while nothing is decided, or when the plan is off. */
export function nightStage(p: NightOf, now = Date.now()): NightStage | null {
  if (!DECIDED.includes(p.status)) return null;
  const w = p.agreedWindow ?? p.proposedWindow;
  const event = Date.parse(p.startsAt ?? "");
  const start = Number.isFinite(event) ? event : Date.parse(w?.start ?? "");
  const end = Date.parse(w?.end ?? "");
  const times = Number.isFinite(start) ? { start, end: end > start ? end : start + DEFAULT_LENGTH_MIN * 60_000, endKnown: end > start } : null;
  return stageOf({ there: p.status === "happened", planDate: p.planDate ?? null, times }, now);
}

/** In words it is on: from its start, or the first "We're here", until 6am; a plan that ends in the day, until its planned end. */
export const nightIsOn = (s: NightStage | null): boolean => s === "on" || s === "late";
/** People may still be out or on their way home: the way into the night, and all that is there to get home, for every plan until 6am. */
export const stillOut = (s: NightStage | null): boolean => nightIsOn(s) || s === "ended";
/** In words it is past. */
export const isPast = (s: NightStage | null): boolean => s === "ended" || s === "over";

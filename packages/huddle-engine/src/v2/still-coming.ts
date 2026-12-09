/**
 * T35 (plan/17): Going, Maybe or Can't go, the "Still coming? Yes / No / Late" check, and the
 * organiser's "resize the booking?" offer after someone drops out. Pure rules; the API applies them.
 *
 * - Going, Maybe and Can't go are the person states `in`, `maybe` and `out`. Only `in` is going: a
 *   Maybe is never counted in the head count.
 * - The check is due 3 hours before the table time (K14's 3 hours), on a decided plan, booked or
 *   not. It is not asked when the plan was decided later than that, nor once the table time has
 *   passed. A moved time moves the check. A "yes" counts as K14's "Still on".
 * - "No" sets the person `out`; "yes" and "late" set them `in`; "late" is kept for the organiser.
 * - The resize offer: when the booked party size is larger than the people now going, the
 *   organiser and co-organiser see "resize the booking?" with both numbers. It is pushed only when
 *   the two differ by 2 or more (plan/12 1.7: a head-count change of 1 never pushes). It never
 *   changes the booking: that takes their tap, through the booking's own change path.
 */
import type { EpochMs } from "../types.js";
import { K, LIMITS } from "./ktable.js";

/** A person's answer: Going (`in`), Maybe (`maybe`), Can't go (`out`); `invited` before any. */
export type PersonState = "invited" | "in" | "maybe" | "out";
/** The answer to "Still coming?". */
export type StillComingAnswer = "yes" | "no" | "late";

/** Only Going counts as going. A Maybe, an invite and a Can't go do not. */
export function isGoing(state: PersonState): boolean {
  return state === "in";
}

/** Who the head count counts: approved people who are going. */
export function countGoing(people: readonly { state: PersonState; approved: boolean }[]): number {
  return people.filter((p) => p.approved && isGoing(p.state)).length;
}

/** The head count shown and booked for: a number set by hand wins; else the people going. */
export function headCountOf(setByHand: number | null, going: number): { total: number; setByHand: boolean } {
  return setByHand !== null ? { total: setByHand, setByHand: true } : { total: going, setByHand: false };
}

/** The state an answer to "Still coming?" sets. */
export function stateForAnswer(answer: StillComingAnswer): "in" | "out" {
  return answer === "no" ? "out" : "in";
}

/** Who is asked "Still coming?": approved people who are Going or Maybe. */
export function isAskedStillComing(p: { state: PersonState; approved: boolean }): boolean {
  return p.approved && (p.state === "in" || p.state === "maybe");
}

/** Plan statuses that are decided and still going (booked or not). */
export const STILL_COMING_STATUSES = ["locked", "booking", "booked"] as const;

/**
 * When the check is due: 3 hours before the table. Undefined when the plan is not decided and
 * live, when it was decided later than 3 hours before the table, or when the table time has passed.
 * `now` is when it is armed: a check armed after its own time (a moved table) is due at once.
 */
export function stillComingAt(input: {
  status: string;
  tableTime: EpochMs;
  decidedAt: EpochMs;
  now: EpochMs;
}): EpochMs | undefined {
  if (!(STILL_COMING_STATUSES as readonly string[]).includes(input.status)) return undefined;
  const at = input.tableTime - K.K14.beforeTableMs;
  if (input.decidedAt > at) return undefined;
  if (input.now >= input.tableTime) return undefined;
  return Math.max(at, input.now);
}

/** A person may answer (or change their answer) from the check until the plan has happened. */
export function canAnswerStillComing(status: string, asked: boolean): boolean {
  return asked && (STILL_COMING_STATUSES as readonly string[]).includes(status);
}

export type ResizeOffer =
  | { show: false }
  | { show: true; bookedFor: number; going: number; push: boolean };

/**
 * The people the booking now expects: counted from the booked size, not from the app's list (the
 * organiser may book for friends who are not in the app, or set the head count by hand).
 * `drops` are people who were Going when the booking's size was last set and are not Going now;
 * `joins` are people who are Going now and were not then (they fill a dropped place).
 * `expected = max(going, min(headCount ?? bookedFor, bookedFor, bookedFor - drops + joins))`.
 */
export function expectedGoing(input: {
  bookedFor: number;
  /** People marked Going in the app now (members and guests). */
  going: number;
  /** The head count set by hand, or null. Read only. */
  headCount?: number | null;
  /** People who were Going when the booking's size was last set and are not Going now. */
  drops: number;
  /** People who are Going now and were not when the booking's size was last set. */
  joins?: number;
}): number {
  const base = input.headCount ?? input.bookedFor;
  return Math.max(input.going, Math.min(base, input.bookedFor, input.bookedFor - input.drops + (input.joins ?? 0)));
}

/**
 * The organiser's "resize the booking?" offer. Shown to the organiser and co-organiser only, and
 * only when the booking is for more people than are expected now (`expectedGoing`: the booked
 * size less the drop-outs since it was set). Pushed only when the two numbers differ by 2 or
 * more; a difference of 1 stays in the app. The offer's `going` is the expected number.
 */
export function resizeOffer(input: {
  bookedFor: number | null;
  going: number;
  headCount?: number | null;
  drops: number;
  joins?: number;
  viewer: "organiser" | "co_organiser" | "other";
}): ResizeOffer {
  if (input.viewer === "other" || input.bookedFor === null) return { show: false };
  const expected = expectedGoing({
    bookedFor: input.bookedFor,
    going: input.going,
    headCount: input.headCount,
    drops: input.drops,
    joins: input.joins,
  });
  if (input.bookedFor <= expected) return { show: false };
  return {
    show: true,
    bookedFor: input.bookedFor,
    going: expected,
    push: input.bookedFor - expected >= LIMITS.headCountSendFrom,
  };
}

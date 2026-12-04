/**
 * Row 19 of plan/12 section 4, "Nothing passes the limits": when every place is ruled out, the
 * organiser is told which shared setting to loosen (docs/product/04: "budget and halal together
 * leave nothing open at 11pm"), never whose limit it was.
 *
 * Pure: it takes the kinds of limit that rule out each place and returns one line. Only the
 * settings the organiser can change are named: the budget, the time and the group size. Allergy,
 * diet, faith, age and "not tonight" are never questioned (plan/12 1.5), so they are not named; if
 * they are all that is left, the line only says to add places.
 */

// Row 20 of plan/12 section 4, "Too few people", lives here too: the same kind of pure line and rule
// for the organiser's prompt, kept apart from the database code so the scenario suite can run it.

/** The question the organiser gets when fewer than 2 people are in at K1. */
export const GO_ANYWAY_QUESTION = "Go anyway, move or cancel?";

/** Fewer than this many people in is "too few". */
export const TOO_FEW_BELOW = 2;

export type TooFewOutcome =
  /** Ask the organiser the question (a `plan_lock_prompt`). */
  | { action: "ask"; question: string }
  /** Do nothing: the plan stays open until the organiser taps go anyway, move or cancel (D3). */
  | { action: "wait" };

/**
 * What a timer does when fewer than 2 are in. K1 asks "Go anyway, move or cancel?". K2 never locks
 * (decision D3, answered 4 Dec: wait for the organiser), so the engine's `default_pick` lock is not
 * used. If the K1 question never went out (a late worker), the next look asks it once.
 * Undefined: not too few, or K1 has not come, so the usual rules apply.
 *
 * `headCount` is the engine's head count, so a number the organiser typed in counts (row 16).
 */
export function tooFewGate(a: {
  headCount: number;
  now: number;
  cutoff: number | undefined;
  trigger: "deadline" | "lock_confirm" | "organiser";
  /** The organiser was already asked the question on this plan. */
  asked: boolean;
}): TooFewOutcome | undefined {
  if (a.cutoff === undefined || a.now < a.cutoff || a.headCount >= TOO_FEW_BELOW) return undefined;
  if (a.trigger === "deadline" || !a.asked) return { action: "ask", question: GO_ANYWAY_QUESTION };
  return { action: "wait" };
}

/** The kinds of hard limit the scorer reports (the same list as the huddle engine's `ConstraintKind`). */
export type LimitKind = "hours" | "diet" | "allergy" | "not_tonight" | "budget" | "capacity" | "age";

/** The shared settings the organiser can loosen, and how the line names each one. */
export const SHARED_SETTING_WORDS: Partial<Record<LimitKind, string>> = {
  budget: "the shared budget",
  hours: "the time",
  capacity: "the group size",
};

/** At most this many settings are named, the ones that rule out the most places first. */
const NAMED_MAX = 2;

/**
 * `ruledOut` has one entry per place that breaks a limit: the kinds of limit that rule it out.
 * Call it only when every place on the list is ruled out.
 */
export function limitsLine(ruledOut: readonly (readonly LimitKind[])[]): string {
  const counts = new Map<LimitKind, number>();
  for (const kinds of ruledOut) for (const k of new Set(kinds)) counts.set(k, (counts.get(k) ?? 0) + 1);
  const named = [...counts.entries()]
    .filter(([k]) => SHARED_SETTING_WORDS[k] !== undefined)
    // Most places first; equal counts keep the order of SHARED_SETTING_WORDS so the line is stable.
    .sort((a, b) => b[1] - a[1] || Object.keys(SHARED_SETTING_WORDS).indexOf(a[0]) - Object.keys(SHARED_SETTING_WORDS).indexOf(b[0]))
    .slice(0, NAMED_MAX)
    .map(([k]) => SHARED_SETTING_WORDS[k]!);
  if (named.length === 0) return "Every place is ruled out by what the group needs. Add new places, or ask Tilly for more.";
  return `Every place is ruled out by ${named.join(" and ")}. Loosen ${named.join(" or ")}, or add new places.`;
}

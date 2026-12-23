// The one rule for a vote that closes near the plan's start (DECISIONS #58, plan/12 K2), used by the
// app and the web: the plan is decided straight away, and the organiser is not asked to confirm. The
// API decides by the engine's `lockAtFor`; an API test keeps `decidesAtClose` the same as it.

const MIN = 60_000;

/** Voting closes this close to the start, or closer: 15 minutes to confirm would leave the group under 5 minutes' notice. */
export const NEAR_START_MIN = 20;

/** For a plan not made yet: would it be decided as voting closes? */
export function decidesAtClose(closes: string | number, starts: string | number): boolean {
  return new Date(starts).getTime() - new Date(closes).getTime() < NEAR_START_MIN * MIN;
}

/** For a plan that exists, from the API's own times. False once voting has closed. */
export function skipsConfirm(loop: { cutoff: string | null; lockAt: string | null } | null | undefined, now: number = Date.now()): boolean {
  return !!loop?.cutoff && !!loop.lockAt && Date.parse(loop.lockAt) <= Date.parse(loop.cutoff) && Date.parse(loop.cutoff) > now;
}

/** Said to the organiser, the only one who would have been asked. */
export const DECIDES_AT_CLOSE_LINE =
  "The plan starts soon after voting closes, so it's decided straight away then. You won't be asked to confirm.";

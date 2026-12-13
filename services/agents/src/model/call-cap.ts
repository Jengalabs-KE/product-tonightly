/**
 * A daily limit on model calls for each person, for the callers the Ask cap does not cover.
 *
 * Asks already have their own cap (20 for members and Plan guests, 10 for visitors, finder/limits.ts)
 * and every Ask makes at most one parse and, on the live web, a few page reads (5 live Asks a day).
 * The other model callers had no per-person limit:
 *
 * - `review.draft`: a Take draft (the API route `takeDraft`)
 * - `plan.read_message`: a member's free-text message in a plan
 * - `booking.read_reply`: a venue's reply, counted against the organiser
 *
 * Over the cap the caller does not call the model and does not fail: it uses its own rules or no-model
 * path (the review keeps the person's words with the filler taken out, a plan message is noted, a
 * venue reply is "unclear" and goes to the person).
 *
 * In this process only. A database meter would need a new `usage_counters.meter` value (a migration),
 * which this part may not add. With more than one API instance the real cap is the number of
 * instances times these numbers; a restart starts the count again. The company breakers and the
 * monthly spend cap per person (paid.ts) stay the hard stop.
 */
import { NAIROBI, localDayKey, type CityTime, type Clock } from '../util/clock.js';

export type CappedTask = 'review.draft' | 'plan.read_message' | 'booking.read_reply';

/** Model calls a person can trigger in a Nairobi day, for each task. */
export const DEFAULT_CALL_CAPS: Record<CappedTask, number> = {
  'review.draft': 20,
  'plan.read_message': 30,
  'booking.read_reply': 30,
};

export class ModelCallCap {
  private readonly used = new Map<string, number>();
  private day = '';

  constructor(
    private readonly clock: Clock,
    private readonly caps: Record<CappedTask, number> = DEFAULT_CALL_CAPS,
    private readonly tz: CityTime = NAIROBI,
  ) {}

  /** Counts one call for this person today and says yes, or says no (counting nothing) when the cap is reached. */
  take(personId: string, task: CappedTask): boolean {
    const day = localDayKey(this.clock.now(), this.tz);
    if (day !== this.day) {
      this.used.clear();
      this.day = day;
    }
    const key = `${task}|${personId}`;
    const n = this.used.get(key) ?? 0;
    if (n >= this.caps[task]) return false;
    this.used.set(key, n + 1);
    return true;
  }

  /** Calls counted for this person today (for tests and reports). */
  count(personId: string, task: CappedTask): number {
    return localDayKey(this.clock.now(), this.tz) === this.day ? (this.used.get(`${task}|${personId}`) ?? 0) : 0;
  }
}

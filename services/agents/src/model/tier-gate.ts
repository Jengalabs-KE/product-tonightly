/**
 * Degrades gracefully on cost (plan/03 section 1): each user gets 30 large-model
 * (tier L) turns a day, then stays on tier S for the rest of the day.
 *
 * In memory. The API counts the same turns in `usage_counters` (meter `large_turns`).
 */
import type { Clock, CityTime } from '../util/clock.js';
import { NAIROBI, localDayKey } from '../util/clock.js';
import type { ModelTier } from './provider.js';

export class TierGate {
  private used = new Map<string, number>();
  constructor(
    private readonly clock: Clock,
    private readonly largePerDay = 30,
    private readonly tz: CityTime = NAIROBI,
  ) {}

  /** The tier to use for this user's call, counting it if it is large. */
  tierFor(userId: string, wanted: ModelTier): ModelTier {
    if (wanted !== 'large') return wanted;
    const key = `${localDayKey(this.clock.now(), this.tz)}|${userId}`;
    const n = this.used.get(key) ?? 0;
    if (n >= this.largePerDay) return 'small';
    this.used.set(key, n + 1);
    return 'large';
  }
}

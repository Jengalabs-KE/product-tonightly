/**
 * A small time-to-live cache. Doc 17 caching rules:
 * answers keyed on intent, area, date and the exact hard limits (events expire in hours, venue facts in days);
 * pages 6 to 24 hours; search 1 hour; "nothing found" a few hours.
 */
import type { Clock } from '../util/clock.js';
import { HOUR } from '../util/clock.js';

export const TTL = {
  classify: 24 * HOUR,
  answerEvents: 3 * HOUR,
  // Under a day, so a takedown (24 hours, hard rule 1) is never outlived by a cached answer.
  answerPlaces: 12 * HOUR,
  negative: 4 * HOUR,
  search: 1 * HOUR,
  page: 12 * HOUR,
};

export class TtlCache<V> {
  private store = new Map<string, { value: V; expires: number }>();
  hits = 0;
  misses = 0;
  constructor(private readonly clock: Clock) {}

  get(key: string): V | undefined {
    const e = this.store.get(key);
    if (!e || e.expires <= this.clock.now().getTime()) {
      if (e) this.store.delete(key);
      this.misses++;
      return undefined;
    }
    this.hits++;
    return e.value;
  }

  set(key: string, value: V, ttlMs: number): void {
    this.store.set(key, { value, expires: this.clock.now().getTime() + ttlMs });
  }

  get size(): number {
    return this.store.size;
  }
}

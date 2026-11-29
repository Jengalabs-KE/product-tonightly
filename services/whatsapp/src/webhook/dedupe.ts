import { DAY } from '../util/clock.js';

/**
 * Meta retries a webhook delivery until it gets a 200, and can deliver the same
 * message more than once. We remember message ids (and status id+status pairs)
 * for 7 days and handle each only once.
 */
export class IdempotencyStore {
  private readonly seen = new Map<string, number>();
  constructor(private readonly ttlMs = 7 * DAY) {}

  /** Returns true the first time a key is seen, false for repeats. */
  claim(key: string, now: Date): boolean {
    const t = now.getTime();
    const prev = this.seen.get(key);
    if (prev !== undefined && t - prev < this.ttlMs) return false;
    this.seen.set(key, t);
    return true;
  }

  /** Forget a key so a failed handling can be retried on Meta's next delivery. */
  release(key: string): void {
    this.seen.delete(key);
  }

  sweep(now: Date): number {
    const t = now.getTime();
    let removed = 0;
    for (const [k, at] of this.seen) {
      if (t - at >= this.ttlMs) {
        this.seen.delete(k);
        removed++;
      }
    }
    return removed;
  }

  get size(): number {
    return this.seen.size;
  }
}

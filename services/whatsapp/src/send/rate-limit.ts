import type { Clock } from '../util/clock.js';

/**
 * Two limits before every send:
 * - Our number's throughput (Cloud API default 80 messages a second): a token bucket.
 * - A gap between messages to the same person, so we stay well under Meta's per-pair limit
 *   (error 131056) and never flood one chat.
 */
export class SendRateLimiter {
  private tokens: number;
  private lastRefill: number;
  private readonly lastTo = new Map<string, number>();

  constructor(
    private readonly clock: Clock,
    private readonly perSecond: number,
    private readonly perRecipientGapMs: number,
  ) {
    this.tokens = perSecond;
    this.lastRefill = clock.now().getTime();
  }

  async acquire(recipientKey: string): Promise<number> {
    let waited = 0;
    for (;;) {
      const now = this.clock.now().getTime();
      this.refill(now);
      const last = this.lastTo.get(recipientKey);
      const gapWait = last === undefined ? 0 : Math.max(0, last + this.perRecipientGapMs - now);
      const tokenWait = this.tokens >= 1 ? 0 : Math.ceil(((1 - this.tokens) / this.perSecond) * 1000);
      const wait = Math.max(gapWait, tokenWait);
      if (wait === 0) {
        this.tokens -= 1;
        this.lastTo.set(recipientKey, now);
        return waited;
      }
      waited += wait;
      await this.clock.sleep(wait);
    }
  }

  private refill(now: number): void {
    const elapsed = now - this.lastRefill;
    if (elapsed <= 0) return;
    this.tokens = Math.min(this.perSecond, this.tokens + (elapsed / 1000) * this.perSecond);
    this.lastRefill = now;
  }
}

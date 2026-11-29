import type { PhoneHash } from '../privacy/hash.js';
import { DAY } from '../util/clock.js';

/**
 * The 24-hour customer service window: after a person writes to us, we may reply with
 * free-form messages for 24 hours. Outside it, only approved templates may be sent.
 */
export class ServiceWindows {
  private readonly lastInbound = new Map<PhoneHash, number>();
  constructor(private readonly lengthMs = DAY) {}

  opened(hash: PhoneHash, at: Date): void {
    const prev = this.lastInbound.get(hash) ?? 0;
    if (at.getTime() > prev) this.lastInbound.set(hash, at.getTime());
  }

  isOpen(hash: PhoneHash, now: Date): boolean {
    const t = this.lastInbound.get(hash);
    return t !== undefined && now.getTime() - t < this.lengthMs;
  }

  forget(hash: PhoneHash): void {
    this.lastInbound.delete(hash);
  }

  sweep(now: Date): void {
    for (const [h, t] of this.lastInbound) if (now.getTime() - t >= this.lengthMs) this.lastInbound.delete(h);
  }
}

import type { PhoneHash } from '../privacy/hash.js';
import { DAY } from '../util/clock.js';

/**
 * Our two WhatsApp numbers (plan 03, section 5): the people number (plans, votes, reminders,
 * posters) and the venue number (booking requests and replies only). With one number set up,
 * both lines are the same number.
 */
export type Line = 'people' | 'venue';

/**
 * The 24-hour customer service window: after a person writes to us, we may reply with
 * free-form messages for 24 hours. Outside it, only approved templates may be sent.
 */
export class ServiceWindows {
  /** Key: line|hash. A window is per business number, so each line has its own. */
  private readonly lastInbound = new Map<string, number>();
  /** With one number, both lines share one window. */
  constructor(private readonly lengthMs = DAY, private readonly twoNumbers = false) {}

  private key(hash: PhoneHash, line: Line): string {
    return `${this.twoNumbers ? line : 'people'}|${hash}`;
  }

  opened(hash: PhoneHash, at: Date, line: Line = 'people'): void {
    const k = this.key(hash, line);
    const prev = this.lastInbound.get(k) ?? 0;
    if (at.getTime() > prev) this.lastInbound.set(k, at.getTime());
  }

  isOpen(hash: PhoneHash, now: Date, line: Line = 'people'): boolean {
    const t = this.lastInbound.get(this.key(hash, line));
    return t !== undefined && now.getTime() - t < this.lengthMs;
  }

  forget(hash: PhoneHash): void {
    for (const k of [...this.lastInbound.keys()]) if (k.endsWith(`|${hash}`)) this.lastInbound.delete(k);
  }

  /** One line's window ends. With one number there is only the shared one, which stays. */
  close(hash: PhoneHash, line: Line): void {
    if (this.twoNumbers) this.lastInbound.delete(this.key(hash, line));
  }

  /** Last inbound time per line for one contact (for storage). */
  entriesFor(hash: PhoneHash): Partial<Record<Line, string>> {
    const out: Partial<Record<Line, string>> = {};
    for (const line of ['people', 'venue'] as const) {
      const t = this.lastInbound.get(`${line}|${hash}`);
      if (t !== undefined) out[line] = new Date(t).toISOString();
    }
    return out;
  }

  load(hash: PhoneHash, entries: Partial<Record<Line, string>>): void {
    for (const [line, at] of Object.entries(entries)) if (at) this.lastInbound.set(`${line}|${hash}`, new Date(at).getTime());
  }

  sweep(now: Date): void {
    for (const [h, t] of this.lastInbound) if (now.getTime() - t >= this.lengthMs) this.lastInbound.delete(h);
  }
}

import type { Snapshot } from '../store/snapshot.js';
import type { PhoneHash } from './hash.js';

/** Was the message sent at `a` sent in the same second as `b`, or later? */
export function sentNoEarlier(a: Date, b: Date): boolean {
  return Math.floor(a.getTime() / 1000) >= Math.floor(b.getTime() / 1000);
}

/**
 * Opted-out numbers, by hash. Kept even after the contact is deleted, so we never
 * message the person again by mistake (the hash alone cannot be used to message anyone).
 */
export class OptOutList {
  private readonly rows = new Map<PhoneHash, Date>();
  /** `sentAt`: when the person sent the STOP, not when we read it. The latest STOP counts. */
  add(hash: PhoneHash, sentAt: Date): void {
    const known = this.rows.get(hash);
    if (!known || known < sentAt) this.rows.set(hash, sentAt);
  }
  /**
   * A START sent at `sentAt`. It lifts the STOP only if it was sent in the same second or later:
   * messages can be delivered late and out of order, and the person's last word counts. WhatsApp
   * gives whole seconds, so within one second the order of arrival decides.
   * Returns false when a later STOP stands: the START is then to be ignored.
   */
  lift(hash: PhoneHash, sentAt: Date): boolean {
    const stop = this.rows.get(hash);
    if (stop && !sentNoEarlier(sentAt, stop)) return false;
    this.rows.delete(hash);
    return true;
  }
  has(hash: PhoneHash): boolean {
    return this.rows.has(hash);
  }
  since(hash: PhoneHash): Date | undefined {
    return this.rows.get(hash);
  }
  exportRows(s: Snapshot): void {
    for (const [h, at] of this.rows) s.optout.set(h, { since: at.toISOString() });
  }
  importRows(s: Snapshot): void {
    for (const [h, raw] of s.optout) this.rows.set(h as PhoneHash, new Date((raw as { since: string }).since));
  }
}

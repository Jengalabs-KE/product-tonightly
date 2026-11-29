import type { PhoneHash } from '../privacy/hash.js';
import { DAY } from '../util/clock.js';

export type DeliveryStatus = 'accepted' | 'sent' | 'delivered' | 'read' | 'failed' | 'deleted';

const RANK: Record<DeliveryStatus, number> = { accepted: 0, sent: 1, delivered: 2, read: 3, deleted: 4, failed: 5 };

export interface TrackedMessage {
  messageId: string;
  to: PhoneHash;
  purpose: string;
  template?: string;
  bookingId?: string;
  planId?: string;
  createdAt: Date;
  status: DeliveryStatus;
  history: Array<{ status: DeliveryStatus; at: Date }>;
  errorCodes: number[];
}

/**
 * Tracks every outbound message from "accepted" to "read" or "failed". Webhook statuses can
 * arrive late or out of order; a status never moves backwards (a late "sent" after "read" is
 * kept in history but does not change the current status). Rows are kept 30 days.
 */
export class StatusTracker {
  private readonly rows = new Map<string, TrackedMessage>();
  private readonly listeners: Array<(m: TrackedMessage, status: DeliveryStatus) => void> = [];

  track(row: Omit<TrackedMessage, 'status' | 'history' | 'errorCodes'>): void {
    this.rows.set(row.messageId, { ...row, status: 'accepted', history: [{ status: 'accepted', at: row.createdAt }], errorCodes: [] });
  }

  onChange(fn: (m: TrackedMessage, status: DeliveryStatus) => void): void {
    this.listeners.push(fn);
  }

  /** Returns false for a message we did not send (or no longer track). */
  update(messageId: string, status: DeliveryStatus, at: Date, errorCodes: number[] = []): boolean {
    const row = this.rows.get(messageId);
    if (!row) return false;
    if (row.history.some((h) => h.status === status)) return true; // repeat delivery
    row.history.push({ status, at });
    if (errorCodes.length) row.errorCodes.push(...errorCodes);
    if (row.status !== 'failed' && RANK[status] > RANK[row.status]) {
      row.status = status;
      for (const fn of this.listeners) fn(row, status);
    }
    return true;
  }

  get(messageId: string): TrackedMessage | undefined {
    return this.rows.get(messageId);
  }

  all(): TrackedMessage[] {
    return [...this.rows.values()];
  }

  sweep(now: Date, maxAgeMs = 30 * DAY): number {
    let removed = 0;
    for (const [id, r] of this.rows) {
      if (now.getTime() - r.createdAt.getTime() >= maxAgeMs) {
        this.rows.delete(id);
        removed++;
      }
    }
    return removed;
  }

  forgetRecipient(hash: PhoneHash): void {
    for (const [id, r] of this.rows) if (r.to === hash) this.rows.delete(id);
  }
}

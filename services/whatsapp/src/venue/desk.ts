import type { VenueReading } from './reader.js';

/**
 * The desk queue: replies a person must look at (plan 03, 8.5: "Unclear → human_review").
 * In memory, like the other stores; the host moves it to the database with the same shape.
 * Only the venue's words (phone numbers removed) and our reading of them are kept. No number.
 */
export interface DeskItem {
  id: string;
  bookingId: string;
  venueId: string;
  at: Date;
  /** Plain words for the person on the desk. */
  reason: string;
  /** `urgent`: a venue cancelled after saying yes, or asks for money. The rest can wait its turn. */
  priority: 'urgent' | 'normal';
  /** What we read, so the desk starts from it, not from nothing. */
  reading: Pick<VenueReading, 'source' | 'context' | 'answer' | 'confidence' | 'topic' | 'reason'> & { time?: string };
  quote: string;
  resolvedAt?: Date;
}

export class DeskQueue {
  private readonly rows: DeskItem[] = [];
  private seq = 0;

  push(item: Omit<DeskItem, 'id'>): DeskItem {
    const row: DeskItem = { ...item, id: `desk_${String(++this.seq).padStart(4, '0')}` };
    this.rows.push(row);
    return row;
  }

  open(): DeskItem[] {
    return this.rows.filter((r) => !r.resolvedAt);
  }

  forBooking(bookingId: string): DeskItem[] {
    return this.rows.filter((r) => r.bookingId === bookingId);
  }

  resolve(id: string, at: Date): boolean {
    const row = this.rows.find((r) => r.id === id);
    if (!row || row.resolvedAt) return false;
    row.resolvedAt = at;
    return true;
  }

  all(): DeskItem[] {
    return [...this.rows];
  }
}

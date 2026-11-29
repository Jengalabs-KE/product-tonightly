import type { PhoneHash } from '../privacy/hash.js';

/**
 * In-memory state. Each store is small and has a retention rule (src/privacy/retention.ts).
 * In production these move to the database; the shapes stay the same.
 */

/** Which WhatsApp people are in which plan, so plan updates reach them. No chat text is kept. */
export class PlanThreads {
  private readonly byPlan = new Map<string, Map<PhoneHash, Date>>();
  private readonly planEnds = new Map<string, Date>();
  private readonly lastPlan = new Map<PhoneHash, { planId: string; at: Date }>();
  private readonly out = new Map<string, Set<PhoneHash>>();

  add(planId: string, who: PhoneHash, at: Date, planEnd?: Date): void {
    if (!this.byPlan.has(planId)) this.byPlan.set(planId, new Map());
    this.byPlan.get(planId)!.set(who, at);
    if (planEnd) this.planEnds.set(planId, planEnd);
    this.touch(who, planId, at);
  }

  touch(who: PhoneHash, planId: string, at: Date): void {
    this.lastPlan.set(who, { planId, at });
  }

  markOut(planId: string, who: PhoneHash, isOut: boolean): void {
    if (!this.out.has(planId)) this.out.set(planId, new Set());
    if (isOut) this.out.get(planId)!.add(who);
    else this.out.get(planId)!.delete(who);
  }

  isOut(planId: string, who: PhoneHash): boolean {
    return this.out.get(planId)?.has(who) ?? false;
  }

  members(planId: string): PhoneHash[] {
    return [...(this.byPlan.get(planId)?.keys() ?? [])];
  }

  has(planId: string, who: PhoneHash): boolean {
    return this.byPlan.get(planId)?.has(who) ?? false;
  }

  /** The plan this person last acted on, for messages like "can't make it" with no plan named. */
  currentPlan(who: PhoneHash): string | undefined {
    return this.lastPlan.get(who)?.planId;
  }

  forget(who: PhoneHash): void {
    for (const m of this.byPlan.values()) m.delete(who);
    for (const o of this.out.values()) o.delete(who);
    this.lastPlan.delete(who);
  }

  /** Retention: drop threads for plans that ended before `before`. */
  sweep(before: Date): number {
    let removed = 0;
    for (const [planId, end] of this.planEnds) {
      if (end < before) {
        for (const who of this.byPlan.get(planId)?.keys() ?? []) {
          if (this.lastPlan.get(who)?.planId === planId) this.lastPlan.delete(who);
        }
        this.byPlan.delete(planId);
        this.planEnds.delete(planId);
        this.out.delete(planId);
        removed++;
      }
    }
    return removed;
  }
}

export type OptInMethod = 'venue_claim_flow' | 'phone_call' | 'email' | 'whatsapp_reply';

export interface VenueRecord {
  venueId: string;
  name: string;
  phoneHash: PhoneHash;
  optedIn: boolean;
  method: OptInMethod;
  recordedAt: Date;
  recordedBy: string;
  evidenceRef?: string;
  revokedAt?: Date;
}

/** Venues that have agreed to receive booking requests. Only these get API messages. */
export class VenueDirectory {
  private readonly byId = new Map<string, VenueRecord>();
  private readonly byHash = new Map<PhoneHash, string>();

  upsert(v: VenueRecord): void {
    this.byId.set(v.venueId, v);
    this.byHash.set(v.phoneHash, v.venueId);
  }
  get(venueId: string): VenueRecord | undefined {
    return this.byId.get(venueId);
  }
  byPhone(hash: PhoneHash): VenueRecord | undefined {
    const id = this.byHash.get(hash);
    return id ? this.byId.get(id) : undefined;
  }
  isOptedIn(venueId: string): boolean {
    const v = this.byId.get(venueId);
    return Boolean(v?.optedIn && !v.revokedAt);
  }
}

export type BookingState =
  /** Approved outside 09:00–21:00; goes to the venue at `sendAt`. The venue has heard nothing yet. */
  | 'queued'
  | 'sent'
  | 'followed_up'
  | 'awaiting_time'
  | 'awaiting_confirm'
  | 'counter_offered'
  | 'counter_accepted'
  | 'confirmed'
  | 'declined'
  | 'no_reply'
  | 'needs_human'
  | 'closed';

export const OPEN_BOOKING_STATES: BookingState[] = ['queued', 'sent', 'followed_up', 'awaiting_time', 'awaiting_confirm', 'counter_offered', 'counter_accepted'];

export interface BookingRequest {
  bookingId: string;
  planId: string;
  venueId: string;
  venueHash: PhoneHash;
  placeName: string;
  partySize: number;
  slot: Date;
  windowStart: Date;
  windowEnd: Date;
  guestFirstName: string;
  organiserRef: string;
  approvedAt: Date;
  state: BookingState;
  sentAt: Date;
  /** For a queued request: when it will be sent (09:00 local). */
  sendAt?: Date;
  lastActivityAt: Date;
  venueRepliedAt?: Date;
  followedUpAt?: Date;
  messagesToVenue: number;
  unclearCount: number;
  counter?: Date;
  code?: string;
  /** Our message ids for this booking, to match replies and failures. */
  messageIds: string[];
  /** For each of our messages with a Yes button: the booking time (ms) that message asked about. */
  asked: Record<string, number>;
  /** For each counter-offer message to the organiser: the time (ms) it offered. */
  offeredToOrganiser: Record<string, number>;
}

export class BookingStore {
  private readonly rows = new Map<string, BookingRequest>();
  put(b: BookingRequest): void {
    this.rows.set(b.bookingId, b);
  }
  get(id: string): BookingRequest | undefined {
    return this.rows.get(id);
  }
  open(): BookingRequest[] {
    return [...this.rows.values()].filter((b) => OPEN_BOOKING_STATES.includes(b.state));
  }
  /** The open booking a venue's free-text reply most likely answers: the one replied-to, else the latest. */
  openForVenue(venueHash: PhoneHash, replyTo?: string): BookingRequest | undefined {
    const open = this.open().filter((b) => b.venueHash === venueHash && b.state !== 'queued');
    if (replyTo) {
      const hit = open.find((b) => b.messageIds.includes(replyTo));
      if (hit) return hit;
    }
    return open.sort((a, b) => b.lastActivityAt.getTime() - a.lastActivityAt.getTime())[0];
  }
  byMessage(messageId: string): BookingRequest | undefined {
    return [...this.rows.values()].find((b) => b.messageIds.includes(messageId));
  }
  all(): BookingRequest[] {
    return [...this.rows.values()];
  }
  delete(id: string): void {
    this.rows.delete(id);
  }
}

export interface PendingPoster {
  who: PhoneHash;
  mediaId: string;
  mimeType: string;
  sha256?: string;
  caption?: string;
  forwarded: boolean;
  receivedAt: Date;
}

/** Posters waiting for the sender's yes to the poster notice. Kept 24 hours at most. */
export class PendingPosters {
  private readonly rows = new Map<PhoneHash, PendingPoster[]>();
  add(p: PendingPoster): void {
    const list = this.rows.get(p.who) ?? [];
    list.push(p);
    this.rows.set(p.who, list.slice(-5));
  }
  take(who: PhoneHash): PendingPoster[] {
    const list = this.rows.get(who) ?? [];
    this.rows.delete(who);
    return list;
  }
  has(who: PhoneHash): boolean {
    return (this.rows.get(who)?.length ?? 0) > 0;
  }
  sweep(before: Date): number {
    let removed = 0;
    for (const [who, list] of this.rows) {
      const keep = list.filter((p) => p.receivedAt >= before);
      removed += list.length - keep.length;
      if (keep.length) this.rows.set(who, keep);
      else this.rows.delete(who);
    }
    return removed;
  }
}

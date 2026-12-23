import type { PhoneHash } from '../privacy/hash.js';
import { compact, date, iso, type Snapshot } from './snapshot.js';

/**
 * In-memory state. Each store is small and has a retention rule (src/privacy/retention.ts).
 * In production these move to the database; the shapes stay the same.
 */

/** Which WhatsApp people are in which plan, so plan updates reach them. No chat text is kept. */
export class PlanThreads {
  private readonly byPlan = new Map<string, Map<PhoneHash, Date>>();
  private readonly planEnds = new Map<string, Date>();
  /** `ageAsked`: they tapped a button on "Are you 18 or older?" for this plan (which one is not kept here), so it is not asked again on it. */
  private readonly lastPlan = new Map<PhoneHash, { planId: string; at: Date; ageAsked?: true }>();
  private readonly out = new Map<string, Set<PhoneHash>>();

  add(planId: string, who: PhoneHash, at: Date, planEnd?: Date): void {
    if (!this.byPlan.has(planId)) this.byPlan.set(planId, new Map());
    this.byPlan.get(planId)!.set(who, at);
    if (planEnd) this.planEnds.set(planId, planEnd);
    this.touch(who, planId, at);
  }

  touch(who: PhoneHash, planId: string, at: Date): void {
    const ageAsked = this.ageAsked(planId, who);
    this.lastPlan.set(who, { planId, at, ...(ageAsked ? { ageAsked } : {}) });
  }

  markAgeAsked(planId: string, who: PhoneHash, at: Date): void {
    this.lastPlan.set(who, { planId, at, ageAsked: true });
  }

  ageAsked(planId: string, who: PhoneHash): boolean {
    const last = this.lastPlan.get(who);
    return last?.planId === planId && last.ageAsked === true;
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

  exportRows(s: Snapshot): void {
    for (const [planId, m] of this.byPlan) for (const [who, at] of m) s.thread.set(`${planId}|${who}`, { at: at.toISOString() });
    for (const [planId, set] of this.out) for (const who of set) s.threadOut.set(`${planId}|${who}`, {});
    for (const [planId, end] of this.planEnds) s.planEnd.set(planId, { end: end.toISOString() });
    for (const [who, v] of this.lastPlan) s.lastPlan.set(who, { planId: v.planId, at: v.at.toISOString(), ...(v.ageAsked ? { ageAsked: true } : {}) });
  }

  importRows(s: Snapshot): void {
    const split = (k: string) => {
      const i = k.lastIndexOf('|');
      return [k.slice(0, i), k.slice(i + 1) as PhoneHash] as const;
    };
    for (const [k, v] of s.thread) {
      const [planId, who] = split(k);
      if (!this.byPlan.has(planId)) this.byPlan.set(planId, new Map());
      this.byPlan.get(planId)!.set(who, new Date((v as { at: string }).at));
    }
    for (const k of s.threadOut.keys()) {
      const [planId, who] = split(k);
      if (!this.out.has(planId)) this.out.set(planId, new Set());
      this.out.get(planId)!.add(who);
    }
    for (const [planId, v] of s.planEnd) this.planEnds.set(planId, new Date((v as { end: string }).end));
    for (const [who, v] of s.lastPlan) {
      const r = v as { planId: string; at: string; ageAsked?: boolean };
      this.lastPlan.set(who as PhoneHash, { planId: r.planId, at: new Date(r.at), ...(r.ageAsked ? { ageAsked: true } : {}) });
    }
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
  /** Paused by ops (venue_messaging_optins.paused): no requests go out while set. */
  paused?: boolean;
  /** Why requests are off: the venue's own STOP (its START undoes it), or the venue page or a change of owner (only the page undoes it). */
  revokedBy?: 'stop' | 'page';
}

/** Venues that have agreed to receive booking requests. Only these get API messages. */
export class VenueDirectory {
  private readonly byId = new Map<string, VenueRecord>();
  private readonly byHash = new Map<PhoneHash, string>();

  upsert(v: VenueRecord): void {
    // A venue that changed its booking number: the old number no longer speaks for it.
    const old = this.byId.get(v.venueId);
    if (old && old.phoneHash !== v.phoneHash && this.byHash.get(old.phoneHash) === v.venueId) this.byHash.delete(old.phoneHash);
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
    return Boolean(v?.optedIn && !v.revokedAt && !v.paused);
  }

  all(): VenueRecord[] {
    return [...this.byId.values()];
  }

  exportRows(s: Snapshot): void {
    for (const v of this.byId.values()) {
      s.venue.set(
        v.venueId,
        compact({
          venueId: v.venueId,
          name: v.name,
          phoneHash: v.phoneHash,
          optedIn: v.optedIn,
          method: v.method,
          recordedAt: v.recordedAt.toISOString(),
          recordedBy: v.recordedBy,
          evidenceRef: v.evidenceRef,
          revokedAt: iso(v.revokedAt),
          paused: v.paused || undefined,
          revokedBy: v.revokedBy,
        }),
      );
    }
  }

  importRows(s: Snapshot): void {
    for (const raw of s.venue.values()) {
      const r = raw as Record<string, unknown>;
      const rec: VenueRecord = {
        venueId: String(r.venueId),
        name: String(r.name),
        phoneHash: r.phoneHash as PhoneHash,
        optedIn: Boolean(r.optedIn),
        method: r.method as OptInMethod,
        recordedAt: new Date(String(r.recordedAt)),
        recordedBy: String(r.recordedBy),
        ...(r.evidenceRef ? { evidenceRef: String(r.evidenceRef) } : {}),
        ...(r.revokedAt ? { revokedAt: new Date(String(r.revokedAt)) } : {}),
        ...(r.paused ? { paused: true } : {}),
        ...(r.revokedBy === 'stop' || r.revokedBy === 'page' ? { revokedBy: r.revokedBy } : {}),
      };
      this.upsert(rec);
    }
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

  exportRows(s: Snapshot): void {
    for (const b of this.rows.values()) {
      const row: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(b)) row[k] = v instanceof Date ? v.toISOString() : v;
      s.booking.set(b.bookingId, compact(row));
    }
  }

  importRows(s: Snapshot): void {
    for (const raw of s.booking.values()) {
      const r = { ...(raw as Record<string, unknown>) };
      for (const k of BOOKING_DATE_FIELDS) if (typeof r[k] === 'string') r[k] = new Date(r[k] as string);
      const b = r as unknown as BookingRequest;
      this.rows.set(b.bookingId, { ...b, messageIds: [...(b.messageIds ?? [])], asked: { ...(b.asked ?? {}) }, offeredToOrganiser: { ...(b.offeredToOrganiser ?? {}) } });
    }
  }
}

const BOOKING_DATE_FIELDS = ['slot', 'windowStart', 'windowEnd', 'approvedAt', 'sentAt', 'sendAt', 'lastActivityAt', 'venueRepliedAt', 'followedUpAt', 'counter'] as const;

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
  exportRows(s: Snapshot): void {
    for (const [who, list] of this.rows) {
      s.pendingPoster.set(
        who,
        list.map((p) => compact({ who: p.who, mediaId: p.mediaId, mimeType: p.mimeType, sha256: p.sha256, caption: p.caption, forwarded: p.forwarded, receivedAt: p.receivedAt.toISOString() })),
      );
    }
  }

  importRows(s: Snapshot): void {
    for (const [who, raw] of s.pendingPoster) {
      const list = (raw as Array<Record<string, unknown>>).map((p) => ({ ...(p as unknown as PendingPoster), receivedAt: date(p.receivedAt as string)! }));
      this.rows.set(who as PhoneHash, list);
    }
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

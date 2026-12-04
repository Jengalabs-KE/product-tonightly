/**
 * The checks of plan/03 section 8.1, run before anything is sent to a venue. Pure functions:
 * no I/O, no clock reads, no database. The caller passes everything in, including `now`.
 *
 * These checks mirror, and never replace, the database gate in
 * `apps/api/src/modules/approvals/gate.ts` (`useApproval`), which spends the approval in the same
 * transaction as the send record. A send must pass both: these rules decide what the agent may
 * try; the gate decides what the database lets through.
 *
 * Rules kept here:
 * - An approval exists for this exact action, booking, person and details; unexpired; unused (8.1 row 1).
 * - The venue has an opt-in row and is neither opted out nor paused (8.1 row 2, plan/03 section 5).
 * - At least 2 hours before the requested time (8.1 row 3).
 * - The venue is open now, or it is 09:00 to 21:00 local; otherwise queue for 09:00 if that still
 *   leaves 2 hours (8.1 row 4). In the pilot the desk hours of plan/12 K24 also apply (K6).
 * - Attempt 1, 2 or 3 for the Plan; attempt 4 goes to the human desk (8.1 row 5).
 * - No pause switch covers the agent, the venue or the city (8.1 row 6).
 * - A hold only: its confirm-by time (K7) falls inside the sending window (8.1 row 4, `checkHoldConfirmBy`).
 * - One active attempt per Plan, and one hold per Plan (plan/03 8 scope; GD-5; plan/12 2.3 and 2.6 rule 5).
 *   The single exception: a replacement request beside a table that is already confirmed (plan/12 2.5).
 */

/**
 * `hold_send`, `hold_confirm` and `hold_release` are the hold's approvals (plan/12 2.4): the hold message goes under
 * a single tap; the confirm and the release go later under standing approvals made by that same tap.
 */
export type ApprovalAction =
  | 'booking_send'
  | 'booking_change'
  | 'booking_cancel'
  | 'counter_accept'
  | 'payment_start'
  | 'venue_message'
  | 'hold_send'
  | 'hold_confirm'
  | 'hold_release';

export type DetailValue = string | number | boolean | null;
export type ApprovalDetails = Record<string, DetailValue>;

/** The fields of a `user_approvals` row that the rules need. */
export interface ApprovalRecord {
  id: string;
  userId: string;
  action: ApprovalAction;
  targetTable: 'bookings' | 'payment_intents' | 'plans';
  targetId: string;
  /** Exactly what the person saw on the sheet. */
  details: ApprovalDetails;
  expiresAt: string;
  usedAt: string | null;
}

/** What an approval must match for one action. */
export interface ApprovalExpectation {
  userId: string;
  action: ApprovalAction;
  targetTable: 'bookings' | 'payment_intents' | 'plans';
  targetId: string;
  details: ApprovalDetails;
}

export type ApprovalFailure = 'no_approval' | 'wrong_action' | 'wrong_target' | 'wrong_user' | 'expired' | 'used' | 'details_mismatch';

export type CheckResult<F extends string> = { ok: true } | { ok: false; reason: F };

/** Key-sorted JSON, so two detail sets compare the same way the database hash does (key for key). */
export function canonicalJson(details: ApprovalDetails): string {
  const keys = Object.keys(details).sort();
  return JSON.stringify(keys.map((k) => [k, details[k] ?? null]));
}

/** True when both detail sets have the same keys and the same values, with no extra or missing key. */
export function detailsMatch(a: ApprovalDetails, b: ApprovalDetails): boolean {
  return canonicalJson(a) === canonicalJson(b);
}

/**
 * Plan/03 8.1 row 1: an approval record exists, unexpired, with a matching hash.
 * An approval for different details (another time, size, venue or name) is refused.
 */
export function checkApproval(approval: ApprovalRecord | null | undefined, want: ApprovalExpectation, now: Date): CheckResult<ApprovalFailure> {
  if (!approval || !approval.id) return { ok: false, reason: 'no_approval' };
  if (approval.action !== want.action) return { ok: false, reason: 'wrong_action' };
  if (approval.targetTable !== want.targetTable || approval.targetId !== want.targetId) return { ok: false, reason: 'wrong_target' };
  if (approval.userId !== want.userId) return { ok: false, reason: 'wrong_user' };
  if (approval.usedAt) return { ok: false, reason: 'used' };
  if (new Date(approval.expiresAt).getTime() <= now.getTime()) return { ok: false, reason: 'expired' };
  if (!detailsMatch(approval.details, want.details)) return { ok: false, reason: 'details_mismatch' };
  return { ok: true };
}

// ---------- time ----------

export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;

/** Local wall-clock parts of an instant for a fixed UTC offset (Nairobi is +180 all year). */
export function localParts(at: Date, utcOffsetMinutes: number) {
  const s = new Date(at.getTime() + utcOffsetMinutes * MINUTE_MS);
  return { year: s.getUTCFullYear(), month: s.getUTCMonth(), day: s.getUTCDate(), weekday: s.getUTCDay(), hour: s.getUTCHours(), minute: s.getUTCMinutes() };
}

/** The instant of a local wall-clock time for a fixed UTC offset. */
export function fromLocal(utcOffsetMinutes: number, year: number, month: number, day: number, hour = 0, minute = 0): Date {
  return new Date(Date.UTC(year, month, day, hour, minute) - utcOffsetMinutes * MINUTE_MS);
}

/** Desk hours: plan/03 8.3 says 10:00 to 23:00; the pilot (plan/12 K24) narrows it to Thu to Sun, 10:00 to 21:00. */
export interface DeskHours {
  /** 0 = Sunday. */
  days: number[];
  fromHour: number;
  toHour: number;
}

export interface BookingRulesConfig {
  /** The sending window of 8.1 row 4: 09:00 to 21:00 local. */
  sendFromHour: number;
  sendToHour: number;
  deskHours: DeskHours;
<<<<<<< HEAD
  /** Pilot (plan/12 K6): the agent sends only inside desk hours too, and "open now" does not widen it. */
=======
  /** Pilot (plan/12 K6 and K24): the agent sends only inside desk hours too. */
>>>>>>> origin/main
  sendOnlyInDeskHours: boolean;
}

export const PLAN03_RULES: BookingRulesConfig = {
  sendFromHour: 9,
  sendToHour: 21,
  deskHours: { days: [0, 1, 2, 3, 4, 5, 6], fromHour: 10, toHour: 23 },
  sendOnlyInDeskHours: false,
};

/** Plan/12 K24 for the pilot: Thursday to Sunday, 10:00 to 21:00. */
export const PILOT_RULES: BookingRulesConfig = {
  sendFromHour: 9,
  sendToHour: 21,
  deskHours: { days: [4, 5, 6, 0], fromHour: 10, toHour: 21 },
  sendOnlyInDeskHours: true,
};

export function inDeskHours(now: Date, utcOffsetMinutes: number, desk: DeskHours): boolean {
  const p = localParts(now, utcOffsetMinutes);
  return desk.days.includes(p.weekday) && p.hour >= desk.fromHour && p.hour < desk.toHour;
}

/** 8.1 row 3: WhatsApp is offered only at least this long before the requested time. */
export const MIN_LEAD_MS = 2 * HOUR_MS;

export type TimingResult =
  | { ok: true; sendAt: 'now' }
  | { ok: true; sendAt: 'queued'; at: string }
  | { ok: false; reason: 'too_close' | 'closed_now' };

/**
<<<<<<< HEAD
 * 8.1 rows 3 and 4. Under 2 hours to go: no WhatsApp route (call yourself, walk in).
 * Venue closed and outside 09:00 to 21:00: queue for the next 09:00 if that still leaves 2 hours;
 * otherwise call yourself.
 */
export function checkTiming(now: Date, slot: Date, venueOpenNow: boolean, utcOffsetMinutes: number, cfg: BookingRulesConfig = PLAN03_RULES): TimingResult {
  const latest = slot.getTime() - MIN_LEAD_MS;
  if (now.getTime() > latest) return { ok: false, reason: 'too_close' };
  const p = localParts(now, utcOffsetMinutes);
  const inWindow = p.hour >= cfg.sendFromHour && p.hour < cfg.sendToHour;
  if (cfg.sendOnlyInDeskHours) {
    if (inWindow && inDeskHours(now, utcOffsetMinutes, cfg.deskHours)) return { ok: true, sendAt: 'now' };
  } else if (venueOpenNow || inWindow) {
    return { ok: true, sendAt: 'now' };
  }
=======
 * K6 (plan/12 section 1, plan/03 8.1 row 3): the agent may message a venue only between 09:00 and 21:00 local, not
 * inside 2 hours of the table time, and in the pilot only inside desk hours (K24). "Open now" does not widen it.
 * Used for the first request and for every later message the organiser taps (cancel, change, running late).
 */
export function inSendingWindow(now: Date, slot: Date, utcOffsetMinutes: number, cfg: BookingRulesConfig = PLAN03_RULES): boolean {
  if (now.getTime() > slot.getTime() - MIN_LEAD_MS) return false;
  const p = localParts(now, utcOffsetMinutes);
  if (p.hour < cfg.sendFromHour || p.hour >= cfg.sendToHour) return false;
  return !cfg.sendOnlyInDeskHours || inDeskHours(now, utcOffsetMinutes, cfg.deskHours);
}

/**
 * 8.1 row 3 (K6). Under 2 hours to go: no WhatsApp route (call yourself, walk in).
 * Outside 09:00 to 21:00 (pilot: outside desk hours too): queue for the next opening if that still leaves 2 hours;
 * otherwise call yourself.
 */
export function checkTiming(now: Date, slot: Date, utcOffsetMinutes: number, cfg: BookingRulesConfig = PLAN03_RULES): TimingResult {
  const latest = slot.getTime() - MIN_LEAD_MS;
  if (now.getTime() > latest) return { ok: false, reason: 'too_close' };
  if (inSendingWindow(now, slot, utcOffsetMinutes, cfg)) return { ok: true, sendAt: 'now' };
  const p = localParts(now, utcOffsetMinutes);
>>>>>>> origin/main
  // Next opening of the window: today if before it opens, else tomorrow. Pilot: the next desk day's opening.
  const openHour = cfg.sendOnlyInDeskHours ? Math.max(cfg.sendFromHour, cfg.deskHours.fromHour) : cfg.sendFromHour;
  let at: Date | null = null;
  for (let i = 0; i < 8 && !at; i++) {
    const cand = fromLocal(utcOffsetMinutes, p.year, p.month, p.day + i, openHour);
    const day = localParts(cand, utcOffsetMinutes).weekday;
    if (cand.getTime() > now.getTime() && (!cfg.sendOnlyInDeskHours || cfg.deskHours.days.includes(day))) at = cand;
  }
  if (!at) return { ok: false, reason: 'closed_now' };
  if (at.getTime() <= latest) return { ok: true, sendAt: 'queued', at: at.toISOString() };
  return { ok: false, reason: 'closed_now' };
}

// ---------- venue, pauses, attempts, one per plan ----------

export interface VenueOptIn {
  /** A row in `venue_messaging_optins` for this place (and, per GD-18, a number the desk confirmed by a call). */
  exists: boolean;
  optedOut: boolean;
  paused: boolean;
}

export interface Pauses {
  agent: boolean;
  venue: boolean;
  city: boolean;
}

/** Another booking attempt or hold of the same Plan. */
export interface PlanAttempt {
  bookingId: string;
  kind: 'request' | 'hold';
  /** A booking state, or `held` for a hold the venue said yes to (plan/12 2.3, owned by G8). */
  state: string;
}

export type VenueFailure = 'no_opt_in' | 'venue_opted_out' | 'venue_paused';
export type PauseFailure = 'agent_paused' | 'venue_paused_by_ops' | 'city_paused';
export type PlanFailure = 'attempt_limit' | 'another_attempt_active' | 'another_hold_active';
/** 8.1 row 4: a hold is offered only when its confirm-by time (K7) is inside the sending window (K6). */
export type HoldFailure = 'hold_not_offered';

/** 8.1 row 2. */
export function checkVenueOptIn(v: VenueOptIn): CheckResult<VenueFailure> {
  if (!v.exists) return { ok: false, reason: 'no_opt_in' };
  if (v.optedOut) return { ok: false, reason: 'venue_opted_out' };
  if (v.paused) return { ok: false, reason: 'venue_paused' };
  return { ok: true };
}

/** 8.1 row 6. */
export function checkPauses(p: Pauses): CheckResult<PauseFailure> {
  if (p.agent) return { ok: false, reason: 'agent_paused' };
  if (p.venue) return { ok: false, reason: 'venue_paused_by_ops' };
  if (p.city) return { ok: false, reason: 'city_paused' };
  return { ok: true };
}

export const MAX_ATTEMPTS_PER_PLAN = 3;

/** 8.1 row 5: attempt 1, 2 or 3. Attempt 4 goes to the human desk. */
export function checkAttempt(attempt: number): CheckResult<'attempt_limit'> {
  if (!Number.isInteger(attempt) || attempt < 1 || attempt > MAX_ATTEMPTS_PER_PLAN) return { ok: false, reason: 'attempt_limit' };
  return { ok: true };
}

/** Booking states in which nothing is in flight any more (plan/03 8.2 "Terminal"), plus send_failed. */
const DONE_STATES = new Set([
  'declined',
  'expired',
  'withdrawn',
  'cancelled_by_user',
  'cancelled_by_venue',
  'venue_opted_out',
  'completed',
  'no_show',
  'released',
  'send_failed',
]);

/**
 * One attempt is active per Plan at a time, and one hold per Plan (GD-5). A confirmed table may sit beside
 * one replacement request (the swap of plan/12 2.5); never two open requests, never two holds.
 * `send_failed` counts as finished (nothing is waiting at the venue). `no_reply` does not: the venue has the request
 * and may still answer, so it must be withdrawn (with its "no longer needed" note) before the next venue is asked.
 */
export function checkOnePerPlan(thisBookingId: string, thisKind: 'request' | 'hold', others: PlanAttempt[]): CheckResult<'another_attempt_active' | 'another_hold_active'> {
  for (const o of others) {
    if (o.bookingId === thisBookingId) continue;
    if (DONE_STATES.has(o.state)) continue;
    if (o.state === 'draft') continue; // never sent: nothing is at a venue
    if (o.kind === 'hold' || o.state === 'held') {
      if (thisKind === 'hold') return { ok: false, reason: 'another_hold_active' };
      // A request while a hold is live is a second venue at once: refused (the hold is released first).
      return { ok: false, reason: 'another_attempt_active' };
    }
    if (o.state === 'confirmed' && thisKind === 'request') continue; // the swap exception
    return { ok: false, reason: 'another_attempt_active' };
  }
  return { ok: true };
}

// ---------- all of 8.1 together ----------

export interface SendContext {
  venue: VenueOptIn & { openNow: boolean };
  pauses: Pauses;
  /** This booking's attempt number for its Plan (1-based). */
  attempt: number;
  /** The Plan's other bookings and holds. */
  others: PlanAttempt[];
}

export type Fallback = 'self_whatsapp' | 'call_self' | 'walk_in' | 'desk';

export type PreSendFailure = ApprovalFailure | VenueFailure | PauseFailure | PlanFailure | HoldFailure | 'too_close' | 'closed_now';

export type PreSendResult =
  | { ok: true; sendAt: 'now' }
  | { ok: true; sendAt: 'queued'; at: string }
  | { ok: false; reason: PreSendFailure; fallback: Fallback[] };

/** What the organiser is offered when a check fails (8.1, "If it fails" column). Approval failures offer nothing. */
export const FALLBACKS: Record<PreSendFailure, Fallback[]> = {
  no_approval: [],
  wrong_action: [],
  wrong_target: [],
  wrong_user: [],
  expired: [],
  used: [],
  details_mismatch: [],
  no_opt_in: ['self_whatsapp', 'call_self'],
  venue_opted_out: ['self_whatsapp', 'call_self'],
  venue_paused: ['self_whatsapp', 'call_self'],
  agent_paused: ['self_whatsapp', 'call_self'],
  venue_paused_by_ops: ['self_whatsapp', 'call_self'],
  city_paused: ['self_whatsapp', 'call_self'],
  attempt_limit: ['desk'],
  another_attempt_active: [],
  another_hold_active: [],
  hold_not_offered: ['self_whatsapp', 'call_self'],
  too_close: ['call_self', 'walk_in'],
  closed_now: ['call_self'],
};

function fail(reason: PreSendFailure): PreSendResult {
  return { ok: false, reason, fallback: FALLBACKS[reason] };
}

/**
 * Every 8.1 check for the first request, in order: approval first (no approval means nothing at all),
 * then attempts and one-per-plan, pauses, the venue's opt-in, and last the clock.
 */
export function checkBeforeSend(input: {
  approval: ApprovalRecord | null | undefined;
  want: ApprovalExpectation;
  bookingId: string;
  slot: Date;
  utcOffsetMinutes: number;
  ctx: SendContext;
  now: Date;
  cfg?: BookingRulesConfig;
  /** A hold (plan/12 2.3): `confirmBy` is K7. Left out, the attempt is a request. */
  hold?: { confirmBy: Date };
}): PreSendResult {
  const cfg = input.cfg ?? PLAN03_RULES;
  const a = checkApproval(input.approval, input.want, input.now);
  if (!a.ok) return fail(a.reason);
  const rest = checkContext(input.bookingId, input.ctx, input.hold ? 'hold' : 'request');
  if (!rest.ok) return rest;
<<<<<<< HEAD
  const t = checkTiming(input.now, input.slot, input.ctx.venue.openNow, input.utcOffsetMinutes, cfg);
=======
  const t = checkTiming(input.now, input.slot, input.utcOffsetMinutes, cfg);
>>>>>>> origin/main
  if (!t.ok) return fail(t.reason);
  if (input.hold) {
    const sendAt = t.sendAt === 'queued' ? new Date(t.at) : input.now;
    const h = checkHoldConfirmBy(input.hold.confirmBy, input.slot, sendAt, input.utcOffsetMinutes, cfg);
    if (!h.ok) return fail(h.reason);
  }
  return t;
}

/**
 * 8.1 row 4 (plan/12 K7 and 2.3 "Offered"): a hold is offered only when K7 falls inside K6. K7 must be after the
 * hold message goes out, inside 09:00 to 21:00 local (in the pilot also inside desk hours), and not inside 2 hours
 * of the table. The other half of the row (no other plan of the same crew holds a table that night) needs the
 * crew's plans: the caller checks it; `checkOnePerPlan` covers this Plan.
 */
export function checkHoldConfirmBy(confirmBy: Date, slot: Date, sendAt: Date, utcOffsetMinutes: number, cfg: BookingRulesConfig = PLAN03_RULES): CheckResult<HoldFailure> {
  const k7 = confirmBy.getTime();
  if (!Number.isFinite(k7)) return { ok: false, reason: 'hold_not_offered' };
  if (k7 <= sendAt.getTime()) return { ok: false, reason: 'hold_not_offered' };
  if (k7 > slot.getTime() - MIN_LEAD_MS) return { ok: false, reason: 'hold_not_offered' };
  const p = localParts(confirmBy, utcOffsetMinutes);
  // The same window test as `checkTiming`: from the opening hour, before the closing hour.
  if (p.hour < cfg.sendFromHour || p.hour >= cfg.sendToHour) return { ok: false, reason: 'hold_not_offered' };
  if (cfg.sendOnlyInDeskHours && !inDeskHours(confirmBy, utcOffsetMinutes, cfg.deskHours)) return { ok: false, reason: 'hold_not_offered' };
  return { ok: true };
}

/** The 8.1 checks that are not the approval and not the clock. Re-run before a queued send goes out. */
export function checkContext(bookingId: string, ctx: SendContext, kind: 'request' | 'hold' = 'request'): { ok: true } | { ok: false; reason: PreSendFailure; fallback: Fallback[] } {
  const at = checkAttempt(ctx.attempt);
  if (!at.ok) return { ok: false, reason: at.reason, fallback: FALLBACKS[at.reason] };
  const one = checkOnePerPlan(bookingId, kind, ctx.others);
  if (!one.ok) return { ok: false, reason: one.reason, fallback: FALLBACKS[one.reason] };
  const p = checkPauses(ctx.pauses);
  if (!p.ok) return { ok: false, reason: p.reason, fallback: FALLBACKS[p.reason] };
  const v = checkVenueOptIn(ctx.venue);
  if (!v.ok) return { ok: false, reason: v.reason, fallback: FALLBACKS[v.reason] };
  return { ok: true };
}

// ---------- the last check before each message leaves ----------

/** Plan/03 8.4: at most 6 outbound messages per booking. A seventh needs the human desk. */
export const MESSAGE_BUDGET = 6;

/**
 * The guard the sender runs before each `send` action the state machine produced (parts 2 and 3):
 * the action carries an approval, the venue has not said stop and is not paused, no pause switch is on,
 * and the message budget holds. Plan/03 G9: pauses are checked before every tool call.
 */
export function guardSend(
  action: { approvalId: string | null | undefined; sequence: number },
  ctx: { venue: VenueOptIn; pauses: Pauses },
): CheckResult<'no_approval' | 'over_budget' | VenueFailure | PauseFailure> {
  if (!action.approvalId) return { ok: false, reason: 'no_approval' };
  if (action.sequence > MESSAGE_BUDGET) return { ok: false, reason: 'over_budget' };
  const p = checkPauses(ctx.pauses);
  if (!p.ok) return p;
  const v = checkVenueOptIn(ctx.venue);
  if (!v.ok) return v;
  return { ok: true };
}

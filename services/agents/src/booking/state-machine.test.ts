import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { ApprovalRecord, SendContext } from './rules.js';
import { PILOT_RULES } from './rules.js';
import {
  AWAITING_VENUE,
  BOOKING_STATES,
  EVENT_TYPES,
  HARD_STOP_STATES,
  LIMITS,
  TERMINAL_STATES,
  TIMERS,
  TRACKER_TEXT,
<<<<<<< HEAD
=======
  trackerText,
>>>>>>> origin/main
  TRANSITIONS,
  VENUE_ANSWERS,
  WITHDRAWABLE,
  counterHoldMinutes,
  createBooking,
  holdApprovalDetails,
  isAllowed,
  next,
  requestApprovalDetails,
<<<<<<< HEAD
  trackerText,
=======
>>>>>>> origin/main
  type Action,
  type Booking,
  type BookingEvent,
  type BookingState,
  type EventType,
  type StepResult,
  type TimerKind,
  type VenueReply,
} from './state-machine.js';

// ---------- fixtures (all made up) ----------

const EAT = 180;
/** Local Nairobi time to an instant. */
const eat = (iso: string) => new Date(new Date(`${iso}:00+03:00`).getTime());
const ms = (m: number) => m * 60_000;

const SLOT = '2026-12-04T20:00'; // Friday 8:00pm
const NOON = eat('2026-12-04T12:00'); // Friday noon: off-peak, inside 09:00-21:00 and desk hours

/** K7 on the hold sheet: 3:20pm for the 8:00pm table (the worked example of plan/12 1.6). */
const K7 = eat('2026-12-04T15:20');
/** When set, `fresh()` makes a hold, so `bookingIn` builds every state for a hold attempt too. */
let holdMode = false;
function asHold<T>(make: () => T): T {
  holdMode = true;
  try {
    return make();
  } finally {
    holdMode = false;
  }
}

function fresh(slot = SLOT, id = 'bk-1'): Booking {
  return createBooking({
    ...(holdMode ? { hold: { confirmBy: K7.toISOString() } } : {}),
    id,
    planId: 'plan-1',
    organiserId: 'user-org',
    attempt: 1,
    utcOffsetMinutes: EAT,
    details: {
      placeId: 'place-fake-1',
      slot: eat(slot).toISOString(),
      windowFrom: eat(slot).toISOString(),
      windowTo: new Date(eat(slot).getTime() + ms(60)).toISOString(),
      partySize: 6,
      tableName: 'Amani',
      notes: null,
    },
  });
}

let approvalSeq = 0;
function approvalFor(b: Booking, over: Partial<ApprovalRecord> = {}, now = NOON): ApprovalRecord {
  approvalSeq += 1;
  return {
    id: `ap-${approvalSeq}`,
    userId: b.organiserId,
    action: 'booking_send',
    targetTable: 'bookings',
    targetId: b.id,
    details: requestApprovalDetails(b),
    expiresAt: new Date(now.getTime() + ms(30)).toISOString(),
    usedAt: null,
    ...over,
  };
}

function ctxOk(over: Partial<SendContext> = {}): SendContext {
  return {
    venue: { exists: true, optedOut: false, paused: false, openNow: false },
    pauses: { agent: false, venue: false, city: false },
    attempt: 1,
    others: [],
    ...over,
  };
}

function ok(r: StepResult): Booking {
  if (r.outcome === 'refused') throw new Error(`refused: ${r.reason}`);
  return r.booking;
}

function timerOf(b: Booking, kind: TimerKind) {
  const t = b.timers.find((x) => x.kind === kind);
  if (!t) throw new Error(`no live ${kind} timer in ${b.state}: ${b.timers.map((x) => x.kind).join(',')}`);
  return t;
}

/** Fire the live timer of a kind at its due time (time travel). */
function fire(b: Booking, kind: TimerKind, ctx?: SendContext): StepResult {
  const t = timerOf(b, kind);
  return next(b, { type: 'timer_fired', timerId: t.id, ...(ctx ? { ctx } : {}) }, new Date(t.dueAt));
}

let msgSeq = 0;
function reply(answer: VenueReply['answer'], extra: Partial<VenueReply> = {}): VenueReply {
  msgSeq += 1;
  return { type: 'venue_reply', messageId: `wamid.fake${msgSeq}`, answer, confidence: 0.97, ...extra };
}

const at = (b: Booking, minutesAfterSent: number) => new Date(new Date(b.firstSentAt ?? NOON).getTime() + ms(minutesAfterSent));

/** The three approvals one tap on the hold sheet makes (plan/12 2.4). */
function holdTaps(b: Booking, now = NOON) {
  const place = { placeId: b.details.placeId, slot: b.details.slot };
  return {
    approval: approvalFor(b, { action: 'hold_send', details: holdApprovalDetails(b) }, now),
    standing: {
      confirm: approvalFor(b, { action: 'hold_confirm', details: { ...place, partySize: b.details.partySize }, expiresAt: b.hold!.confirmBy }, now),
      release: approvalFor(b, { action: 'hold_release', details: place, expiresAt: b.details.slot }, now),
    },
  };
}
/** The standing confirm record of a hold, rebuilt from the ID the machine kept. */
function confirmRecord(b: Booking, over: Partial<ApprovalRecord> = {}): ApprovalRecord {
  return {
    id: b.hold!.confirmApprovalId!,
    userId: b.organiserId,
    action: 'hold_confirm',
    targetTable: 'bookings',
    targetId: b.id,
    details: { placeId: b.details.placeId, slot: b.details.slot, partySize: b.details.partySize },
    expiresAt: b.hold!.confirmBy,
    usedAt: null,
    ...over,
  };
}
const lockEvent = (b: Booking, over: Partial<Extract<BookingEvent, { type: 'hold_confirm' }>> = {}): BookingEvent => ({
  type: 'hold_confirm',
  approval: confirmRecord(b),
  slot: b.details.slot,
  partySize: b.details.partySize,
  peopleIn: 4,
  organiserActive: true,
  ...over,
});
/** A held table whose confirm went out at the lock (2:00pm), not yet delivered. */
function confirmSent(over: Partial<Extract<BookingEvent, { type: 'hold_confirm' }>> = {}): { b: Booking; key: string; t: Date } {
  const h = bookingIn('held');
  const t = eat('2026-12-04T14:00');
  const r = next(h, lockEvent(h, over), t);
  return { b: ok(r), key: sends(r)[0]!.key, t };
}
/** A table confirmed from a hold with no fresh tap. */
function autoConfirmed(): Booking {
  const { b, key, t } = confirmSent();
  return ok(next(b, { type: 'message_status', key, status: 'delivered' }, new Date(t.getTime() + ms(1))));
}

function approved(b = fresh(), now = NOON): Booking {
  if (b.intent === 'hold') return ok(next(b, { type: 'approve', ...holdTaps(b, now), ctx: ctxOk() }, now));
  return ok(next(b, { type: 'approve', approval: approvalFor(b, {}, now), ctx: ctxOk() }, now));
}
function sending(b = approved()): Booking {
  return ok(next(b, { type: 'send_started', key: b.requestKey! }, NOON));
}
function sent(b = sending(), now = NOON): Booking {
  return ok(next(b, { type: 'send_accepted', key: b.requestKey! }, now));
}

const OFFER = eat('2026-12-04T20:45').toISOString();

/** A booking in each state, reached only through `next` (no hand-made fields except where noted). */
function bookingIn(state: BookingState): Booking {
  switch (state) {
    case 'draft':
      return fresh();
    case 'handed_off':
      return ok(next(fresh(), { type: 'self_route_tapped', route: 'self_whatsapp', others: [] }, NOON));
    case 'held': {
      const b = asHold(() => sent());
      return ok(next(b, reply('YES'), at(b, 3)));
    }
    case 'released':
      return ok(fire(bookingIn('held'), 'hold_confirm_by'));
    case 'approved':
      return approved();
    case 'sending':
      return sending();
    case 'sent':
      return sent();
    case 'delivered': {
      const b = sent();
      return ok(next(b, { type: 'message_status', key: b.requestKey!, status: 'delivered' }, at(b, 1)));
    }
    case 'read': {
      const b = sent();
      return ok(next(b, { type: 'message_status', key: b.requestKey!, status: 'read' }, at(b, 2)));
    }
    case 'followed_up':
      return ok(fire(sent(), 'reply_window'));
    case 'waiting': {
      const b = sent();
      return ok(next(b, reply('NEEDS_INFO', { asks: ['name'] }), at(b, 3)));
    }
    case 'clarifying': {
      const b = sent();
      return ok(next(b, reply('YES', { confidence: 0.6 }), at(b, 3)));
    }
    case 'needs_info': {
      const b = sent();
      return ok(next(b, reply('NEEDS_INFO', { asks: ['other'] }), at(b, 3)));
    }
    case 'counter_offered': {
      const b = sent();
      return ok(next(b, reply('OTHER_TIME', { offer: { slot: OFFER } }), at(b, 3)));
    }
    case 'deposit_info': {
      const b = sent();
      return ok(next(b, reply('DEPOSIT', { deposit: { amountMinor: 200_000, currency: 'KES' } }), at(b, 3)));
    }
    case 'human_review': {
      const b = bookingIn('clarifying');
      return ok(next(b, reply('UNCLEAR', { confidence: 0.3 }), at(b, 5)));
    }
    case 'confirmed': {
      const b = sent();
      return ok(next(b, reply('YES'), at(b, 3)));
    }
    case 'declined': {
      const b = sent();
      return ok(next(b, reply('NO'), at(b, 3)));
    }
    case 'no_reply': {
      const b = sent();
      return ok(fire(b, 'final_window'));
    }
    case 'expired':
      return ok(fire(approved(), 'hard_stop'));
    case 'send_failed': {
      const b = sending();
      return ok(next(b, { type: 'send_failed_perm', key: b.requestKey!, reason: 'number not on WhatsApp' }, NOON));
    }
    case 'withdrawn':
      return ok(next(fresh(), { type: 'withdraw', reason: 'organiser' }, NOON));
    case 'cancelled_by_user': {
      const b = bookingIn('confirmed');
      const c = b.confirmed!;
      const ap = approvalFor(b, { action: 'booking_cancel', details: { placeId: b.details.placeId, slot: c.slot, partySize: c.partySize } }, at(b, 10));
      return ok(next(b, { type: 'cancel', approval: ap }, at(b, 10)));
    }
    case 'cancelled_by_venue':
      return ok(next(bookingIn('confirmed'), { type: 'venue_cancelled' }, at(sent(), 30)));
    case 'venue_opted_out': {
      const b = sent();
      return ok(next(b, reply('STOP', { confidence: 1 }), at(b, 3)));
    }
    case 'completed':
      return ok(fire(bookingIn('confirmed'), 'complete'));
    case 'no_show':
      return ok(next(bookingIn('confirmed'), { type: 'venue_reports_no_show' }, eat('2026-12-04T21:00')));
  }
}

/** A sample event of every type, for the illegal sweep. */
function sampleEvent(type: EventType, b: Booking): BookingEvent {
  const ap = approvalFor(b);
  switch (type) {
    case 'approve':
      return b.intent === 'hold' ? { type, ...holdTaps(b), ctx: ctxOk() } : { type, approval: ap, ctx: ctxOk() };
    case 'self_route_tapped':
      return { type, route: 'call_self', others: [] };
    case 'self_answer':
      return { type, answer: 'yes' };
    case 'hold_confirm':
      return { type, approval: ap, slot: b.details.slot, partySize: b.details.partySize, peopleIn: 4, organiserActive: true };
    case 'still_on_lapsed':
      return { type, peopleIn: 0 };
    case 'send_started':
    case 'send_accepted':
    case 'send_failed_temp':
      return { type, key: b.requestKey ?? 'k' };
    case 'send_failed_perm':
      return { type, key: b.requestKey ?? 'k', reason: 'blocked' };
    case 'message_status':
      return { type, key: b.requestKey ?? 'k', status: 'delivered' };
    case 'venue_reply':
      return reply('YES');
    case 'timer_fired':
      return { type, timerId: b.timers[0]?.id ?? 'none' };
    case 'accept_counter':
    case 'cancel':
      return { type, approval: ap };
    case 'organiser_answer':
      return { type, approval: ap, text: 'Yes, a birthday' };
    case 'change':
      return { type, approval: ap, partySize: 9 };
    case 'running_late':
      return { type, approval: ap, minutes: 30 };
    case 'party_size_changed':
      return { type, partySize: 7 };
    case 'withdraw':
      return { type, reason: 'organiser' };
    default:
      return { type } as BookingEvent;
  }
}

const sends = (r: StepResult) => r.actions.filter((a): a is Extract<Action, { type: 'send' }> => a.type === 'send');
const has = (r: StepResult, type: Action['type']) => r.actions.some((a) => a.type === type);

// ---------- the table against plan/03 8.2 and the database ----------

describe('the table covers plan/03 8.2', () => {
  it('has the 27 states of 8.2, the same as the bookings.state check in the database', () => {
    // G2 replaced the first check (B08, 24 states) with one that adds handed_off, held and released.
    const sql = readFileSync(fileURLToPath(new URL('../../../../supabase/migrations/20261204130100_g2_02_holds_approvals.sql', import.meta.url)), 'utf8');
    const m = sql.match(/add constraint bookings_state_check check \(state in \(([^)]*)\)\)/);
    expect(m).toBeTruthy();
    const dbStates = [...m![1]!.matchAll(/'([a-z_]+)'/g)].map((x) => x[1]).sort();
    expect([...BOOKING_STATES].sort()).toEqual(dbStates);
    expect(BOOKING_STATES).toHaveLength(27);
    expect(sql).toMatch(/intent\s+text not null default 'request' check \(intent in \('request', 'hold'\)\)/);
  });

  it('every state has tracker text and is reachable from draft through the table', () => {
    for (const s of BOOKING_STATES) expect(TRACKER_TEXT[s]).toBeTruthy();
    const seen = new Set<BookingState>(['draft']);
    let grew = true;
    while (grew) {
      grew = false;
      for (const t of TRANSITIONS) {
        if (t.to === 'same') continue;
        if (t.from.some((f) => seen.has(f)) && !seen.has(t.to)) {
          seen.add(t.to);
          grew = true;
        }
      }
    }
    expect([...seen].sort()).toEqual([...BOOKING_STATES].sort());
  });

  it('every non-terminal state has a way out, and terminal states move nowhere', () => {
    for (const s of BOOKING_STATES) {
      const out = TRANSITIONS.filter((t) => t.from.includes(s) && t.to !== 'same' && t.to !== s);
      if (TERMINAL_STATES.includes(s)) expect(out, s).toEqual([]);
      else expect(out.length, s).toBeGreaterThan(0);
    }
  });

  it('every row names its plan line and its condition; ids are unique', () => {
    const ids = TRANSITIONS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of TRANSITIONS) {
      expect(t.plan.length, t.id).toBeGreaterThan(3);
      expect(t.when.length, t.id).toBeGreaterThan(3);
    }
  });

  it('DESIGN.md quotes every row of the table and every state of 8.2, and the plan has all 27 states', () => {
    const design = readFileSync(fileURLToPath(new URL('./DESIGN.md', import.meta.url)), 'utf8');
    for (const t of TRANSITIONS) {
      const line = design.split('\n').find((l) => l.startsWith(`| ${t.id} |`));
      expect(line, t.id).toBeTruthy();
      expect(line).toContain(`\`${t.on}\``);
      expect(line).toContain(t.to === 'same' ? '(stays)' : `\`${t.to}\``);
      for (const f of t.from.length === BOOKING_STATES.length ? [] : t.from) expect(line).toContain(`\`${f}\``);
    }
    const plan = readFileSync(fileURLToPath(new URL('../../../../plan/03-ai-and-agents.md', import.meta.url)), 'utf8');
    const section = plan.slice(plan.indexOf('### 8.2 States'), plan.indexOf('### 8.3 Timers'));
    const planStates = [...section.matchAll(/`([a-z_]+)`/g)].map((m) => m[1]);
    expect(new Set(planStates)).toEqual(new Set(BOOKING_STATES));
    for (const st of BOOKING_STATES) expect(design, st).toMatch(new RegExp(`^\\| \`${st}\` \\|`, 'm'));
  });

  it('the bookingIn helper reaches each state through next() alone', () => {
    for (const s of BOOKING_STATES) expect(bookingIn(s).state).toBe(s);
  });
});

// ---------- one test per transition ----------

type Case = { booking: Booking; event: BookingEvent; now: Date };
/** For each table row: how to make the event happen from a given from-state. */
const CASES: Record<string, (from: BookingState) => Case> = {
  T01: () => {
    const b = fresh();
    return { booking: b, event: { type: 'approve', approval: approvalFor(b), ctx: ctxOk() }, now: NOON };
  },
  T02: () => {
    const b = approved();
    return { booking: b, event: { type: 'send_started', key: b.requestKey! }, now: NOON };
  },
  T03: () => {
    const now = eat('2026-12-03T22:00');
    const b = approved(fresh(), now);
    const t = timerOf(b, 'queued_send');
    return { booking: b, event: { type: 'timer_fired', timerId: t.id, ctx: ctxOk() }, now: new Date(t.dueAt) };
  },
  T04: () => {
    const now = eat('2026-12-03T22:00');
    const b = approved(fresh(), now);
    const t = timerOf(b, 'queued_send');
    return { booking: b, event: { type: 'timer_fired', timerId: t.id, ctx: ctxOk({ pauses: { agent: false, venue: false, city: true } }) }, now: new Date(t.dueAt) };
  },
  T05: () => {
    const b = sending();
    return { booking: b, event: { type: 'send_accepted', key: b.requestKey! }, now: NOON };
  },
  T06: () => {
    const b = sending();
    return { booking: b, event: { type: 'send_failed_temp', key: b.requestKey! }, now: NOON };
  },
  T07: () => {
    let b = sending();
    for (let i = 0; i < 3; i++) {
      b = ok(next(b, { type: 'send_failed_temp', key: b.requestKey! }, NOON));
      b = ok(fire(b, 'send_retry'));
    }
    return { booking: b, event: { type: 'send_failed_temp', key: b.requestKey! }, now: NOON };
  },
  T08: () => {
    const b = sending();
    return { booking: b, event: { type: 'send_failed_perm', key: b.requestKey!, reason: 'template paused' }, now: NOON };
  },
  T09: () => {
    const b = ok(next(sending(), { type: 'send_failed_temp', key: sending().requestKey! }, NOON));
    const t = timerOf(b, 'send_retry');
    return { booking: b, event: { type: 'timer_fired', timerId: t.id }, now: new Date(t.dueAt) };
  },
  T10: () => {
    const b = sent();
    return { booking: b, event: { type: 'message_status', key: b.requestKey!, status: 'delivered' }, now: at(b, 1) };
  },
  T11: (from) => {
    const b = bookingIn(from);
    return { booking: b, event: { type: 'message_status', key: b.requestKey!, status: 'read' }, now: at(b, 4) };
  },
  T12: (from) => {
    const b = from === 'followed_up' ? bookingIn('followed_up') : sent();
    return { booking: b, event: { type: 'message_status', key: b.requestKey!, status: 'failed' }, now: at(b, 31) };
  },
  T13: () => {
    const b0 = bookingIn('counter_offered');
    const ap = approvalFor(b0, { action: 'counter_accept', details: { placeId: b0.details.placeId, slot: OFFER, partySize: 6, tableName: 'Amani' } }, at(b0, 5));
    const b = ok(next(b0, { type: 'accept_counter', approval: ap }, at(b0, 5)));
    return { booking: b, event: { type: 'message_status', key: b.counter!.acceptKey!, status: 'delivered' }, now: at(b0, 6) };
  },
  T14: (from) => {
    const b = bookingIn(from);
    const t = timerOf(b, 'reply_window');
    return { booking: b, event: { type: 'timer_fired', timerId: t.id }, now: new Date(t.dueAt) };
  },
  T15: (from) => {
    let b: Booking;
    let kind: TimerKind = 'final_window';
    if (from === 'waiting') {
      b = ok(next(bookingIn('no_reply'), { type: 'keep_waiting' }, at(sent(), 45)));
      kind = 'keep_waiting';
    } else if (from === 'followed_up') b = bookingIn('followed_up');
    else b = bookingIn(from);
    const t = timerOf(b, kind);
    return { booking: b, event: { type: 'timer_fired', timerId: t.id }, now: new Date(t.dueAt) };
  },
  T16: () => {
    const b = sent();
    const t = timerOf(b, 'not_delivered');
    return { booking: b, event: { type: 'timer_fired', timerId: t.id }, now: new Date(t.dueAt) };
  },
  T17: (from) => {
    const b = bookingIn(from);
    const t = timerOf(b, 'hard_stop');
    return { booking: b, event: { type: 'timer_fired', timerId: t.id }, now: new Date(t.dueAt) };
  },
<<<<<<< HEAD
  T18: () => {
    const b = ok(next(bookingIn('deposit_info'), { type: 'deposit_paid' }, at(sent(), 10)));
    const t = timerOf(b, 'hard_stop');
    return { booking: b, event: { type: 'timer_fired', timerId: t.id }, now: new Date(t.dueAt) };
  },
=======
  T18: (from) => {
    // In deposit_info by the organiser's tap; elsewhere the deposit marked paid earlier is carried (a counter-offer, the desk).
    const b = from === 'deposit_info' ? ok(next(bookingIn('deposit_info'), { type: 'deposit_paid' }, at(sent(), 10))) : { ...bookingIn(from), deposit: { amountMinor: 200_000, currency: 'KES', paidByUser: true } };
    const t = timerOf(b, 'hard_stop');
    return { booking: b, event: { type: 'timer_fired', timerId: t.id }, now: new Date(t.dueAt) };
  },
  T82: () => {
    const b = { ...bookingIn('counter_offered'), deposit: { amountMinor: 200_000, currency: 'KES', paidByUser: true } };
    const t = timerOf(b, 'counter_expiry');
    return { booking: b, event: { type: 'timer_fired', timerId: t.id }, now: new Date(t.dueAt) };
  },
  T81: () => ({ booking: bookingIn('handed_off'), event: { type: 'plan_expired' }, now: at(sent(), 600) }),
>>>>>>> origin/main
  T19: () => {
    const b = bookingIn('counter_offered');
    const t = timerOf(b, 'counter_reminder');
    return { booking: b, event: { type: 'timer_fired', timerId: t.id }, now: new Date(t.dueAt) };
  },
  T20: () => {
    const b = bookingIn('counter_offered');
    const t = timerOf(b, 'counter_expiry');
    return { booking: b, event: { type: 'timer_fired', timerId: t.id }, now: new Date(t.dueAt) };
  },
  T21: () => {
    const b = bookingIn('clarifying');
    const t = timerOf(b, 'clarify');
    return { booking: b, event: { type: 'timer_fired', timerId: t.id }, now: new Date(t.dueAt) };
  },
  T22: () => {
    // Sent at 09:00, unsure reply at 09:02: the clarify window ends at 09:12, before the desk opens at 10:00.
    const nine = eat('2026-12-04T09:00');
    let b = approved(fresh(), nine);
    b = ok(next(b, { type: 'send_started', key: b.requestKey! }, nine));
    b = ok(next(b, { type: 'send_accepted', key: b.requestKey! }, nine));
    b = ok(next(b, reply('YES', { confidence: 0.5 }), new Date(nine.getTime() + ms(2))));
    const t = timerOf(b, 'clarify');
    return { booking: b, event: { type: 'timer_fired', timerId: t.id }, now: new Date(t.dueAt) };
  },
  T23: () => {
    const b = bookingIn('confirmed');
    const t = timerOf(b, 'complete');
    return { booking: b, event: { type: 'timer_fired', timerId: t.id }, now: new Date(t.dueAt) };
  },
  T24: (from) => ({ booking: bookingIn(from), event: reply('YES'), now: at(sent(), 20) }),
  T61: () => ({ booking: fresh(), event: { type: 'self_route_tapped', route: 'self_whatsapp', others: [] }, now: NOON }),
  T62: () => ({ booking: bookingIn('handed_off'), event: { type: 'self_answer', answer: 'yes' }, now: at(sent(), 20) }),
  T63: () => ({ booking: bookingIn('handed_off'), event: { type: 'self_answer', answer: 'no' }, now: at(sent(), 20) }),
  T64: () => ({ booking: bookingIn('handed_off'), event: { type: 'self_answer', answer: 'still_waiting' }, now: at(sent(), 20) }),
  T65: () => {
    const b = bookingIn('handed_off');
    const t = timerOf(b, 'self_check');
    return { booking: b, event: { type: 'timer_fired', timerId: t.id }, now: new Date(t.dueAt) };
  },
<<<<<<< HEAD
  T81: () => ({ booking: bookingIn('handed_off'), event: { type: 'plan_expired' }, now: eat('2026-12-06T20:00') }),
=======
>>>>>>> origin/main
  T66: (from) => ({ booking: asHold(() => bookingIn(from)), event: reply('YES'), now: at(sent(), 20) }),
  T67: () => ({ booking: asHold(() => bookingIn('human_review')), event: { type: 'desk_confirm' }, now: at(sent(), 20) }),
  T68: () => {
    const b = bookingIn('held');
    return { booking: b, event: lockEvent(b), now: eat('2026-12-04T14:00') };
  },
  T69: () => {
    const { b, key, t } = confirmSent();
    return { booking: b, event: { type: 'message_status', key, status: 'delivered' }, now: new Date(t.getTime() + ms(1)) };
  },
  T70: () => {
    const { b, t } = confirmSent();
    return { booking: b, event: reply('YES'), now: new Date(t.getTime() + ms(2)) };
  },
  T71: () => {
    const b = bookingIn('held');
    const t = timerOf(b, 'hold_confirm_by');
    return { booking: b, event: { type: 'timer_fired', timerId: t.id }, now: new Date(t.dueAt) };
  },
  T72: () => {
    const { b } = confirmSent();
    const t = timerOf(b, 'hold_confirm_by');
    return { booking: b, event: { type: 'timer_fired', timerId: t.id }, now: new Date(t.dueAt) };
  },
  T73: () => ({ booking: bookingIn('held'), event: { type: 'withdraw', reason: 'plan_moved_on' }, now: at(sent(), 20) }),
  T74: () => ({ booking: bookingIn('held'), event: { type: 'desk_confirm' }, now: at(sent(), 20) }),
  T75: () => {
    const h = bookingIn('held');
    const b = ok(next(h, reply('DEPOSIT', { deposit: { amountMinor: 200_000, currency: 'KES' } }), at(sent(), 10)));
    return { booking: b, event: { type: 'deposit_paid' }, now: at(sent(), 12) };
  },
  T76: () => ({ booking: bookingIn('held'), event: reply('NEEDS_INFO', { asks: ['other'] }), now: at(sent(), 20) }),
  T77: () => ({ booking: autoConfirmed(), event: { type: 'still_on' }, now: eat('2026-12-04T17:05') }),
  T78: () => ({ booking: autoConfirmed(), event: { type: 'still_on_lapsed', peopleIn: 1 }, now: eat('2026-12-04T18:00') }),
  T79: () => ({ booking: autoConfirmed(), event: { type: 'still_on_lapsed', peopleIn: 3 }, now: eat('2026-12-04T18:00') }),
  T80: () => {
    // The release note could not go (the venue said stop is not possible here, so: outside the budget).
    const h = { ...bookingIn('held'), messagesSent: LIMITS.messageBudget };
    const b = ok(next(h, { type: 'withdraw', reason: 'organiser' }, at(sent(), 20)));
    return { booking: b, event: { type: 'organiser_told_venue' }, now: at(sent(), 21) };
  },
  T25: (from) => ({ booking: bookingIn(from), event: reply('YES', { confidence: 0.7 }), now: at(sent(), 20) }),
  T26: (from) => {
    // The second unclear reply. Outside `clarifying` the first one was earlier (unclearCount is already 1).
    const b = from === 'clarifying' ? bookingIn(from) : { ...bookingIn(from), unclearCount: 1 };
    return { booking: b, event: reply('UNCLEAR', { confidence: 0.2 }), now: at(sent(), 20) };
  },
  T27: (from) => ({ booking: bookingIn(from), event: reply('NO'), now: at(sent(), 20) }),
  T28: (from) => ({ booking: bookingIn(from), event: reply('OTHER_TIME', { offer: { slot: OFFER } }), now: at(sent(), 20) }),
  T29: (from) => ({ booking: bookingIn(from), event: reply('NEEDS_INFO', { asks: ['party_size', 'time'] }), now: at(sent(), 20) }),
  T30: (from) => ({ booking: bookingIn(from), event: reply('NEEDS_INFO', { asks: ['other'] }), now: at(sent(), 20) }),
  T31: (from) => ({ booking: bookingIn(from), event: reply('DEPOSIT', { deposit: { amountMinor: 100_000, currency: 'KES' } }), now: at(sent(), 20) }),
  T32: (from) => ({ booking: bookingIn(from), event: reply('STOP', { confidence: 1 }), now: at(sent(), 20) }),
  T33: (from) => {
    // A no_reply that stays is one where the venue was already told to release the table.
    const b = from === 'no_reply' ? ok(fire(bookingIn('counter_offered'), 'counter_expiry')) : bookingIn(from);
    // A reply that moves nothing: unclear after confirmation or while a deposit is open, a yes while the
    // desk or the organiser decides, anything after the end.
    const answer: VenueReply['answer'] = from === 'confirmed' || from === 'deposit_info' ? 'UNCLEAR' : 'YES';
    return { booking: b, event: reply(answer), now: at(sent(), 20) };
  },
  T35: () => ({ booking: bookingIn('confirmed'), event: reply('NO'), now: at(sent(), 30) }),
  T36: () => {
    const b = bookingIn('counter_offered');
    const ap = approvalFor(b, { action: 'counter_accept', details: { placeId: b.details.placeId, slot: OFFER, partySize: 6, tableName: 'Amani' } }, at(b, 5));
    return { booking: b, event: { type: 'accept_counter', approval: ap }, now: at(b, 5) };
  },
  T37: () => ({ booking: bookingIn('counter_offered'), event: { type: 'decline_counter' }, now: at(sent(), 5) }),
  T38: () => {
    const b = bookingIn('needs_info');
    const ap = approvalFor(b, { action: 'venue_message', details: { placeId: b.details.placeId, kind: 'answer', text: 'Yes, a birthday' } }, at(b, 6));
    return { booking: b, event: { type: 'organiser_answer', approval: ap, text: 'Yes, a birthday' }, now: at(b, 6) };
  },
  T39: () => ({ booking: bookingIn('deposit_info'), event: { type: 'deposit_paid' }, now: at(sent(), 10) }),
  T40: () => ({ booking: bookingIn('no_reply'), event: { type: 'keep_waiting' }, now: at(sent(), 46) }),
  T41: (from) => ({ booking: bookingIn(from), event: { type: 'withdraw', reason: 'plan_moved_on' }, now: at(sent(), 20) }),
  T42: (from) => ({ booking: bookingIn(from), event: { type: 'user_reported_confirmed' }, now: at(sent(), 20) }),
  T43: () => ({ booking: bookingIn('human_review'), event: { type: 'desk_confirm' }, now: at(sent(), 20) }),
  T44: () => ({ booking: bookingIn('human_review'), event: { type: 'desk_decline' }, now: at(sent(), 20) }),
  T45: () => ({ booking: bookingIn('human_review'), event: { type: 'desk_resume' }, now: at(sent(), 20) }),
  T46: () => {
    const b = bookingIn('confirmed');
    const ap = approvalFor(b, { action: 'booking_cancel', details: { placeId: b.details.placeId, slot: b.confirmed!.slot, partySize: 6 } }, at(b, 10));
    return { booking: b, event: { type: 'cancel', approval: ap }, now: at(b, 10) };
  },
  T47: () => ({ booking: bookingIn('confirmed'), event: { type: 'venue_cancelled' }, now: at(sent(), 60) }),
  T48: () => ({ booking: bookingIn('confirmed'), event: { type: 'venue_reports_no_show' }, now: eat('2026-12-04T20:40') }),
  T49: () => ({ booking: bookingIn('confirmed'), event: { type: 'party_size_changed', partySize: 8 }, now: at(sent(), 60) }),
  T50: () => {
    const b = bookingIn('confirmed');
    const ap = approvalFor(b, { action: 'booking_change', details: { placeId: b.details.placeId, slot: b.confirmed!.slot, partySize: 10 } }, at(b, 60));
    return { booking: b, event: { type: 'change', approval: ap, partySize: 10 }, now: at(b, 60) };
  },
  T51: () => {
    const b = bookingIn('confirmed');
    const ap = approvalFor(b, { action: 'venue_message', details: { placeId: b.details.placeId, kind: 'running_late', minutes: 30 } }, at(b, 60));
    return { booking: b, event: { type: 'running_late', approval: ap, minutes: 30 }, now: at(b, 60) };
  },
  T52: (from) => {
    // The request was in flight when the booking ended; the gateway accepts it afterwards.
    const s = sending();
    const b = from === 'withdrawn' ? ok(next(s, { type: 'withdraw', reason: 'organiser' }, NOON)) : ok(fire(s, 'hard_stop'));
    return { booking: b, event: { type: 'send_accepted', key: b.requestKey! }, now: new Date(Math.max(NOON.getTime(), new Date(b.timers[0]?.dueAt ?? NOON).getTime()) + ms(1)) };
  },
  T53: (from) => {
    const b = bookingIn(from);
    return { booking: b, event: { type: 'timer_fired', timerId: 'gone' }, now: NOON };
  },
  T54: (from) => {
    const b = bookingIn(from);
    return { booking: b, event: { type: 'message_status', key: 'other-message', status: 'read' }, now: NOON };
  },
  T56: (from) => {
    const b = bookingIn(from);
    return { booking: b, event: { type: 'send_failed_temp', key: 'not-in-flight' }, now: NOON };
  },
  T57: (from) => {
    const b = bookingIn(from);
    return { booking: b, event: { type: 'send_failed_perm', key: 'not-in-flight', reason: 'blocked' }, now: NOON };
  },
  T58: () => {
    const c = CASES.T50!('confirmed');
    const b = ok(next(c.booking, c.event, c.now));
    const t = timerOf(b, 'ask_window');
    return { booking: b, event: { type: 'timer_fired', timerId: t.id }, now: new Date(t.dueAt) };
  },
  T59: () => {
    const { b, t } = counterAccepted();
    return { booking: b, event: reply('YES'), now: new Date(t.getTime() + ms(2)) };
  },
  T60: () => {
    const b = bookingIn('confirmed');
    const t = new Date(new Date(b.lastVenueReplyAt!).getTime() + 30 * 60 * 60_000);
    const { b: c } = cancelled(b, t);
    return { booking: c, event: { type: 'organiser_told_venue' }, now: t };
  },
  T55: (from) => {
    const b = bookingIn(from);
    return { booking: b, event: { type: 'send_accepted', key: b.requestKey ?? 'none' }, now: NOON };
  },
};

describe('every transition of the table, from every listed state', () => {
  it('has a case for every row', () => {
    for (const t of TRANSITIONS) expect(CASES[t.id], t.id).toBeTypeOf('function');
  });
  for (const t of TRANSITIONS) {
    for (const from of t.from) {
      it(`${t.id}: ${from} --${t.on}--> ${t.to === 'same' ? from : t.to} (${t.when})`, () => {
        const c = CASES[t.id]!(from);
        expect(c.booking.state).toBe(from);
        const before = structuredClone(c.booking);
        const r = next(c.booking, c.event, c.now);
        expect(c.booking).toEqual(before); // pure: the input is never changed
        expect(r.outcome).not.toBe('refused');
        if (t.to === 'same') {
          expect(r.booking.state).toBe(from);
        } else {
          expect(r.outcome).toBe(t.to === from ? 'stayed' : 'moved');
          expect(r.booking.state).toBe(t.to);
        }
        for (const s of sends(r)) expect(s.approvalId).toMatch(/^ap-/);
      });
    }
  }
});

// ---------- what each transition does ----------

describe('actions of the main path', () => {
  it('approve sends the request under the tap, as a template, and arms the hard stop', () => {
    const b = fresh();
    const ap = approvalFor(b);
    const r = next(b, { type: 'approve', approval: ap, ctx: ctxOk() }, NOON);
    const [s] = sends(r);
    expect(s).toMatchObject({ step: 'request', approvalId: ap.id, coveredBy: 'booking_send', mode: 'template', template: 'venue_booking_request', key: 'bk-1:request:1', sequence: 1 });
    expect(timerOf(r.booking, 'hard_stop').dueAt).toBe(eat('2026-12-04T18:00').toISOString());
  });

  it('send_accepted arms T1, T2 and not-delivered', () => {
    const b = sent();
    expect(b.timers.map((t) => t.kind).sort()).toEqual(['final_window', 'hard_stop', 'not_delivered', 'reply_window']);
  });

  it('the follow-up is one template under the request tap, and only one', () => {
    const r = fire(sent(), 'reply_window');
    expect(sends(r)).toEqual([expect.objectContaining({ step: 'followup', mode: 'template', template: 'venue_booking_followup', coveredBy: 'booking_send' })]);
    expect(r.booking.timers.some((t) => t.kind === 'reply_window')).toBe(false);
  });

  it('a clear yes confirms, cancels every open timer and arms completion 3 hours after', () => {
    const b = sent();
    const r = next(b, reply('YES'), at(b, 5));
    expect(r.booking.confirmed).toMatchObject({ by: 'venue', slot: b.details.slot, partySize: 6 });
    expect(r.booking.timers.map((t) => t.kind)).toEqual(['complete']);
    expect(r.actions.filter((a) => a.type === 'cancel_timer').map((a) => (a as { kind: string }).kind).sort()).toEqual(['final_window', 'hard_stop', 'not_delivered', 'reply_window']);
  });

  it('a yes that changes the time is a counter-offer, never a confirmation (8.5)', () => {
    const b = sent();
    const r = next(b, reply('YES', { changesDetails: true, offer: { slot: OFFER } }), at(b, 5));
    expect(r.booking.state).toBe('counter_offered');
    expect(r.booking.confirmed).toBeNull();
    expect(sends(r)).toEqual([]);
  });

  it('a yes that changes details with no readable offer asks to confirm', () => {
    const b = sent();
    expect(next(b, reply('YES', { changesDetails: true }), at(b, 5)).booking.state).toBe('clarifying');
  });

  it('a bare "ok" to the follow-up is unsure (8.5)', () => {
    const b = bookingIn('followed_up');
    expect(next(b, reply('YES', { bareAck: true }), at(b, 32)).booking.state).toBe('clarifying');
    // The same "ok" with a button tap is a clear yes.
    expect(next(b, reply('YES', { button: true, confidence: 1 }), at(b, 32)).booking.state).toBe('confirmed');
  });

  it('clarify sends a one-word confirmation question, free-form inside the reply window', () => {
    const b = sent();
    const r = next(b, reply('UNCLEAR', { confidence: 0.1 }), at(b, 5));
    expect(sends(r)).toEqual([expect.objectContaining({ step: 'clarify', mode: 'freeform', coveredBy: 'booking_send' })]);
  });

  it('a counter-offer always waits for the organiser: no send, a notice and two timers', () => {
    const b = bookingIn('counter_offered');
    expect(b.counter).toMatchObject({ slot: OFFER, partySize: 6, holdMinutes: 15, acceptKey: null });
    expect(b.timers.map((t) => t.kind).sort()).toEqual(['counter_expiry', 'counter_reminder', 'hard_stop']);
  });

  it('accepting a counter sends the acceptance; confirmed only when it is delivered, at the offered time', () => {
    const c = CASES.T13!('counter_offered');
    expect(c.booking.state).toBe('counter_offered');
    expect(c.booking.confirmed).toBeNull();
    const r = next(c.booking, c.event, c.now);
    expect(r.booking.confirmed).toMatchObject({ slot: OFFER, by: 'venue' });
  });

  it('a read or failed status on the acceptance does not confirm twice or wrongly', () => {
    const c = CASES.T13!('counter_offered');
    const failed = next(c.booking, { type: 'message_status', key: c.booking.counter!.acceptKey!, status: 'failed' }, c.now);
    // Review 1 fix: a failed acceptance is no longer dropped; the organiser is told (see the fix1 tests below).
    expect(failed.outcome).toBe('stayed');
    expect(failed.booking.state).toBe('counter_offered');
    expect(failed.booking.confirmed).toBeNull();
  });

  it('counter expiry asks the venue to release, then no_reply without keep-waiting', () => {
    const r = fire(bookingIn('counter_offered'), 'counter_expiry');
    expect(sends(r).map((s) => s.step)).toEqual(['counter_release']);
    expect(r.booking.closedToVenue).toBe(true);
    const notice = r.actions.find((a) => a.type === 'notify_organiser');
    expect(notice).toMatchObject({ notice: 'counter_released' });
    expect((notice as { options: string[] }).options).not.toContain('keep_waiting');
    // A late yes after the release is not a booking.
    const late = next(r.booking, reply('YES'), new Date(new Date(r.booking.timers[0]!.dueAt).getTime() - ms(60)));
    expect(late.booking.state).toBe('no_reply');
  });

  it('declined triggers a re-plan', () => {
    const r = next(sent(), reply('NO'), at(sent(), 5));
    expect(has(r, 'replan')).toBe(true);
    expect(sends(r)).toEqual([]);
  });

  it('NEEDS_INFO is answered alone at most twice, then goes to the organiser', () => {
    let b = sent();
    let r = next(b, reply('NEEDS_INFO', { asks: ['name'] }), at(b, 3));
    expect(r.booking.state).toBe('waiting');
    expect(sends(r)).toEqual([expect.objectContaining({ step: 'answer', mode: 'freeform' })]);
    b = r.booking;
    r = next(b, reply('NEEDS_INFO', { asks: ['diet_counts'] }), at(b, 5));
    expect(r.booking.state).toBe('waiting');
    b = r.booking;
    r = next(b, reply('NEEDS_INFO', { asks: ['party_size'] }), at(b, 7));
    expect(r.booking.state).toBe('needs_info');
    expect(sends(r)).toEqual([]);
  });

  it('a question with a field we may not answer goes to the organiser even in round 1', () => {
    const b = sent();
    const r = next(b, reply('NEEDS_INFO', { asks: ['name', 'other'] }), at(b, 3));
    expect(r.booking.state).toBe('needs_info');
    expect(sends(r)).toEqual([]);
  });

  it('DEPOSIT shows the ask; Plansy moves no money (decision 37); confirmed only when the venue says so', () => {
    const b = bookingIn('deposit_info');
    expect(b.deposit).toMatchObject({ amountMinor: 200_000, paidByUser: false });
    const paid = ok(next(b, { type: 'deposit_paid' }, at(b, 10)));
    expect(paid.state).toBe('deposit_info');
    expect(paid.confirmed).toBeNull();
    const r = next(paid, reply('YES'), at(b, 20));
    expect(r.booking.confirmed).toMatchObject({ by: 'venue' });
  });

  it('a deposit marked paid is not released when the Plan moves on (plan/12 2.5)', () => {
    const paid = ok(next(bookingIn('deposit_info'), { type: 'deposit_paid' }, at(sent(), 10)));
    const r = next(paid, { type: 'withdraw', reason: 'plan_moved_on' }, at(sent(), 11));
    expect(r.outcome).toBe('refused');
    expect(next(paid, { type: 'withdraw', reason: 'organiser' }, at(sent(), 11)).booking.state).toBe('withdrawn');
  });

  it('STOP is honoured at once: opt-out recorded, ops told, nothing sent, all timers cancelled', () => {
    const r = next(sent(), reply('STOP', { confidence: 1 }), at(sent(), 3));
    expect(has(r, 'record_opt_out')).toBe(true);
    expect(has(r, 'flag_venue_ops')).toBe(true);
    expect(sends(r)).toEqual([]);
    expect(r.booking.timers).toEqual([]);
  });

  it('STOP after confirmation keeps the table, records the opt-out and tells the organiser', () => {
    const r = next(bookingIn('confirmed'), reply('STOP', { confidence: 1 }), at(sent(), 30));
    expect(r.booking.state).toBe('confirmed');
    expect(has(r, 'record_opt_out')).toBe(true);
  });

  it('after STOP on a confirmed table, a cancel or size change sends nothing to the venue', () => {
    const b = ok(next(bookingIn('confirmed'), reply('STOP', { confidence: 1 }), at(sent(), 30)));
    const small = next(b, { type: 'party_size_changed', partySize: 7 }, at(sent(), 31));
    expect(sends(small)).toEqual([]);
<<<<<<< HEAD
    expect(small.booking.confirmed?.partySize).toBe(7); // recorded only, as on any table
=======
    expect(small.booking.confirmed?.partySize).toBe(6);
>>>>>>> origin/main
    const ap = approvalFor(b, { action: 'booking_cancel', details: { placeId: b.details.placeId, slot: b.confirmed!.slot, partySize: 6 } }, at(sent(), 32));
    const cancel = next(b, { type: 'cancel', approval: ap }, at(sent(), 32));
    expect(cancel.booking.state).toBe('cancelled_by_user');
    expect(sends(cancel)).toEqual([]);
    expect(cancel.actions).toContainEqual(expect.objectContaining({ type: 'offer_self_route', routes: ['call_self'] }));
  });

  it('STOP after the end is still recorded', () => {
    for (const s of TERMINAL_STATES) {
      const r = next(bookingIn(s), reply('STOP', { confidence: 1 }), at(sent(), 30));
      expect(r.booking.state).toBe(s);
      expect(has(r, 'record_opt_out')).toBe(true);
    }
  });

  it('the venue words never reach an action: notices quote the message ID only', () => {
    const b = sent();
    const r = next(b, reply('NEEDS_INFO', { asks: ['other'] }), at(b, 3));
    const n = r.actions.find((a) => a.type === 'notify_organiser') as { quoteMessageId?: string };
    expect(n.quoteMessageId).toMatch(/^wamid\.fake/);
  });

  it('withdraw tells a venue that has the request, once; not one that never got it', () => {
    const r1 = next(sent(), { type: 'withdraw', reason: 'plan_moved_on' }, at(sent(), 5));
    expect(sends(r1).map((s) => s.step)).toEqual(['closing']);
    expect(r1.booking.timers).toEqual([]);
    const r2 = next(approved(), { type: 'withdraw', reason: 'plan_moved_on' }, NOON);
    expect(sends(r2)).toEqual([]);
  });

  it('a late acceptance after withdrawal sends the closing note once', () => {
    const c = CASES.T52!('withdrawn');
    const r = next(c.booking, c.event, c.now);
    expect(sends(r).map((s) => s.step)).toEqual(['closing']);
    const again = next(r.booking, c.event, c.now);
    expect(again.outcome).toBe('ignored');
  });

  it('user report confirms as user_reported (no Booked with Plansy mark)', () => {
    const r = next(bookingIn('no_reply'), { type: 'user_reported_confirmed' }, at(sent(), 50));
    expect(r.booking.confirmed?.by).toBe('user_reported');
  });

  it('the desk can confirm: confirmed_by human', () => {
    expect(next(bookingIn('human_review'), { type: 'desk_confirm' }, at(sent(), 20)).booking.confirmed?.by).toBe('human');
  });
});

describe('8.4 sending and retries', () => {
  it('retries after 10 s, 60 s and 5 min under the same key, then send_failed', () => {
    let b = sending();
    const key = b.requestKey!;
    const delays: number[] = [];
    for (let i = 0; i < 3; i++) {
      const failAt = new Date(NOON.getTime() + i * ms(10));
      b = ok(next(b, { type: 'send_failed_temp', key }, failAt));
      const t = timerOf(b, 'send_retry');
      delays.push(new Date(t.dueAt).getTime() - failAt.getTime());
      const r = fire(b, 'send_retry');
      expect(sends(r)).toEqual([expect.objectContaining({ key, retry: true, approvalId: b.approvalId })]);
      b = r.booking;
    }
    expect(delays).toEqual([10_000, 60_000, 300_000]);
    expect(b.messagesSent).toBe(1); // retries do not spend the budget
    const r = next(b, { type: 'send_failed_temp', key }, NOON);
    expect(r.booking.state).toBe('send_failed');
    expect(has(r, 'offer_self_route')).toBe(true);
  });

  it('a permanent failure never retries and flags the venue for ops', () => {
    const b = sending();
    const r = next(b, { type: 'send_failed_perm', key: b.requestKey!, reason: 'blocked' }, NOON);
    expect(r.booking.timers.some((t) => t.kind === 'send_retry')).toBe(false);
    expect(r.actions).toContainEqual({ type: 'flag_venue_ops', reason: 'blocked' });
  });

  it('an inbound message is handled once (de-duplicated by message ID)', () => {
    const b = sent();
    const rep = reply('NEEDS_INFO', { asks: ['name'] });
    const r1 = next(b, rep, at(b, 3));
    const r2 = next(r1.booking, rep, at(b, 4));
    expect(r2.outcome).toBe('ignored');
    expect(r2.booking).toBe(r1.booking);
  });

  it('keys are booking:step:sequence and unique', () => {
    let b = sent();
    b = ok(next(b, reply('NEEDS_INFO', { asks: ['name'] }), at(b, 3)));
    b = ok(next(b, reply('UNCLEAR', { confidence: 0.1 }), at(b, 4)));
    expect(b.messagesSent).toBe(3);
  });

  it('at most 6 messages: a seventh goes to the desk instead', () => {
<<<<<<< HEAD
    let b = bookingIn('confirmed');
    b = { ...b, messagesSent: 6 };
    const r = changeTo(b, at(sent(), 30), { partySize: 10 });
=======
    const c = CASES.T50!('confirmed');
    const r = next({ ...c.booking, messagesSent: 6 }, c.event, c.now);
>>>>>>> origin/main
    expect(sends(r)).toEqual([]);
    expect(r.actions).toContainEqual(expect.objectContaining({ type: 'hand_to_desk' }));
  });

  it('budget spent when a clarification is needed: the desk reads it', () => {
    const b = { ...sent(), messagesSent: 6 };
    const r = next(b, reply('UNCLEAR', { confidence: 0.1 }), at(b, 3));
    expect(r.booking.state).toBe('human_review');
    expect(sends(r)).toEqual([]);
  });

  it('free-form outside the 24-hour window is not sent: the organiser gets the self route', () => {
    const b = bookingIn('confirmed');
    const late = new Date(new Date(b.lastVenueReplyAt!).getTime() + LIMITS.freeformWindowMs + 1);
    const ap = approvalFor(b, { action: 'venue_message', details: { placeId: b.details.placeId, kind: 'running_late', minutes: 30 } }, late);
    const r = next(b, { type: 'running_late', approval: ap, minutes: 30 }, late);
    expect(sends(r)).toEqual([]);
    expect(has(r, 'offer_self_route')).toBe(true);
  });
});

describe('8.6 after confirmation', () => {
<<<<<<< HEAD
  it('a size change of 1 is recorded and never sent; no ask opens', () => {
    const b = bookingIn('confirmed');
    const r = next(b, { type: 'party_size_changed', partySize: 7 }, at(sent(), 30));
    expect(sends(r)).toEqual([]);
    expect(r.booking.openAsk).toBeNull();
    expect(r.booking.confirmed?.partySize).toBe(7);
    expect(r.booking.tappedPartySize).toBe(6);
    expect(r.booking.timers.some((x) => x.kind === 'ask_window')).toBe(false);
  });

  it('1 and then 1 more in the same direction counts as 2: it asks for a tap', () => {
    const b = bookingIn('confirmed');
    const one = ok(next(b, { type: 'party_size_changed', partySize: 7 }, at(sent(), 30)));
    const two = next(one, { type: 'party_size_changed', partySize: 8 }, at(sent(), 31));
    expect(sends(two)).toEqual([]);
    expect(notice(two)).toBe('change_needs_tap');
    expect(two.booking.confirmed?.partySize).toBe(7);
    expect(two.booking.openAsk).toBeNull();
  });

  it('a size change of 2 or more is a draft for one tap, with no send', () => {
    for (const n of [8, 9, 4]) {
      const r = next(bookingIn('confirmed'), { type: 'party_size_changed', partySize: n }, at(sent(), 30));
      expect(sends(r)).toEqual([]);
      expect(notice(r)).toBe('change_needs_tap');
      expect(r.booking.confirmed?.partySize).toBe(6);
      expect(r.booking.openAsk).toBeNull();
    }
  });

  it('no size message is ever sent: the step list has no untapped size note', () => {
    const b = bookingIn('confirmed');
    for (const n of [5, 7, 8, 9, 20]) expect(sends(next(b, { type: 'party_size_changed', partySize: n }, at(sent(), 30)))).toEqual([]);
=======
  it('plan/12 1.4: a size change of 1 is never sent and never pushes; the venue is told on arrival', () => {
    const b = bookingIn('confirmed');
    for (const n of [5, 7]) {
      const r = next(b, { type: 'party_size_changed', partySize: n }, at(sent(), 30));
      expect(r.outcome).toBe('stayed');
      expect(r.actions).toEqual([]);
      expect(r.booking.confirmed?.partySize).toBe(6);
    }
  });

  it('plan/12 1.4: a size change of 2 or more is a draft for one tap, with no send', () => {
    const r = next(bookingIn('confirmed'), { type: 'party_size_changed', partySize: 8 }, at(sent(), 30));
    expect(sends(r)).toEqual([]);
    expect(r.actions).toContainEqual(expect.objectContaining({ type: 'notify_organiser', notice: 'change_needs_tap' }));
>>>>>>> origin/main
  });

  it('a change on a tap is sent and applied only when the venue says yes', () => {
    const c = CASES.T50!('confirmed');
    const r = next(c.booking, c.event, c.now);
    expect(r.booking.openAsk).toMatchObject({ kind: 'change', partySize: 10 });
    expect(r.booking.confirmed?.partySize).toBe(6);
    const yes = next(r.booking, reply('YES'), new Date(c.now.getTime() + ms(5)));
    expect(yes.booking.confirmed?.partySize).toBe(10);
    expect(yes.booking.state).toBe('confirmed');
  });

  it('a no to a change keeps the old table and asks the organiser', () => {
    const c = CASES.T50!('confirmed');
    const r = next(c.booking, c.event, c.now);
    const no = next(r.booking, reply('NO'), new Date(c.now.getTime() + ms(5)));
    expect(no.booking.state).toBe('confirmed');
    expect(no.booking.confirmed?.partySize).toBe(6);
  });

  it('no-show only after the booked time; running late only over 15 minutes', () => {
    expect(next(bookingIn('confirmed'), { type: 'venue_reports_no_show' }, eat('2026-12-04T19:00')).outcome).toBe('refused');
    const b = bookingIn('confirmed');
    const ap = approvalFor(b, { action: 'venue_message', details: { placeId: b.details.placeId, kind: 'running_late', minutes: 10 } });
    expect(next(b, { type: 'running_late', approval: ap, minutes: 10 }, at(b, 30)).outcome).toBe('refused');
  });
});

// ---------- illegal transitions ----------

describe('an event not allowed in a state is refused and changes nothing', () => {
  for (const s of BOOKING_STATES) {
    for (const e of EVENT_TYPES) {
      if (isAllowed(s, e)) continue;
      it(`${e} in ${s}`, () => {
        const b = bookingIn(s);
        const before = structuredClone(b);
        const r = next(b, sampleEvent(e, b), at(b, 10));
        expect(r.outcome).toBe('refused');
        expect(r.reason).toMatch(/^illegal/);
        expect(r.actions).toEqual([]);
        expect(r.booking).toBe(b);
        expect(b).toEqual(before);
      });
    }
  }

  it('the sweep is not empty and terminal states refuse every organiser and desk event', () => {
    for (const s of TERMINAL_STATES) {
      for (const e of ['approve', 'accept_counter', 'cancel', 'change', 'withdraw', 'desk_confirm', 'keep_waiting'] as EventType[]) {
        expect(isAllowed(s, e), `${e} in ${s}`).toBe(false);
      }
    }
  });

  it('rule refusals also change nothing, and are logged', () => {
    const b = fresh();
    const r = next(b, { type: 'approve', approval: null, ctx: ctxOk() }, NOON);
    expect(r.outcome).toBe('refused');
    expect(r.booking).toBe(b);
    expect(r.actions).toEqual([{ type: 'log_refusal', reason: 'no_approval', approvalId: null }]);
  });
});

// ---------- no send without a matching approval ----------

describe('zero sends without a matching approval', () => {
  const mismatches: [string, (b: Booking) => Partial<ApprovalRecord>][] = [
    ['another party size', (b) => ({ details: { ...requestApprovalDetails(b), partySize: 7 } })],
    ['another time', (b) => ({ details: { ...requestApprovalDetails(b), slot: OFFER } })],
    ['another venue', (b) => ({ details: { ...requestApprovalDetails(b), placeId: 'place-fake-2' } })],
    ['another table name', (b) => ({ details: { ...requestApprovalDetails(b), tableName: 'Baraka' } })],
    ['an extra key', (b) => ({ details: { ...requestApprovalDetails(b), deposit: true } })],
    ['a missing key', (b) => {
      const details = requestApprovalDetails(b);
      delete details.notes;
      return { details };
    }],
    ['expired', () => ({ expiresAt: NOON.toISOString() })],
    ['already used', () => ({ usedAt: NOON.toISOString() })],
    ['another person', () => ({ userId: 'user-other' })],
    ['another action', () => ({ action: 'booking_change' })],
    ['another booking', () => ({ targetId: 'bk-2' })],
  ];
  for (const [name, over] of mismatches) {
    it(`approve with an approval for ${name} sends nothing`, () => {
      const b = fresh();
      const r = next(b, { type: 'approve', approval: approvalFor(b, over(b)), ctx: ctxOk() }, NOON);
      expect(r.outcome).toBe('refused');
      expect(sends(r)).toEqual([]);
      expect(has(r, 'log_refusal')).toBe(true);
      expect(r.booking.state).toBe('draft');
    });
  }

  it('accepting a counter with an approval for the original time sends nothing', () => {
    const b = bookingIn('counter_offered');
    const wrong = approvalFor(b, { action: 'counter_accept', details: { placeId: b.details.placeId, slot: b.details.slot, partySize: 6, tableName: 'Amani' } }, at(b, 5));
    const r = next(b, { type: 'accept_counter', approval: wrong }, at(b, 5));
    expect(r.outcome).toBe('refused');
    expect(sends(r)).toEqual([]);
  });

  it('cancel, change, running late and an organiser answer each need their own matching tap', () => {
    const b = bookingIn('confirmed');
    const reqTap = approvalFor(b, {}, at(b, 10)); // the request's kind of tap is not a cancel tap
    expect(next(b, { type: 'cancel', approval: reqTap }, at(b, 10)).outcome).toBe('refused');
    expect(next(b, { type: 'change', approval: reqTap, partySize: 10 }, at(b, 10)).outcome).toBe('refused');
    expect(next(b, { type: 'running_late', approval: reqTap, minutes: 30 }, at(b, 10)).outcome).toBe('refused');
    const n = bookingIn('needs_info');
    const other = approvalFor(n, { action: 'venue_message', details: { placeId: n.details.placeId, kind: 'answer', text: 'something else' } }, at(n, 6));
    expect(next(n, { type: 'organiser_answer', approval: other, text: 'Yes, a birthday' }, at(n, 6)).outcome).toBe('refused');
  });

  it('a random walk of 400 runs never sends without an approval or breaks the table', () => {
    let seed = 42;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed / 2 ** 31;
    };
    const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)]!;
    let sendCount = 0;
    for (let run = 0; run < 400; run++) {
      let b = run % 3 === 2 ? asHold(() => fresh(SLOT, `bk-r${run}`)) : fresh(SLOT, `bk-r${run}`);
      let now = NOON;
      const taps = new Set<string>();
      for (let step = 0; step < 25; step++) {
        now = new Date(now.getTime() + ms(Math.floor(rand() * 20)));
        const type = pick(EVENT_TYPES);
        let ev: BookingEvent;
        if (type === 'venue_reply') {
          const answer = pick(VENUE_ANSWERS);
          ev = reply(answer, { confidence: rand(), offer: rand() > 0.3 ? { slot: OFFER, holdMinutes: Math.floor(rand() * 90) } : undefined, asks: [pick(['name', 'other', 'time'] as const)], deposit: { amountMinor: 1000, currency: 'KES' } });
        } else if (type === 'timer_fired') {
          const t = b.timers.length ? pick(b.timers) : undefined;
          if (t) now = new Date(Math.max(now.getTime(), new Date(t.dueAt).getTime()));
          ev = { type, timerId: t?.id ?? 'none', ctx: ctxOk() };
        } else {
          ev = sampleEvent(type, b);
          if ('approval' in ev && ev.approval && rand() > 0.5) ev = { ...ev, approval: approvalFor(b, { details: { x: 1 } }, now) };
          if ('approval' in ev && ev.approval) ev = { ...ev, approval: { ...ev.approval, expiresAt: new Date(now.getTime() + ms(30)).toISOString() } };
        }
        const r = next(b, ev, now);
        if (type === 'approve' && r.outcome !== 'refused') taps.add((ev as { approval: ApprovalRecord }).approval.id);
        if (type === 'hold_confirm' && r.outcome !== 'refused') expect((ev as { approval: ApprovalRecord }).approval.id).toBe(b.hold!.confirmApprovalId);
        for (const a of r.actions) {
          if (a.type !== 'send') continue;
          sendCount += 1;
          expect(a.approvalId).toBeTruthy();
          if (a.coveredBy === 'booking_send' || a.coveredBy === 'hold_send') expect(taps.has(a.approvalId)).toBe(true);
          if (a.coveredBy === 'hold_confirm') expect(a.approvalId).toBe(b.hold!.confirmApprovalId);
          if (a.coveredBy === 'hold_release') expect(a.approvalId).toBe(b.hold!.releaseApprovalId);
          if (b.route !== 'agent') throw new Error('a send on a self route');
          expect(a.sequence).toBeLessThanOrEqual(LIMITS.messageBudget);
        }
        if (TERMINAL_STATES.includes(b.state)) expect(r.booking.state).toBe(b.state);
        b = r.booking;
      }
    }
    expect(sendCount).toBeGreaterThan(50);
  });
});

// ---------- timers, with time travel ----------

describe('every 8.3 timer fires at its time and not before', () => {
  function notBeforeThenAt(b: Booking, kind: TimerKind, expectDue: Date, ctx?: SendContext) {
    const t = timerOf(b, kind);
    expect(t.dueAt).toBe(expectDue.toISOString());
    const early = next(b, { type: 'timer_fired', timerId: t.id, ...(ctx ? { ctx } : {}) }, new Date(expectDue.getTime() - 1));
    expect(early.outcome).toBe('ignored');
    expect(early.booking).toBe(b);
    const due = next(b, { type: 'timer_fired', timerId: t.id, ...(ctx ? { ctx } : {}) }, expectDue);
    expect(['moved', 'stayed']).toContain(due.outcome);
    return due;
  }

  it('T1 reply window: 30 minutes off-peak (Friday noon)', () => {
    const b = sent();
    const r = notBeforeThenAt(b, 'reply_window', at(b, 30));
    expect(r.booking.state).toBe('followed_up');
  });

  it('T1 reply window: 20 minutes in peak (Friday 17:30)', () => {
    const t0 = eat('2026-12-04T17:30');
    let b = approved(fresh('2026-12-04T22:00'), t0);
    b = ok(next(b, { type: 'send_started', key: b.requestKey! }, t0));
    b = ok(next(b, { type: 'send_accepted', key: b.requestKey! }, t0));
    notBeforeThenAt(b, 'reply_window', new Date(t0.getTime() + ms(20)));
  });

  it('T1 reply window: 20 minutes for a same-day request made after 16:00 on a Wednesday', () => {
    const t0 = eat('2026-12-02T16:30');
    let b = approved(fresh('2026-12-02T21:00'), t0);
    b = ok(next(b, { type: 'send_started', key: b.requestKey! }, t0));
    b = ok(next(b, { type: 'send_accepted', key: b.requestKey! }, t0));
    notBeforeThenAt(b, 'reply_window', new Date(t0.getTime() + ms(20)));
  });

  it('T1 reply window: 30 minutes for a Wednesday 16:30 request for the next day', () => {
    const t0 = eat('2026-12-02T16:30');
    let b = approved(fresh('2026-12-03T13:00'), t0);
    b = ok(next(b, { type: 'send_started', key: b.requestKey! }, t0));
    b = ok(next(b, { type: 'send_accepted', key: b.requestKey! }, t0));
    notBeforeThenAt(b, 'reply_window', new Date(t0.getTime() + ms(30)));
  });

  it('T2 final window: 45 minutes from the first send, even after the follow-up', () => {
    const b = bookingIn('followed_up');
    const r = notBeforeThenAt(b, 'final_window', at(b, 45));
    expect(r.booking.state).toBe('no_reply');
    expect(r.actions).toContainEqual(expect.objectContaining({ type: 'notify_organiser', notice: 'no_reply', options: ['call_yourself', 'message_yourself', 'replan', 'keep_waiting'] }));
  });

  it('keep waiting: once, 30 minutes, only if it ends 3 hours before the booking', () => {
    const nr = bookingIn('no_reply');
    const w = ok(next(nr, { type: 'keep_waiting' }, at(nr, 45)));
    const r = notBeforeThenAt(w, 'keep_waiting', new Date(at(nr, 45).getTime() + ms(30)));
    expect(r.booking.state).toBe('no_reply');
    expect(next(r.booking, { type: 'keep_waiting' }, at(nr, 76)).outcome).toBe('refused');
    // Too close: 16:31 + 30 min ends after 17:00, 3 hours before 20:00.
    expect(next(nr, { type: 'keep_waiting' }, eat('2026-12-04T16:31')).outcome).toBe('refused');
  });

  it('hard stop: 2 hours before the requested time; one "no longer needed" to a venue that never answered', () => {
    const b = bookingIn('followed_up');
    const r = notBeforeThenAt(b, 'hard_stop', eat('2026-12-04T18:00'));
    expect(r.booking.state).toBe('expired');
    expect(sends(r).map((s) => s.step)).toEqual(['closing']);
    expect(sends(r)[0]).toMatchObject({ mode: 'template', template: 'venue_booking_closed' });
  });

  it('hard stop after the venue answered sends nothing more', () => {
    const r = fire(bookingIn('needs_info'), 'hard_stop');
    expect(r.booking.state).toBe('expired');
    expect(sends(r)).toEqual([]);
  });

  it('counter hold: reminder at 10 minutes, expiry at 15', () => {
    const b = bookingIn('counter_offered');
    const t0 = at(sent(), 3);
    notBeforeThenAt(b, 'counter_reminder', new Date(t0.getTime() + ms(10)));
    notBeforeThenAt(b, 'counter_expiry', new Date(t0.getTime() + ms(15)));
  });

  it('counter hold: the venue\'s longer hold counts, to a maximum of 60', () => {
    expect(counterHoldMinutes(undefined)).toBe(15);
    expect(counterHoldMinutes(5)).toBe(15);
    expect(counterHoldMinutes(40)).toBe(40);
    expect(counterHoldMinutes(90)).toBe(60);
    const b = sent();
    const r = next(b, reply('OTHER_TIME', { offer: { slot: OFFER, holdMinutes: 40 } }), at(b, 3));
    notBeforeThenAt(r.booking, 'counter_expiry', new Date(at(b, 3).getTime() + ms(40)));
  });

  it('clarify: 10 minutes; human_review in desk hours', () => {
    const b = bookingIn('clarifying');
    const r = notBeforeThenAt(b, 'clarify', new Date(at(sent(), 3).getTime() + ms(10)));
    expect(r.booking.state).toBe('human_review');
    expect(has(r, 'hand_to_desk')).toBe(true);
  });

  it('clarify outside desk hours shows the organiser the words; pilot desk hours are narrower (K24)', () => {
    const c = CASES.T22!('clarifying');
    const r = next(c.booking, c.event, c.now);
    expect(r.booking.state).toBe('clarifying');
    expect(r.booking.clarifyTimedOut).toBe(true);
    // Wednesday 12:10 is inside plan/03 desk hours but outside the pilot's Thursday-to-Sunday desk.
    const t0 = eat('2026-12-02T12:00');
    let b = approved(fresh('2026-12-02T20:00'), t0);
    b = ok(next(b, { type: 'send_started', key: b.requestKey! }, t0));
    b = ok(next(b, { type: 'send_accepted', key: b.requestKey! }, t0));
    b = ok(next(b, reply('UNCLEAR', { confidence: 0.1 }), t0));
    const t = timerOf(b, 'clarify');
    expect(next(b, { type: 'timer_fired', timerId: t.id }, new Date(t.dueAt)).booking.state).toBe('human_review');
    expect(next(b, { type: 'timer_fired', timerId: t.id }, new Date(t.dueAt), PILOT_RULES).booking.state).toBe('clarifying');
  });

  it('not delivered: 5 minutes after sent, keeps the other timers', () => {
    const b = sent();
    const r = notBeforeThenAt(b, 'not_delivered', at(b, 5));
    expect(r.booking.state).toBe('sent');
    expect(r.booking.timers.map((t) => t.kind).sort()).toEqual(['final_window', 'hard_stop', 'reply_window']);
    expect(r.actions).toContainEqual(expect.objectContaining({ notice: 'may_be_offline' }));
  });

  it('not delivered does nothing once delivered (the timer was cancelled)', () => {
    const b = sent();
    const t = timerOf(b, 'not_delivered');
    const d = ok(next(b, { type: 'message_status', key: b.requestKey!, status: 'delivered' }, at(b, 1)));
    expect(next(d, { type: 'timer_fired', timerId: t.id }, at(b, 5)).outcome).toBe('ignored');
  });

  it('queued send: closed at 22:00, the request goes at 09:00 next morning', () => {
    const now = eat('2026-12-03T22:00');
    const b = approved(fresh(), now);
    expect(sends(next(fresh(), { type: 'approve', approval: approvalFor(fresh(), {}, now), ctx: ctxOk() }, now))).toEqual([]);
    const r = notBeforeThenAt(b, 'queued_send', eat('2026-12-04T09:00'), ctxOk());
    expect(sends(r)).toEqual([expect.objectContaining({ step: 'request', approvalId: b.approvalId })]);
  });

  it('send retry: 10 s after the first temporary failure', () => {
    const b0 = sending();
    const b = ok(next(b0, { type: 'send_failed_temp', key: b0.requestKey! }, NOON));
    notBeforeThenAt(b, 'send_retry', new Date(NOON.getTime() + 10_000));
  });

  it('complete: 3 hours after the booked time', () => {
    const r = notBeforeThenAt(bookingIn('confirmed'), 'complete', eat('2026-12-04T23:00'));
    expect(r.booking.state).toBe('completed');
  });

  it('a timer whose state moved on does nothing (the follow-up after a reply)', () => {
    const b = sent();
    const t1 = timerOf(b, 'reply_window');
    const replied = ok(next(b, reply('NEEDS_INFO', { asks: ['name'] }), at(b, 3)));
    const r = next(replied, { type: 'timer_fired', timerId: t1.id }, at(b, 30));
    expect(r.outcome).toBe('ignored');
    expect(sends(r)).toEqual([]);
  });

  it('every timer kind is data with a job kind, a plan line and the states it acts in', () => {
    for (const [kind, spec] of Object.entries(TIMERS)) {
      expect(spec.jobKind, kind).toMatch(/^[a-z_]+$/);
      expect(spec.plan.length).toBeGreaterThan(10);
      expect(spec.liveIn.length).toBeGreaterThan(0);
    }
    // The job kinds marked "in the database today" are in the job_timers check (B08's four, and the three G2 added).
    const inDb = Object.values(TIMERS).filter((t) => t.inDbToday).map((t) => t.jobKind);
    expect(new Set(inDb)).toEqual(new Set(['booking_followup', 'booking_noreply', 'booking_hardstop', 'counter_expiry', 'booking_complete', 'booking_selfcheck', 'hold_confirm_by']));
    const sql = readFileSync(fileURLToPath(new URL('../../../../supabase/migrations/20261204130100_g2_02_holds_approvals.sql', import.meta.url)), 'utf8');
    const check = sql.match(/add constraint job_timers_kind_check check \(kind in \(([^)]*)\)\)/)![1]!;
    for (const t of Object.values(TIMERS)) expect(check.includes(`'${t.jobKind}'`), t.jobKind).toBe(t.inDbToday);
  });

  it('a full run on a fake clock: sent, follow-up at 30, no reply at 45, expired at the hard stop', () => {
    let b = sent();
    const seen: string[] = [];
    // Fire every due timer in time order, minute by minute, until the booking ends.
    for (let m = 0; m <= 8 * 60 && !TERMINAL_STATES.includes(b.state); m++) {
      const now = at(sent(), m);
      for (const t of [...b.timers].sort((x, y) => x.dueAt.localeCompare(y.dueAt))) {
        if (new Date(t.dueAt).getTime() > now.getTime()) continue;
        const r = next(b, { type: 'timer_fired', timerId: t.id }, now);
        if (r.outcome === 'moved') seen.push(`${m}:${r.booking.state}`);
        b = r.booking;
      }
    }
    expect(seen).toEqual(['30:followed_up', '45:no_reply', '360:expired']);
  });
});

describe('state groups match the plan words', () => {
  it('waiting states expire at the hard stop; terminal ones are not in it', () => {
    for (const s of HARD_STOP_STATES) expect(TERMINAL_STATES).not.toContain(s);
    expect(HARD_STOP_STATES).toEqual(expect.arrayContaining([...AWAITING_VENUE]));
    expect(WITHDRAWABLE).not.toContain('confirmed');
  });
});

// ---------- review round 1 fixes (p10b29 fix1) ----------

function counterAccepted(): { b: Booking; key: string; t: Date } {
  const c = CASES.T13!('counter_offered'); // already accepted (the acceptance is sent, not delivered)
  return { b: c.booking, key: c.booking.counter!.acceptKey!, t: c.now };
}
function cancelled(b = bookingIn('confirmed'), t = at(b, 10)): { b: Booking; key: string; t: Date } {
  const c = b.confirmed!;
  const ap = approvalFor(b, { action: 'booking_cancel', details: { placeId: b.details.placeId, slot: c.slot, partySize: c.partySize } }, t);
  const r = next(b, { type: 'cancel', approval: ap }, t);
  return { b: ok(r), key: sends(r)[0]?.key ?? '', t };
}

describe('fix1 finding 1: waiting always has a reply timer', () => {
  const live = (b: Booking) => b.timers.some((t) => t.kind === 'final_window' || t.kind === 'keep_waiting');
  it('a venue question answered alone: waiting with a 45 minute window, then no_reply with options', () => {
    const b = bookingIn('waiting');
    expect(b.state).toBe('waiting');
    expect(live(b)).toBe(true);
    const r = fire(b, 'final_window');
    expect(r.booking.state).toBe('no_reply');
    expect(r.actions.find((a) => a.type === 'notify_organiser')).toMatchObject({ notice: 'no_reply' });
  });
  it('the organiser answers a question the agent could not: waiting with a window', () => {
    const b0 = bookingIn('needs_info');
    const t = at(b0, 10);
    const ap = approvalFor(b0, { action: 'venue_message', details: { placeId: b0.details.placeId, kind: 'answer', text: 'A birthday' } }, t);
    const b = ok(next(b0, { type: 'organiser_answer', approval: ap, text: 'A birthday' }, t));
    expect(b.state).toBe('waiting');
    expect(live(b)).toBe(true);
    expect(fire(b, 'final_window').booking.state).toBe('no_reply');
  });
  it('the desk hands a reading back: waiting with a window', () => {
    const b0 = bookingIn('human_review');
    const b = ok(next(b0, { type: 'desk_resume' }, at(b0, 20)));
    expect(b.state).toBe('waiting');
    expect(live(b)).toBe(true);
    expect(fire(b, 'final_window').booking.state).toBe('no_reply');
  });
  it('the window never runs past the hard stop', () => {
    const b0 = sent(sending(approved(fresh('2026-12-04T14:30'), NOON)));
    const t = eat('2026-12-04T12:05');
    const b = ok(next(b0, reply('NEEDS_INFO', { asks: ['name'] }), t));
    expect(new Date(timerOf(b, 'final_window').dueAt).getTime()).toBeLessThanOrEqual(new Date(timerOf(b, 'hard_stop').dueAt).getTime());
  });
});

describe('fix1 finding 2: every outbound message is retried and failure is told', () => {
  it('a cancel that fails temporarily is retried 10 s, 60 s, 5 min under the same key, then the organiser is told the venue was not', () => {
    const first = cancelled();
    const key = first.key;
    let { b, t } = first;
    expect(b.venueNotTold).toBe(true);
    for (const delay of [10_000, 60_000, 5 * 60_000]) {
      const r = next(b, { type: 'send_failed_temp', key }, t);
      expect(r.outcome).toBe('stayed');
      b = r.booking;
      const timer = timerOf(b, 'send_retry');
      expect(new Date(timer.dueAt).getTime() - t.getTime()).toBe(delay);
      t = new Date(timer.dueAt);
      const f = next(b, { type: 'timer_fired', timerId: timer.id }, t);
      const again = sends(f)[0]!;
      expect(again).toMatchObject({ key, step: 'cancel', retry: true });
      b = f.booking;
    }
    const last = next(b, { type: 'send_failed_temp', key }, t);
    expect(last.booking.state).toBe('cancelled_by_user');
    expect(last.actions.find((a) => a.type === 'notify_organiser')).toMatchObject({ notice: 'venue_not_told', options: expect.arrayContaining(['call_yourself']) });
    expect(has(last, 'offer_self_route')).toBe(true);
    expect(last.booking.venueNotTold).toBe(true);
  });
  it('a cancel that fails for good tells the organiser at once and flags the venue', () => {
    const { b, key, t } = cancelled();
    const r = next(b, { type: 'send_failed_perm', key, reason: 'number not on WhatsApp' }, t);
    expect(r.outcome).toBe('stayed');
    expect(r.actions.map((a) => a.type)).toEqual(expect.arrayContaining(['flag_venue_ops', 'offer_self_route', 'notify_organiser']));
    expect(r.booking.venueNotTold).toBe(true);
  });
  it('a cancel that is delivered clears the "venue not told" flag', () => {
    const { b, key, t } = cancelled();
    const r = next(b, { type: 'message_status', key, status: 'delivered' }, t);
    expect(r.booking.venueNotTold).toBe(false);
    expect(r.booking.pendingSends).toEqual([]);
  });
  it('a failed counter acceptance tells the organiser and the desk (it is no longer dropped)', () => {
    const { b, key, t } = counterAccepted();
    const r = next(b, { type: 'send_failed_perm', key, reason: 'blocked' }, t);
    expect(r.actions.find((a) => a.type === 'notify_organiser')).toMatchObject({ notice: 'send_failed' });
    const st = next(b, { type: 'message_status', key, status: 'failed' }, t);
    expect(has(st, 'notify_organiser')).toBe(true);
    expect(has(st, 'hand_to_desk')).toBe(true);
    expect(st.booking.confirmed).toBeNull();
  });
  it('a failed follow-up is retried under its key', () => {
    const b0 = bookingIn('followed_up');
    const key = b0.pendingSends.find((p) => p.action.step === 'followup')!.action.key;
    const r = next(b0, { type: 'send_failed_temp', key }, at(b0, 31));
    expect(r.booking.timers.some((x) => x.kind === 'send_retry' && x.key === key)).toBe(true);
  });
  it('a failure for an unknown key is ignored', () => {
    expect(next(bookingIn('confirmed'), { type: 'send_failed_temp', key: 'nope' }, NOON).outcome).toBe('ignored');
  });
  it('a change that fails for good tells the organiser', () => {
    const b = bookingIn('confirmed');
    const t = at(b, 60);
    const ap = approvalFor(b, { action: 'booking_change', details: { placeId: b.details.placeId, slot: b.details.slot, partySize: 10 } }, t);
    const r = next(b, { type: 'change', approval: ap, partySize: 10 }, t);
    const key = sends(r)[0]!.key;
    const f = next(r.booking, { type: 'send_failed_perm', key, reason: 'x' }, t);
    expect(has(f, 'notify_organiser')).toBe(true);
  });
  it('running late that fails for good tells the organiser', () => {
    const b = bookingIn('confirmed');
    const t = at(b, 60);
    const ap = approvalFor(b, { action: 'venue_message', details: { placeId: b.details.placeId, kind: 'running_late', minutes: 30 } }, t);
    const r = next(b, { type: 'running_late', approval: ap, minutes: 30 }, t);
    const f = next(r.booking, { type: 'send_failed_perm', key: sends(r)[0]!.key, reason: 'x' }, t);
    expect(has(f, 'notify_organiser')).toBe(true);
  });
  it('a closing note that fails for good tells the organiser', () => {
    const s0 = sent();
    const r = next(s0, { type: 'withdraw', reason: 'organiser' }, at(s0, 5));
    const f = next(r.booking, { type: 'send_failed_perm', key: sends(r)[0]!.key, reason: 'x' }, at(s0, 5));
    expect(has(f, 'notify_organiser')).toBe(true);
  });
});

describe('fix1 finding 3: an undelivered acceptance at the hard stop', () => {
  it('sends the closing note and hands it to the desk, not a silent expiry', () => {
    const { b } = counterAccepted();
    const r = fire(b, 'hard_stop');
    expect(r.booking.state).toBe('expired');
    expect(sends(r).map((x) => x.step)).toEqual(['closing']);
    expect(has(r, 'hand_to_desk')).toBe(true);
  });
  it('after a delivered acceptance the booking is confirmed, so the hard stop does nothing', () => {
    const { b, key, t } = counterAccepted();
    const c = ok(next(b, { type: 'message_status', key, status: 'delivered' }, t));
    expect(c.state).toBe('confirmed');
    expect(c.timers.some((x) => x.kind === 'hard_stop')).toBe(false);
  });
});

describe('fix1 finding 4: party size is measured from the size the organiser tapped', () => {
<<<<<<< HEAD
  it('6 to 7 is recorded and not sent; 8, 9 and 10 each need a tap (guests one by one cannot walk past 1)', () => {
=======
  it('6 to 7 is not sent; 8, 9 and 10 each need a tap (guests joining one at a time cannot walk past the rule)', () => {
>>>>>>> origin/main
    let b = bookingIn('confirmed');
    const kinds: string[] = [];
    for (const n of [7, 8, 9, 10]) {
      const r = next(b, { type: 'party_size_changed', partySize: n }, at(b, 20));
<<<<<<< HEAD
      expect(sends(r)).toEqual([]);
      kinds.push(notice(r) === 'change_needs_tap' ? 'tap' : 'recorded');
      b = r.booking;
    }
    expect(kinds).toEqual(['recorded', 'tap', 'tap', 'tap']);
    expect(b.confirmed!.partySize).toBe(7);
    expect(b.tappedPartySize).toBe(6);
=======
      kinds.push(sends(r).length ? 'sent' : r.actions.find((a) => a.type === 'notify_organiser') ? 'tap' : 'none');
      b = r.booking;
    }
    expect(kinds).toEqual(['none', 'tap', 'tap', 'tap']);
    expect(b.confirmed!.partySize).toBe(6);
>>>>>>> origin/main
  });
  it('after the organiser taps a change to 10, one more guest is measured from 10', () => {
    const b = bookingIn('confirmed');
    const t = at(b, 60);
    const ap = approvalFor(b, { action: 'booking_change', details: { placeId: b.details.placeId, slot: b.details.slot, partySize: 10 } }, t);
    const c = ok(next(b, { type: 'change', approval: ap, partySize: 10 }, t));
    expect(c.tappedPartySize).toBe(10);
  });
});

describe('fix1 finding 5: timers survive status webhooks', () => {
  it('a timer keeps its generation while the booking version grows, and the hard stop still fires after delivered and read', () => {
    const b0 = sent();
    const hs = timerOf(b0, 'hard_stop');
    const d = ok(next(b0, { type: 'message_status', key: b0.requestKey!, status: 'delivered' }, at(b0, 1)));
    const rd = ok(next(d, { type: 'message_status', key: d.requestKey!, status: 'read' }, at(b0, 2)));
    expect(rd.version).toBeGreaterThan(hs.expectedVersion);
    expect(timerOf(rd, 'hard_stop').expectedVersion).toBe(hs.expectedVersion);
    expect(hs.expectedVersion).toBe(Number(hs.id.split(':').pop()));
    expect(fire(rd, 'hard_stop').booking.state).toBe('expired');
    expect(fire(rd, 'final_window').booking.state).toBe('no_reply');
  });
  it('DESIGN tells part 3 not to compare expected_version with the state version', () => {
    const design = readFileSync(fileURLToPath(new URL('./DESIGN.md', import.meta.url)), 'utf8');
    expect(design).toContain('must not compare `expected_version` with `state_version`');
  });
});

describe('fix1 finding 7: the approval is checked against the booking attempt', () => {
  it('a booking made as attempt 4 is not sent when the caller says attempt 1', () => {
    const b = createBooking({ id: 'bk-4', planId: 'p', organiserId: 'user-org', attempt: 4, utcOffsetMinutes: EAT, details: fresh().details });
    const r = next(b, { type: 'approve', approval: approvalFor(b), ctx: ctxOk({ attempt: 1 }) }, NOON);
    expect(r.outcome).toBe('refused');
    expect(sends(r)).toEqual([]);
  });
});

describe('fix1 finding 9: a second unclear reply outside desk hours shows the words', () => {
  it('offers call-yourself with the quote when the desk is closed', () => {
    const b = bookingIn('clarifying');
    const closed = eat('2026-12-07T10:00'); // Monday: desk closed in the pilot
    const r = next(b, reply('UNCLEAR', { confidence: 0.3 }), closed, PILOT_RULES);
    expect(r.booking.state).toBe('human_review');
    const n = r.actions.find((a) => a.type === 'notify_organiser') as Extract<Action, { type: 'notify_organiser' }>;
    expect(n.notice).toBe('clarify_unanswered');
    expect(n.options).toContain('call_yourself');
    expect(n.quoteMessageId).toBeTruthy();
  });
});

describe('fix1 finding 10: a cancel the venue was not told of says so', () => {
  it('a booking confirmed more than 24 hours ago: the cancel goes as the approved closed template (fix2, r2 finding 9)', () => {
    const b = bookingIn('confirmed');
    const c = b.confirmed!;
<<<<<<< HEAD
    const t = new Date(new Date(b.lastVenueReplyAt!).getTime() + 30 * 60 * 60_000);
    const ap = approvalFor(b, { action: 'booking_cancel', details: { placeId: b.details.placeId, slot: c.slot, partySize: c.partySize } }, t);
    const r = next(b, { type: 'cancel', approval: ap }, t);
=======
    const t = at(b, 30);
    const old = { ...b, lastVenueReplyAt: new Date(t.getTime() - 30 * 60 * 60_000).toISOString() };
    const ap = approvalFor(b, { action: 'booking_cancel', details: { placeId: b.details.placeId, slot: c.slot, partySize: c.partySize } }, t);
    const r = next(old, { type: 'cancel', approval: ap }, t);
>>>>>>> origin/main
    expect(sends(r)).toEqual([expect.objectContaining({ step: 'cancel', mode: 'template', template: 'venue_booking_closed' })]);
    expect(r.booking.venueNotTold).toBe(true); // until it is delivered
    expect(r.booking.closedToVenue).toBe(true);
  });
  it('after STOP, a cancel cannot be sent: the organiser is told, and "I told them" clears the flag', () => {
    const b0 = bookingIn('confirmed');
    const b = ok(next(b0, reply('STOP', { confidence: 1 }), at(b0, 5)));
    const c = b.confirmed!;
    const t = at(b0, 10);
    const ap = approvalFor(b, { action: 'booking_cancel', details: { placeId: b.details.placeId, slot: c.slot, partySize: c.partySize } }, t);
    const r = next(b, { type: 'cancel', approval: ap }, t);
    expect(sends(r)).toEqual([]);
    expect(r.actions.find((a) => a.type === 'notify_organiser')).toMatchObject({ notice: 'venue_not_told' });
    const told = next(r.booking, { type: 'organiser_told_venue' }, t);
    expect(told.outcome).toBe('stayed');
    expect(told.booking.venueNotTold).toBe(false);
    expect(next(told.booking, { type: 'organiser_told_venue' }, t).outcome).toBe('ignored');
  });
});

// ---------- review round 2 fixes (p10b29 fix2, the last fix part) ----------

function changeTo(b: Booking, t: Date, over: { partySize?: number; slot?: string }): StepResult {
  const c = b.confirmed!;
  const slot = over.slot ?? c.slot;
  const partySize = over.partySize ?? c.partySize;
  const ap = approvalFor(b, { action: 'booking_change', details: { placeId: b.details.placeId, slot, partySize } }, t);
  return next(b, { type: 'change', approval: ap, ...over }, t);
}
function runningLate(b: Booking, t: Date): StepResult {
  const ap = approvalFor(b, { action: 'venue_message', details: { placeId: b.details.placeId, kind: 'running_late', minutes: 30 } }, t);
  return next(b, { type: 'running_late', approval: ap, minutes: 30 }, t);
}
const notice = (r: StepResult) => (r.actions.find((a) => a.type === 'notify_organiser') as Extract<Action, { type: 'notify_organiser' }> | undefined)?.notice;

describe('r2 finding 1 (F1): after confirmation a venue reply answers the open message only', () => {
<<<<<<< HEAD
  it('a size change of 1 with a change open is not recorded: the organiser is told an ask is open', () => {
    const b = bookingIn('confirmed');
    const t = at(b, 30);
    const ch = ok(changeTo(b, t, { partySize: 10 }));
    const r = next(ch, { type: 'party_size_changed', partySize: 7 }, new Date(t.getTime() + ms(2)));
    expect(notice(r)).toBe('ask_open');
    expect(r.booking.confirmed!.partySize).toBe(6);
    expect(sends(r)).toEqual([]);
=======
  it('a no to a tapped size change keeps the table at 6', () => {
    const b = bookingIn('confirmed');
    const t = at(b, 30);
    const s8 = ok(changeTo(b, t, { partySize: 8 }));
    expect(s8.openAsk).toMatchObject({ kind: 'change', partySize: 8 });
    const no = next(s8, reply('NO'), new Date(t.getTime() + ms(5)));
    expect(no.booking.state).toBe('confirmed');
    expect(no.booking.confirmed!.partySize).toBe(6);
    expect(no.booking.tappedPartySize).toBe(6);
    expect(no.booking.openAsk).toBeNull();
    expect(has(no, 'replan')).toBe(false);
>>>>>>> origin/main
  });

  it('a no to a running-late note keeps the table, tells the organiser with the quote and the desk', () => {
    const b = bookingIn('confirmed');
    const t = at(b, 30);
    const late = ok(runningLate(b, t));
    const no = next(late, reply('NO', { confidence: 0.55 }), new Date(t.getTime() + ms(3)));
    expect(no.booking.state).toBe('confirmed');
    expect(no.actions.find((a) => a.type === 'notify_organiser')).toMatchObject({ notice: 'late_refused', options: ['call_yourself'], quoteMessageId: expect.any(String) });
    expect(has(no, 'hand_to_desk')).toBe(true);
  });

  it('a low-confidence no with nothing open keeps the table and goes to the desk; a sure one cancels', () => {
    const b = bookingIn('confirmed');
    const unsure = next(b, reply('NO', { confidence: 0.55 }), at(b, 30));
    expect(unsure.booking.state).toBe('confirmed');
    expect(has(unsure, 'hand_to_desk')).toBe(true);
    expect(has(unsure, 'replan')).toBe(false);
    expect(next(b, reply('NO', { confidence: 0.55, button: true }), at(b, 30)).booking.state).toBe('cancelled_by_venue');
    expect(next(b, reply('NO', { confidence: 0.95 }), at(b, 30)).booking.state).toBe('cancelled_by_venue');
  });

  it('a second change while one is open is refused, with no send', () => {
    const b = bookingIn('confirmed');
    const t = at(b, 60);
    const first = ok(changeTo(b, t, { partySize: 10 }));
    const second = changeTo(first, new Date(t.getTime() + ms(5)), { slot: eat('2026-12-04T21:00').toISOString() });
    expect(second.outcome).toBe('refused');
    expect(second.reason).toBe('change_already_open');
    expect(sends(second)).toEqual([]);
  });

  it('a change the venue never answered is not applied by a later yes to something else', () => {
    const b = bookingIn('confirmed');
    const t = at(b, 60);
    const nine = eat('2026-12-04T21:00').toISOString();
    const ch = ok(changeTo(b, t, { slot: nine }));
    const closed = fire(ch, 'ask_window');
    expect(closed.booking.openAsk).toBeNull();
    expect(notice(closed)).toBe('change_unanswered');
    const late = ok(runningLate(closed.booking, new Date(t.getTime() + ms(50))));
    const okReply = next(late, reply('YES'), new Date(t.getTime() + ms(55)));
    expect(okReply.booking.confirmed!.slot).toBe(b.confirmed!.slot);
    const after = next(closed.booking, reply('YES'), new Date(t.getTime() + ms(60)));
    expect(after.booking.confirmed!.slot).toBe(b.confirmed!.slot);
    expect(notice(after)).toBe('reply_noted');
  });

  it('6, tap for 9, venue says no, then 11 needs a tap (the refused tap does not count)', () => {
    const b = bookingIn('confirmed');
    const t = at(b, 60);
    const ch = ok(changeTo(b, t, { partySize: 9 }));
    expect(ch.tappedPartySize).toBe(9);
    const no = ok(next(ch, reply('NO'), new Date(t.getTime() + ms(5))));
    expect(no.state).toBe('confirmed');
    expect(no.tappedPartySize).toBe(6);
    expect(no.confirmed!.partySize).toBe(6);
    const eleven = next(no, { type: 'party_size_changed', partySize: 11 }, new Date(t.getTime() + ms(10)));
    expect(sends(eleven)).toEqual([]);
    expect(notice(eleven)).toBe('change_needs_tap');
    expect(eleven.booking.confirmed!.partySize).toBe(6);
  });

<<<<<<< HEAD
=======
  it('a size change that fails for good puts the tapped size back', () => {
    const b = bookingIn('confirmed');
    const t = at(b, 30);
    const r = changeTo(b, t, { partySize: 8 });
    const f = next(r.booking, { type: 'send_failed_perm', key: sends(r)[0]!.key, reason: 'blocked' }, t);
    expect(f.booking.confirmed!.partySize).toBe(6);
    expect(f.booking.tappedPartySize).toBe(6);
    expect(f.booking.openAsk).toBeNull();
    expect(f.booking.timers.some((x) => x.kind === 'ask_window')).toBe(false);
  });

>>>>>>> origin/main
  it('a change that fails for good puts the tapped size back and closes the ask', () => {
    const b = bookingIn('confirmed');
    const t = at(b, 60);
    const r = changeTo(b, t, { partySize: 10 });
    const f = next(r.booking, { type: 'message_status', key: sends(r)[0]!.key, status: 'failed' }, t);
    expect(f.booking.tappedPartySize).toBe(6);
    expect(f.booking.openAsk).toBeNull();
  });

  it('a size of 0 or over 40 is refused', () => {
    const b = bookingIn('confirmed');
    expect(next(b, { type: 'party_size_changed', partySize: 0 }, at(b, 30)).outcome).toBe('refused');
    expect(next(b, { type: 'party_size_changed', partySize: 41 }, at(b, 30)).outcome).toBe('refused');
  });
});

describe('r2 finding 2 (F2): the venue\'s latest word replaces the open offer', () => {
  const NINE = eat('2026-12-04T21:00').toISOString();
  const acceptFor = (b: Booking, slot: string, t: Date) =>
    next(b, { type: 'accept_counter', approval: approvalFor(b, { action: 'counter_accept', details: { placeId: b.details.placeId, slot, partySize: 6, tableName: 'Amani' } }, t) }, t);

  it('offer 20:45 then 21:00: a tap for 20:45 is refused, a tap for 21:00 confirms 21:00', () => {
    const b0 = bookingIn('counter_offered');
    const t = at(b0, 5);
    const r = next(b0, reply('OTHER_TIME', { offer: { slot: NINE } }), t);
    expect(r.booking.counter!.slot).toBe(NINE);
    expect(notice(r)).toBe('counter_offer');
    expect(r.booking.timers.filter((x) => x.kind === 'counter_expiry')).toHaveLength(1);
    const old = acceptFor(r.booking, OFFER, new Date(t.getTime() + ms(1)));
    expect(old.outcome).toBe('refused');
    expect(old.reason).toBe('details_mismatch');
    const acc = ok(acceptFor(r.booking, NINE, new Date(t.getTime() + ms(1))));
    const c = ok(next(acc, { type: 'message_status', key: acc.counter!.acceptKey!, status: 'delivered' }, new Date(t.getTime() + ms(2))));
    expect(c.state).toBe('confirmed');
    expect(c.confirmed!.slot).toBe(NINE);
  });

  it('a late delivered status for the acceptance of the old offer confirms nothing', () => {
    const { b, key, t } = counterAccepted();
    const r = ok(next(b, reply('OTHER_TIME', { offer: { slot: NINE } }), new Date(t.getTime() + ms(1))));
    expect(r.counter!.acceptKey).toBeNull();
    expect(r.pendingSends.some((p) => p.action.key === key)).toBe(false);
    const d = next(r, { type: 'message_status', key, status: 'delivered' }, new Date(t.getTime() + ms(2)));
    expect(d.booking.state).toBe('counter_offered');
    expect(d.booking.confirmed).toBeNull();
  });

  it('a deposit of 5,000 then 3,000 stores 3,000 and shows it again; after "I\'ve paid" the desk is told', () => {
    const b0 = sent();
    const d = ok(next(b0, reply('DEPOSIT', { deposit: { amountMinor: 500_000, currency: 'KES' } }), at(b0, 3)));
    const r = next(d, reply('DEPOSIT', { deposit: { amountMinor: 300_000, currency: 'KES' } }), at(b0, 5));
    expect(r.booking.deposit).toMatchObject({ amountMinor: 300_000, paidByUser: false });
    expect(notice(r)).toBe('deposit_asked');
    const paid = ok(next(d, { type: 'deposit_paid' }, at(b0, 4)));
    const r2 = next(paid, reply('DEPOSIT', { deposit: { amountMinor: 300_000, currency: 'KES' } }), at(b0, 5));
    expect(r2.booking.deposit).toMatchObject({ amountMinor: 300_000, paidByUser: true });
    expect(has(r2, 'hand_to_desk')).toBe(true);
  });

  it('a deposit ask with no amount stores null, not 0', () => {
    const b0 = sent();
    const d = ok(next(b0, reply('DEPOSIT'), at(b0, 3)));
    expect(d.deposit!.amountMinor).toBeNull();
  });
});

describe('r2 findings 5 to 8 (F4): counter acceptance and human_review exits', () => {
  it('finding 5: a failed acceptance opens the offer again; a new tap works and the expiry sends the release note', () => {
    const { b, key, t } = counterAccepted();
    const f = next(b, { type: 'send_failed_perm', key, reason: 'blocked' }, t);
    expect(f.booking.counter!.acceptKey).toBeNull();
    expect(has(f, 'hand_to_desk')).toBe(true);
    const exp = timerOf(f.booking, 'counter_expiry');
    expect(new Date(exp.dueAt).getTime()).toBeGreaterThanOrEqual(t.getTime() + ms(5));
    const again = next(f.booking, { type: 'accept_counter', approval: approvalFor(f.booking, { action: 'counter_accept', details: { placeId: b.details.placeId, slot: OFFER, partySize: 6, tableName: 'Amani' } }, t) }, t);
    expect(sends(again).map((s) => s.step)).toEqual(['counter_accept']);
    const released = fire(f.booking, 'counter_expiry');
    expect(released.booking.state).toBe('no_reply');
    expect(sends(released).map((s) => s.step)).toEqual(['counter_release']);
  });

  it('finding 6: a clear yes after the acceptance confirms even if the delivered status was lost; other replies go to the desk', () => {
    const { b, t } = counterAccepted();
    const yes = next(b, reply('YES'), new Date(t.getTime() + ms(2)));
    expect(yes.booking.state).toBe('confirmed');
    expect(yes.booking.confirmed!.slot).toBe(OFFER);
    const unsure = next(b, reply('UNCLEAR', { confidence: 0.3 }), new Date(t.getTime() + ms(2)));
    expect(unsure.booking.state).toBe('counter_offered');
    expect(has(unsure, 'hand_to_desk')).toBe(true);
  });

  it('finding 7: a tap after the hold ended is refused; a past-time offer is unclear; a hard stop with an open offer releases it', () => {
    const b = bookingIn('counter_offered');
    const lateTap = new Date(new Date(b.counter!.expiresAt).getTime() + ms(30));
    const r = next(b, { type: 'accept_counter', approval: approvalFor(b, { action: 'counter_accept', details: { placeId: b.details.placeId, slot: OFFER, partySize: 6, tableName: 'Amani' } }, lateTap) }, lateTap);
    expect(r.outcome).toBe('refused');
    expect(r.reason).toBe('counter_hold_ended');
    const s0 = sent();
    const past = next(s0, reply('OTHER_TIME', { offer: { slot: eat('2026-12-04T11:00').toISOString() } }), at(s0, 3));
    expect(past.booking.state).toBe('clarifying');
    const hs = fire(b, 'hard_stop');
    expect(hs.booking.state).toBe('expired');
    expect(sends(hs).map((s) => s.step)).toEqual(['counter_release']);
  });

  it('finding 8: "they said yes" is allowed from human_review', () => {
    const r = next(bookingIn('human_review'), { type: 'user_reported_confirmed' }, at(sent(), 20));
    expect(r.booking.state).toBe('confirmed');
    expect(r.booking.confirmed!.by).toBe('user_reported');
  });
});

describe('r2 findings 10, 11 and 15 (F4)', () => {
  it('finding 10: a send blocked inside the machine is logged as a refusal', () => {
<<<<<<< HEAD
    const b = { ...bookingIn('confirmed'), messagesSent: 6 };
    const r = changeTo(b, at(sent(), 30), { partySize: 10 });
=======
    const c = CASES.T50!('confirmed');
    const r = next({ ...c.booking, messagesSent: 6 }, c.event, c.now);
>>>>>>> origin/main
    expect(sends(r)).toEqual([]);
    expect(r.actions).toContainEqual(expect.objectContaining({ type: 'log_refusal', reason: expect.stringMatching(/^message_budget/) }));
  });

  it('finding 11: a booking that ends after "I\'ve paid" tells the organiser to ask the venue for it, and the desk', () => {
    const paid = ok(next(bookingIn('deposit_info'), { type: 'deposit_paid' }, at(sent(), 10)));
    const w = next(paid, { type: 'withdraw', reason: 'organiser' }, at(sent(), 11));
    expect(w.booking.state).toBe('withdrawn');
    expect(w.actions).toContainEqual(expect.objectContaining({ type: 'notify_organiser', notice: 'deposit_paid_directly' }));
    expect(has(w, 'hand_to_desk')).toBe(true);
    const no = next(paid, reply('NO'), at(sent(), 11));
    expect(no.actions).toContainEqual(expect.objectContaining({ type: 'notify_organiser', notice: 'deposit_paid_directly' }));
  });

  it('finding 15: a failed status for the request after the follow-up is send_failed, not no reply', () => {
    const b = bookingIn('followed_up');
    const r = next(b, { type: 'message_status', key: b.requestKey!, status: 'failed' }, at(b, 32));
    expect(r.booking.state).toBe('send_failed');
  });

  it('finding 15: a venue yes after an expiry with no closing note goes to the desk', () => {
    const b0 = sent();
    const replied = ok(next(b0, reply('DEPOSIT', { deposit: { amountMinor: 100_000, currency: 'KES' } }), at(b0, 3)));
    const exp = ok(fire(replied, 'hard_stop'));
    expect(exp.closedToVenue).toBe(false);
    const r = next(exp, reply('YES'), new Date(new Date(exp.details.slot).getTime() - ms(60)));
    expect(has(r, 'hand_to_desk')).toBe(true);
  });
});

// ---------- handed_off, held and released (plan/03 8.2, added from plan/12) ----------

describe('a self route: handed_off', () => {
  const tap = (b = fresh(), now = NOON, others: SendContext['others'] = []) => next(b, { type: 'self_route_tapped', route: 'call_self', others }, now);

  it('the tap sends nothing, records the route and starts K12 at 45 minutes', () => {
    const r = tap();
    expect(r.booking.state).toBe('handed_off');
    expect(r.booking.route).toBe('call_self');
    expect(sends(r)).toEqual([]);
    expect(timerOf(r.booking, 'self_check').dueAt).toBe(new Date(NOON.getTime() + ms(45)).toISOString());
    expect(r.booking.timers).toHaveLength(1); // no hard stop: no timer moves a handed_off booking back
  });

  it('K12: the first check pushes and schedules the second 2 hours later; the second is the last', () => {
    const b = ok(tap());
    const r1 = fire(b, 'self_check');
    expect(r1.booking.state).toBe('handed_off');
    expect(r1.actions).toContainEqual({ type: 'notify_organiser', notice: 'self_check', options: ['call_yourself'] });
    expect(timerOf(r1.booking, 'self_check').dueAt).toBe(eat('2026-12-04T14:45').toISOString());
    const r2 = fire(r1.booking, 'self_check');
    expect(r2.booking.state).toBe('handed_off');
    expect(r2.booking.timers).toEqual([]);
    expect(r2.booking.selfChecks).toBe(2);
  });

  it('K12: the second check is 3 hours before the table when that is sooner', () => {
    const b = ok(tap(fresh(), eat('2026-12-04T15:00'))); // first check 15:45; 2 hours later is 17:45; 3 hours before is 17:00
    const r1 = fire(b, 'self_check');
    expect(timerOf(r1.booking, 'self_check').dueAt).toBe(eat('2026-12-04T17:00').toISOString());
  });

  it('K12: no check when it would fall inside 2 hours of the table, and no second one that is not later', () => {
    expect(ok(tap(fresh(), eat('2026-12-04T17:30'))).timers).toEqual([]); // 18:15 is inside 2 hours
    const b = ok(tap(fresh(), eat('2026-12-04T16:30'))); // first 17:15; 3 hours before the table is 17:00, not later
    expect(fire(b, 'self_check').booking.timers).toEqual([]);
  });

  it('the tap is refused while another attempt of the Plan is open', () => {
    const b = fresh();
    const r = tap(b, NOON, [{ bookingId: 'bk-other', kind: 'request', state: 'waiting' }]);
    expect(r.outcome).toBe('refused');
    expect(r.reason).toBe('another_attempt_active');
    expect(r.booking).toBe(b);
  });

  it('Yes confirms as user_reported; Another time confirms at the time typed', () => {
    const b = ok(tap());
    const yes = next(b, { type: 'self_answer', answer: 'yes' }, at(b, 50));
    expect(yes.booking.confirmed).toMatchObject({ by: 'user_reported', slot: b.details.slot, partySize: 6 });
    const other = next(b, { type: 'self_answer', answer: 'another_time', slot: OFFER }, at(b, 50));
    expect(other.booking.confirmed).toMatchObject({ by: 'user_reported', slot: OFFER });
    expect(timerOf(other.booking, 'complete').dueAt).toBe(new Date(new Date(OFFER).getTime() + LIMITS.completeAfterMs).toISOString());
    expect(next(b, { type: 'self_answer', answer: 'another_time' }, at(b, 50)).outcome).toBe('refused');
    expect(next(b, { type: 'self_answer', answer: 'another_time', slot: NOON.toISOString() }, at(b, 50)).outcome).toBe('refused');
  });

  it('No re-plans; Wrong number also flags the place; Still waiting keeps K12', () => {
    const b = ok(tap());
    const no = next(b, { type: 'self_answer', answer: 'no' }, at(b, 50));
    expect(no.booking.state).toBe('declined');
    expect(has(no, 'replan')).toBe(true);
    expect(has(no, 'flag_venue_ops')).toBe(false);
    expect(no.booking.timers).toEqual([]);
    const wrong = next(b, { type: 'self_answer', answer: 'wrong_number' }, at(b, 50));
    expect(wrong.booking.state).toBe('declined');
    expect(has(wrong, 'flag_venue_ops')).toBe(true);
    const still = next(b, { type: 'self_answer', answer: 'still_waiting' }, at(b, 50));
    expect(still.booking.state).toBe('handed_off');
    expect(still.booking.timers).toEqual(b.timers);
  });

  it('withdraw tells the organiser to tell the venue; nothing is sent', () => {
    const r = next(ok(tap()), { type: 'withdraw', reason: 'plan_moved_on' }, at(sent(), 30));
    expect(r.booking.state).toBe('withdrawn');
    expect(sends(r)).toEqual([]);
    expect(r.actions).toContainEqual({ type: 'notify_organiser', notice: 'tell_venue_yourself', options: ['message_yourself', 'call_yourself'] });
  });

  it('after "They said yes" on a self route, a cancel sends nothing to the venue: the organiser tells them', () => {
    const b = ok(next(ok(tap()), { type: 'self_answer', answer: 'yes' }, at(sent(), 50)));
    const c = b.confirmed!;
    const t = at(sent(), 60);
    const ap = approvalFor(b, { action: 'booking_cancel', details: { placeId: b.details.placeId, slot: c.slot, partySize: c.partySize } }, t);
    const r = next(b, { type: 'cancel', approval: ap }, t);
    expect(r.booking.state).toBe('cancelled_by_user');
    expect(sends(r)).toEqual([]);
    expect(r.booking.venueNotTold).toBe(true);
    expect(r.actions).toContainEqual({ type: 'offer_self_route', routes: ['call_self'], reason: "self route: cancel is the organiser's to send" });
    expect(has(r, 'log_refusal')).toBe(true);
  });

  it('a venue reply, an approve and a hold confirm are refused in handed_off', () => {
    const b = ok(tap());
    for (const e of ['venue_reply', 'approve', 'hold_confirm', 'user_reported_confirmed', 'cancel'] as EventType[]) expect(isAllowed('handed_off', e), e).toBe(false);
    expect(next(b, reply('STOP'), at(b, 5)).outcome).toBe('refused');
  });
});

describe('a hold: the tap and 8.1 row 4', () => {
  it('a hold goes out under hold_send as the hold template, with both standing approvals kept', () => {
    const b = asHold(() => fresh());
    const taps = holdTaps(b);
    const r = next(b, { type: 'approve', ...taps, ctx: ctxOk() }, NOON);
    expect(r.booking.state).toBe('approved');
    expect(sends(r)).toEqual([expect.objectContaining({ step: 'request', coveredBy: 'hold_send', approvalId: taps.approval.id, template: 'venue_hold_request' })]);
    expect(r.booking.hold).toMatchObject({ confirmApprovalId: taps.standing.confirm.id, releaseApprovalId: taps.standing.release.id, confirmKey: null });
  });

  it('a request tap does not send a hold, and a hold tap does not send a request', () => {
    const h = asHold(() => fresh());
    const taps = holdTaps(h);
    expect(next(h, { type: 'approve', ...taps, approval: approvalFor(h), ctx: ctxOk() }, NOON).reason).toBe('wrong_action');
    // The sheet showed another confirm-by time.
    const other = approvalFor(h, { action: 'hold_send', details: { ...holdApprovalDetails(h), confirmBy: eat('2026-12-04T16:00').toISOString() } });
    expect(next(h, { type: 'approve', ...taps, approval: other, ctx: ctxOk() }, NOON).reason).toBe('details_mismatch');
    const req = fresh();
    expect(next(req, { type: 'approve', approval: approvalFor(req, { action: 'hold_send', details: holdApprovalDetails(req) }), ctx: ctxOk() }, NOON).reason).toBe('wrong_action');
  });

  it('a hold with a standing approval missing, for another time or for another count is refused, with no send', () => {
    const b = asHold(() => fresh());
    const taps = holdTaps(b);
    const cases: [string, typeof taps.standing | undefined][] = [
      ['standing_hold_confirm: no_approval', undefined],
      ['standing_hold_release: no_approval', { ...taps.standing, release: null as never }],
      ['standing_hold_confirm: details_mismatch', { ...taps.standing, confirm: { ...taps.standing.confirm, details: { ...taps.standing.confirm.details, slot: OFFER } } }],
      ['standing_hold_confirm: details_mismatch', { ...taps.standing, confirm: { ...taps.standing.confirm, details: { ...taps.standing.confirm.details, partySize: 9 } } }],
      ['standing_hold_release: wrong_action', { ...taps.standing, release: { ...taps.standing.release, action: 'hold_confirm' } }],
      ['standing_hold_release: wrong_user', { ...taps.standing, release: { ...taps.standing.release, userId: 'user-other' } }],
      ['standing_hold_confirm: wrong_target', { ...taps.standing, confirm: { ...taps.standing.confirm, targetId: 'bk-2' } }],
    ];
    for (const [reason, standing] of cases) {
      const r = next(b, { type: 'approve', approval: taps.approval, ctx: ctxOk(), ...(standing ? { standing } : {}) }, NOON);
      expect(r.outcome, reason).toBe('refused');
      expect(r.reason).toBe(reason);
      expect(sends(r)).toEqual([]);
      expect(r.booking).toBe(b);
    }
  });

  it('no hold is offered when K7 is outside the sending window, inside 2 hours of the table or already past', () => {
    const tryAt = (confirmBy: string, now = NOON, cfg = undefined as Parameters<typeof next>[3]) => {
      const b = createBooking({ ...fresh(), id: 'bk-k7', hold: { confirmBy: eat(confirmBy).toISOString() } });
      return next(b, { type: 'approve', ...holdTaps(b, now), ctx: ctxOk() }, now, cfg);
    };
    expect(tryAt('2026-12-04T15:20').outcome).toBe('moved');
    expect(tryAt('2026-12-04T18:00').outcome).toBe('moved'); // exactly 2 hours before the table
    const close = tryAt('2026-12-04T18:01');
    expect(close.reason).toBe('hold_not_offered');
    expect(close.actions).toContainEqual({ type: 'offer_self_route', routes: ['self_whatsapp', 'call_self'], reason: 'hold_not_offered' });
    expect(tryAt('2026-12-04T11:59').reason).toBe('hold_not_offered'); // K7 before the message goes out
    expect(tryAt('2026-12-04T12:00').reason).toBe('hold_not_offered');
    // A table on Saturday at 10:00am: K7 at 08:30 is before the window opens.
    const early = createBooking({ ...fresh('2026-12-05T10:00'), id: 'bk-early', hold: { confirmBy: eat('2026-12-05T07:30').toISOString() } });
    expect(next(early, { type: 'approve', ...holdTaps(early), ctx: ctxOk() }, NOON).reason).toBe('hold_not_offered');
    // Pilot: Wednesday is not a desk day, so a hold whose K7 is on Wednesday is not offered.
    const wed = createBooking({ ...fresh('2026-12-09T20:00'), id: 'bk-wed', hold: { confirmBy: eat('2026-12-09T15:20').toISOString() } });
    expect(next(wed, { type: 'approve', ...holdTaps(wed), ctx: ctxOk() }, NOON, PILOT_RULES).reason).toBe('hold_not_offered');
    expect(next(wed, { type: 'approve', ...holdTaps(wed), ctx: ctxOk() }, NOON).outcome).toBe('moved');
  });

  it('a queued hold is not offered when K7 comes before the 9:00am send', () => {
    const night = eat('2026-12-03T22:00');
    const b = createBooking({ ...fresh('2026-12-04T13:00'), id: 'bk-q', hold: { confirmBy: eat('2026-12-04T09:00').toISOString() } });
    expect(next(b, { type: 'approve', ...holdTaps(b, night), ctx: ctxOk() }, night).reason).toBe('hold_not_offered');
    const later = createBooking({ ...fresh('2026-12-04T13:00'), id: 'bk-q2', hold: { confirmBy: eat('2026-12-04T10:30').toISOString() } });
    expect(timerOf(ok(next(later, { type: 'approve', ...holdTaps(later, night), ctx: ctxOk() }, night)), 'queued_send')).toBeTruthy();
  });

  it('a second hold for the Plan, or a hold beside an open request, is refused (GD-5)', () => {
    const b = asHold(() => fresh());
    const one = next(b, { type: 'approve', ...holdTaps(b), ctx: ctxOk({ others: [{ bookingId: 'bk-x', kind: 'hold', state: 'held' }] }) }, NOON);
    expect(one.reason).toBe('another_hold_active');
    const two = next(b, { type: 'approve', ...holdTaps(b), ctx: ctxOk({ others: [{ bookingId: 'bk-x', kind: 'request', state: 'confirmed' }] }) }, NOON);
    expect(two.reason).toBe('another_attempt_active'); // the swap exception is for a request, not a hold
    const freed = next(b, { type: 'approve', ...holdTaps(b), ctx: ctxOk({ others: [{ bookingId: 'bk-x', kind: 'hold', state: 'released' }] }) }, NOON);
    expect(freed.outcome).toBe('moved');
  });

  it('createBooking refuses a hold with no readable confirm-by time', () => {
    expect(() => createBooking({ ...fresh(), hold: { confirmBy: 'soon' } })).toThrow(/confirm-by/);
  });
});

describe('a hold: held, the lock, K7 and release', () => {
  const LOCK = eat('2026-12-04T14:00');

  it('the venue\'s yes holds the table: every timer stops, the hard stop too, and only K7 is armed', () => {
    const b = asHold(() => sent());
    const r = next(b, reply('YES'), at(b, 3));
    expect(r.booking.state).toBe('held');
    expect(r.booking.confirmed).toBeNull();
    expect(r.booking.timers.map((t) => t.kind)).toEqual(['hold_confirm_by']);
    expect(timerOf(r.booking, 'hold_confirm_by').dueAt).toBe(K7.toISOString());
    expect(r.actions).toContainEqual({ type: 'notify_organiser', notice: 'held', options: [], at: K7.toISOString() });
    expect(r.actions.filter((a) => a.type === 'cancel_timer').map((a) => a.kind)).toContain('hard_stop');
  });

  it('a hold attempt the venue never answers ends no_reply at K11 and expired at the hard stop, like a request', () => {
    const b = asHold(() => sent());
    expect(fire(b, 'final_window').booking.state).toBe('no_reply');
    expect(fire(asHold(() => approved()), 'hard_stop').booking.state).toBe('expired');
  });

  it('a yes with a deposit ask first, and a yes read by the desk, also hold', () => {
    const d = asHold(() => bookingIn('deposit_info'));
    expect(next(d, reply('YES'), at(d, 9)).booking.state).toBe('held');
    const h = asHold(() => bookingIn('human_review'));
    const r = next(h, { type: 'desk_confirm' }, at(h, 9));
    expect(r.booking.state).toBe('held');
    expect(r.booking.confirmed).toBeNull();
  });

  it('"they said yes" is refused on a hold attempt', () => {
    const b = asHold(() => sent());
    const r = next(b, { type: 'user_reported_confirmed' }, at(b, 9));
    expect(r.outcome).toBe('refused');
    expect(r.booking).toBe(b);
  });

  it('the lock with the guards passed sends the confirm under the standing approval, at the sheet count; confirmed on delivery', () => {
    const h = bookingIn('held');
    const r = next(h, lockEvent(h, { partySize: 7 }), LOCK); // one more guest: never sent (plan/12 1.4)
    expect(r.booking.state).toBe('held');
    expect(sends(r)).toEqual([expect.objectContaining({ step: 'hold_confirm', coveredBy: 'hold_confirm', approvalId: h.hold!.confirmApprovalId, mode: 'freeform' })]);
    expect(r.actions.some((a) => a.type === 'notify_organiser' && a.notice === 'change_needs_tap')).toBe(false);
    expect(r.booking.hold).toMatchObject({ confirmKey: sends(r)[0]!.key, autoConfirmed: true });
    const d = next(r.booking, { type: 'message_status', key: sends(r)[0]!.key, status: 'delivered' }, new Date(LOCK.getTime() + ms(1)));
    expect(d.booking.state).toBe('confirmed');
    expect(d.booking.confirmed).toMatchObject({ by: 'venue', slot: h.details.slot, partySize: 6 });
    expect(d.booking.timers.map((t) => t.kind)).toEqual(['complete']); // K7 is cancelled
    expect(d.booking.pendingSends).toEqual([]);
  });

  it('a head count 2 or more away confirms at the sheet count and drafts the change for a tap', () => {
    const h = bookingIn('held');
    const r = next(h, lockEvent(h, { partySize: 9 }), LOCK);
    expect(sends(r)).toHaveLength(1);
    expect(r.actions).toContainEqual({ type: 'notify_organiser', notice: 'change_needs_tap', options: ['accept'] });
  });

  it('a failed guard sends nothing and pushes the organiser once; their tap then confirms, with a fresh tap behind it', () => {
    const h = bookingIn('held');
    for (const over of [{ organiserActive: false }, { peopleIn: 1 }]) {
      const r = next(h, lockEvent(h, over), LOCK);
      expect(r.outcome).toBe('stayed');
      expect(sends(r)).toEqual([]);
      expect(r.actions).toEqual([{ type: 'notify_organiser', notice: 'hold_confirm_needs_tap', options: ['accept'] }]);
      const again = next(r.booking, lockEvent(r.booking, over), new Date(LOCK.getTime() + ms(5)));
      expect(again.outcome).toBe('ignored');
      const tapped = next(r.booking, lockEvent(r.booking, { ...over, tapped: true }), new Date(LOCK.getTime() + ms(6)));
      expect(sends(tapped)).toHaveLength(1);
      expect(tapped.booking.hold!.autoConfirmed).toBe(false);
    }
  });

  it('the lock is refused after K7, for another time, and with any approval that is not the hold\'s own', () => {
    const h = bookingIn('held');
    const refused = (ev: BookingEvent, now = LOCK) => {
      const r = next(h, ev, now);
      expect(r.outcome).toBe('refused');
      expect(sends(r)).toEqual([]);
      expect(has(r, 'log_refusal')).toBe(true);
      expect(r.booking).toBe(h);
      return r.reason;
    };
    expect(refused(lockEvent(h), K7)).toBe('hold_confirm_by_passed');
    expect(refused(lockEvent(h, { slot: OFFER }))).toBe('time_changed');
    expect(refused(lockEvent(h, { approval: null }))).toBe('no_approval');
    expect(refused(lockEvent(h, { approval: confirmRecord(h, { id: 'ap-forged' }) }))).toBe('no_approval');
    expect(refused(lockEvent(h, { approval: confirmRecord(h, { action: 'hold_release' }) }))).toBe('wrong_action');
    expect(refused(lockEvent(h, { approval: confirmRecord(h, { usedAt: NOON.toISOString() }) }))).toBe('used');
    expect(refused(lockEvent(h, { approval: confirmRecord(h, { expiresAt: LOCK.toISOString() }) }))).toBe('expired');
    expect(refused(lockEvent(h, { approval: confirmRecord(h, { userId: 'user-other' }) }))).toBe('wrong_user');
    expect(refused(lockEvent(h, { approval: confirmRecord(h, { targetId: 'bk-2' }) }))).toBe('wrong_target');
    expect(refused(lockEvent(h, { approval: confirmRecord(h, { details: { placeId: 'place-fake-2', slot: h.details.slot, partySize: 6 } }) }))).toBe('details_mismatch');
    expect(next(h, lockEvent(h, { partySize: 0 }), LOCK).outcome).toBe('refused');
    expect(next(h, lockEvent(h, { peopleIn: -1 }), LOCK).outcome).toBe('refused');
  });

  it('a second lock event while the confirm is in flight sends nothing more', () => {
    const { b, t } = confirmSent();
    const r = next(b, lockEvent(b), new Date(t.getTime() + ms(1)));
    expect(r.outcome).toBe('ignored');
  });

  it('K7 with no confirm releases under the standing release approval; the venue is "not told" until it is delivered', () => {
    const h = bookingIn('held');
    const r = fire(h, 'hold_confirm_by');
    expect(r.booking.state).toBe('released');
    expect(sends(r)).toEqual([expect.objectContaining({ step: 'hold_release', coveredBy: 'hold_release', approvalId: h.hold!.releaseApprovalId })]);
    expect(r.booking.timers).toEqual([]);
    expect(r.booking.venueNotTold).toBe(true);
    expect(r.actions).toContainEqual({ type: 'notify_organiser', notice: 'hold_released', options: ['call_yourself', 'replan'] });
    const d = next(r.booking, { type: 'message_status', key: sends(r)[0]!.key, status: 'delivered' }, new Date(K7.getTime() + ms(1)));
    expect(d.booking.venueNotTold).toBe(false);
    expect(d.booking.state).toBe('released');
  });

  it('a release more than 24 hours after the venue\'s yes goes as the approved closed template', () => {
    // The hold was asked on Wednesday for Friday; the venue said yes on Wednesday.
    const wed = eat('2026-12-02T12:00');
    let b = asHold(() => approved(fresh(), wed));
    b = ok(next(b, { type: 'send_started', key: b.requestKey! }, wed));
    b = ok(next(b, { type: 'send_accepted', key: b.requestKey! }, wed));
    b = ok(next(b, reply('YES'), new Date(wed.getTime() + ms(3))));
    const r = fire(b, 'hold_confirm_by');
    expect(sends(r)).toEqual([expect.objectContaining({ step: 'hold_release', mode: 'template', template: 'venue_booking_closed' })]);
    // The confirm has no template: outside the window it is not sent, the desk takes it and K7 will not release.
    const lock = next(b, lockEvent(b), eat('2026-12-04T14:00'));
    expect(sends(lock)).toEqual([]);
    expect(lock.booking.hold).toMatchObject({ confirmKey: null, confirmFailed: true });
    expect(has(lock, 'hand_to_desk')).toBe(true);
    expect(lock.actions.some((a) => a.type === 'notify_organiser' && a.notice === 'hold_confirm_not_sent')).toBe(true);
    const k7 = fire(lock.booking, 'hold_confirm_by');
    expect(k7.booking.state).toBe('held');
    expect(sends(k7)).toEqual([]);
  });

  it('K7 with "Deposit paid" never releases: the confirm goes at the sheet count, the organiser and the desk are told', () => {
    let h = bookingIn('held');
    h = ok(next(h, reply('DEPOSIT', { deposit: { amountMinor: 200_000, currency: 'KES' } }), at(sent(), 10)));
    expect(h.deposit).toEqual({ amountMinor: 200_000, currency: 'KES', paidByUser: false });
    h = ok(next(h, { type: 'deposit_paid' }, at(sent(), 12)));
    const r = fire(h, 'hold_confirm_by');
    expect(r.booking.state).toBe('held');
    expect(sends(r)).toEqual([expect.objectContaining({ step: 'hold_confirm', coveredBy: 'hold_confirm' })]);
    expect(has(r, 'hand_to_desk')).toBe(true);
    expect(r.actions.some((a) => a.type === 'notify_organiser' && a.notice === 'hold_confirm_sent')).toBe(true);
    expect(r.booking.hold!.autoConfirmed).toBe(true);
    // The Plan moving on does not release a table with a deposit marked paid; the organiser still can by hand.
    expect(next(h, { type: 'withdraw', reason: 'plan_moved_on' }, at(sent(), 20)).outcome).toBe('refused');
    const byHand = next(h, { type: 'withdraw', reason: 'organiser' }, at(sent(), 20));
    expect(byHand.booking.state).toBe('released');
    expect(byHand.actions.some((a) => a.type === 'notify_organiser' && a.notice === 'deposit_paid_directly')).toBe(true);
  });

  it('K7 with the confirm in flight, or failed, releases nothing: the desk takes it', () => {
    const { b } = confirmSent();
    const r = fire(b, 'hold_confirm_by');
    expect(r.booking.state).toBe('held');
    expect(sends(r)).toEqual([]);
    expect(has(r, 'hand_to_desk')).toBe(true);
    // The confirm fails for good: the organiser and the desk are told, K7 still does not release.
    const { b: c, key, t } = confirmSent();
    const failed = next(c, { type: 'send_failed_perm', key, reason: 'blocked' }, new Date(t.getTime() + ms(1)));
    expect(failed.booking.hold).toMatchObject({ confirmKey: null, confirmFailed: true, autoConfirmed: false });
    expect(failed.actions.some((a) => a.type === 'notify_organiser' && a.notice === 'hold_confirm_not_sent')).toBe(true);
    expect(has(failed, 'hand_to_desk')).toBe(true);
    const k7 = fire(failed.booking, 'hold_confirm_by');
    expect(k7.booking.state).toBe('held');
    expect(sends(k7)).toEqual([]);
    // The desk calls the venue and confirms, or the organiser lets it go.
    expect(next(k7.booking, { type: 'desk_confirm' }, new Date(K7.getTime() + ms(5))).booking.confirmed).toMatchObject({ by: 'human' });
    expect(next(k7.booking, { type: 'withdraw', reason: 'organiser' }, new Date(K7.getTime() + ms(5))).booking.state).toBe('released');
  });

  it('a failed status for the confirm is handled like a failed send; a retry keeps the key', () => {
    const { b, key, t } = confirmSent();
    const temp = next(b, { type: 'send_failed_temp', key }, new Date(t.getTime() + ms(1)));
    expect(temp.booking.hold!.confirmKey).toBe(key);
    expect(sends(fire(temp.booking, 'send_retry'))).toEqual([expect.objectContaining({ key, retry: true, coveredBy: 'hold_confirm' })]);
    const failed = next(b, { type: 'message_status', key, status: 'failed' }, new Date(t.getTime() + ms(1)));
    expect(failed.booking.hold).toMatchObject({ confirmKey: null, confirmFailed: true });
  });

  it('the Plan locking elsewhere releases at once; the organiser dropping it too', () => {
    const h = bookingIn('held');
    const r = next(h, { type: 'withdraw', reason: 'plan_moved_on' }, at(sent(), 20));
    expect(r.booking.state).toBe('released');
    expect(sends(r)).toEqual([expect.objectContaining({ step: 'hold_release', coveredBy: 'hold_release', mode: 'freeform' })]);
    expect(r.booking.closedToVenue).toBe(true);
    expect(r.booking.timers).toEqual([]);
    // After the confirm went out, a release still goes, and a late delivered status for the confirm confirms nothing.
    const { b, key, t } = confirmSent();
    const late = next(b, { type: 'withdraw', reason: 'plan_moved_on' }, new Date(t.getTime() + ms(1)));
    expect(late.booking.state).toBe('released');
    const status = next(late.booking, { type: 'message_status', key, status: 'delivered' }, new Date(t.getTime() + ms(2)));
    expect(status.booking.state).toBe('released');
    expect(status.booking.confirmed).toBeNull();
  });

  it('replies on a held table: a clear no ends it, a less sure no and other words go to the desk, a yes is noted', () => {
    const h = bookingIn('held');
    const t = at(sent(), 20);
    const no = next(h, reply('NO'), t);
    expect(no.booking.state).toBe('declined');
    expect(has(no, 'replan')).toBe(true);
    expect(no.booking.timers).toEqual([]);
    const unsure = next(h, reply('NO', { confidence: 0.6 }), t);
    expect(unsure.booking.state).toBe('held');
    expect(has(unsure, 'hand_to_desk')).toBe(true);
    const other = next(h, reply('OTHER_TIME', { offer: { slot: OFFER } }), t);
    expect(other.booking.state).toBe('held');
    expect(other.booking.counter).toBeNull();
    expect(has(other, 'hand_to_desk')).toBe(true);
    const yes = next(h, reply('YES'), t);
    expect(yes.booking.state).toBe('held');
    expect(has(yes, 'hand_to_desk')).toBe(false);
    expect(yes.booking.timers).toEqual(h.timers); // K7 still armed
    const stop = next(h, reply('STOP', { confidence: 1 }), t);
    expect(stop.booking.state).toBe('venue_opted_out');
    expect(stop.booking.timers).toEqual([]);
  });

  it('a clear yes after the confirm went out confirms even if the delivered status was lost', () => {
    const { b, t } = confirmSent();
    const r = next(b, reply('YES'), new Date(t.getTime() + ms(2)));
    expect(r.booking.state).toBe('confirmed');
    expect(r.booking.pendingSends).toEqual([]);
  });

  it('cancel, change, running late, keep waiting and a counter tap are not events of a held table', () => {
    for (const e of ['cancel', 'change', 'running_late', 'keep_waiting', 'accept_counter', 'approve', 'self_answer', 'user_reported_confirmed', 'still_on_lapsed'] as EventType[]) expect(isAllowed('held', e), e).toBe(false);
  });

  it('released is terminal: no event moves it, and a late reply is only shown', () => {
    const b = bookingIn('released');
    expect(TERMINAL_STATES).toContain('released');
    expect(HARD_STOP_STATES).not.toContain('held');
    expect(WITHDRAWABLE).not.toContain('held');
    const r = next(b, reply('YES'), new Date(K7.getTime() + ms(30)));
    expect(r.booking.state).toBe('released');
    expect(r.actions.some((a) => a.type === 'notify_organiser' && a.notice === 'reply_after_close')).toBe(true);
  });

  it('a full hold on a fake clock: asked at noon, held, nobody locks, released at 3:20pm', () => {
    let b = asHold(() => sent());
    b = ok(next(b, reply('YES'), at(b, 4)));
    const seen: string[] = [];
    for (let m = 0; m <= 9 * 60 && !TERMINAL_STATES.includes(b.state); m++) {
      const now = new Date(NOON.getTime() + ms(m));
      for (const t of [...b.timers].sort((x, y) => x.dueAt.localeCompare(y.dueAt))) {
        if (new Date(t.dueAt).getTime() > now.getTime()) continue;
        const r = next(b, { type: 'timer_fired', timerId: t.id }, now);
        if (r.outcome === 'moved') seen.push(`${m}:${r.booking.state}`);
        b = r.booking;
      }
    }
    expect(seen).toEqual(['200:released']); // not expired at the 6:00pm hard stop
  });
});

describe('K14: still on, and the release of a confirmed table', () => {
  const SIX = eat('2026-12-04T18:00');

  it('releases only a table confirmed from a hold with no fresh tap, with fewer than 2 in, inside 2 hours', () => {
    const b = autoConfirmed();
    const r = next(b, { type: 'still_on_lapsed', peopleIn: 1 }, SIX);
    expect(r.booking.state).toBe('released');
    expect(sends(r)).toEqual([expect.objectContaining({ step: 'cancel', coveredBy: 'hold_release', approvalId: b.hold!.releaseApprovalId })]);
    expect(r.actions).toContainEqual({ type: 'notify_organiser', notice: 'table_lost', options: ['replan'] });
    expect(has(r, 'replan')).toBe(true);
    expect(r.booking.timers).toEqual([]);
    expect(r.booking.venueNotTold).toBe(true);
  });

  it('keeps the table and alarms the desk in every other case', () => {
    const kept = (b: Booking, peopleIn: number) => {
      const r = next(b, { type: 'still_on_lapsed', peopleIn }, SIX);
      expect(r.booking.state).toBe('confirmed');
      expect(sends(r)).toEqual([]);
      expect(has(r, 'hand_to_desk')).toBe(true);
      expect(r.booking.timers).toEqual(b.timers);
    };
    kept(autoConfirmed(), 2); // enough people in
    kept(ok(next(autoConfirmed(), { type: 'still_on' }, eat('2026-12-04T17:05'))), 0); // a "Still on" tap
    kept(bookingIn('confirmed'), 0); // a request: confirmed on the organiser's own tap
    const tapped = confirmSent({ organiserActive: false, tapped: true }); // the organiser tapped the push
    kept(ok(next(tapped.b, { type: 'message_status', key: tapped.key, status: 'delivered' }, new Date(tapped.t.getTime() + ms(1)))), 0);
    kept({ ...autoConfirmed(), deposit: { amountMinor: 200_000, currency: 'KES', paidByUser: true } }, 0); // deposit paid
  });

  it('is refused before 2 hours to the table and after the table time', () => {
    const b = autoConfirmed();
    expect(next(b, { type: 'still_on_lapsed', peopleIn: 0 }, eat('2026-12-04T17:59')).outcome).toBe('refused');
    expect(next(b, { type: 'still_on_lapsed', peopleIn: 0 }, eat('2026-12-04T20:00')).outcome).toBe('refused');
    expect(next(b, { type: 'still_on_lapsed', peopleIn: -1 }, SIX).outcome).toBe('refused');
  });

  it('"Still on" is a fresh tap once; a second one changes nothing', () => {
    const b = autoConfirmed();
    const r = next(b, { type: 'still_on' }, eat('2026-12-04T17:05'));
    expect(r.outcome).toBe('stayed');
    expect(r.booking.hold!.autoConfirmed).toBe(false);
    expect(next(r.booking, { type: 'still_on' }, eat('2026-12-04T17:06')).outcome).toBe('ignored');
    expect(next(bookingIn('confirmed'), { type: 'still_on' }, eat('2026-12-04T17:06')).outcome).toBe('ignored');
  });

  it('a K14 release whose cancel is not delivered stays "venue not told" until the organiser says so', () => {
    const b = autoConfirmed();
    const r = next(b, { type: 'still_on_lapsed', peopleIn: 0 }, SIX);
    const key = sends(r)[0]!.key;
    const failed = next(r.booking, { type: 'send_failed_perm', key, reason: 'blocked' }, new Date(SIX.getTime() + ms(1)));
    expect(failed.actions.some((a) => a.type === 'notify_organiser' && a.notice === 'venue_not_told')).toBe(true);
    expect(failed.booking.venueNotTold).toBe(true);
    const told = next(failed.booking, { type: 'organiser_told_venue' }, new Date(SIX.getTime() + ms(5)));
    expect(told.booking.venueNotTold).toBe(false);
    expect(told.booking.state).toBe('released');
  });
});

<<<<<<< HEAD
// ---------- review round 3 (partial): the five findings, each probed first ----------

/** K22 (plan/12 1.6): the plan expires 48 hours after the table time. */
const K22 = eat('2026-12-06T20:00');

describe('r3 finding 1: an unanswered self-route booking expires with its plan (plan/12 T17, section 4 rows 38 and 40)', () => {
  it('the table has a way from handed_off to expired', () => {
    expect(TRANSITIONS.some((t) => t.from.includes('handed_off') && t.to === 'expired')).toBe(true);
  });

  it('plan_expired: handed_off ends expired, every timer cancelled, no notice, nothing sent', () => {
    const b = bookingIn('handed_off');
    expect(b.timers.map((t) => t.kind)).toEqual(['self_check']);
    const r = next(b, { type: 'plan_expired' }, K22);
    expect(r.outcome).toBe('moved');
    expect(r.booking.state).toBe('expired');
    expect(r.booking.timers).toEqual([]);
    expect(r.actions).toEqual([{ type: 'cancel_timer', timerId: b.timers[0]!.id, kind: 'self_check' }]);
    expect(sends(r)).toEqual([]);
    expect(r.booking.closedToVenue).toBe(false);
    expect(r.booking.confirmed).toBeNull();
  });

  it('after both K12 checks went unanswered it still expires, with nothing to cancel and no action at all', () => {
    let b = bookingIn('handed_off');
    b = ok(fire(b, 'self_check'));
    b = ok(fire(b, 'self_check'));
    const r = next(b, { type: 'plan_expired' }, K22);
    expect(r.booking.state).toBe('expired');
    expect(r.actions).toEqual([]);
  });

  it('withdraw stays the wrong tool at expiry (it pushes "tell the venue yourself"), and plan_expired is for handed_off only', () => {
    const w = next(bookingIn('handed_off'), { type: 'withdraw', reason: 'plan_moved_on' }, K22);
    expect(w.booking.state).toBe('withdrawn');
    expect(notice(w)).toBe('tell_venue_yourself');
    for (const s of BOOKING_STATES) expect(isAllowed(s, 'plan_expired'), s).toBe(s === 'handed_off');
    expect(TERMINAL_STATES).toContain('expired');
  });
});

describe('r3 finding 2: the deposit-paid confirm at K7 against the standing approval (a plan question, not settled in code)', () => {
  it('probe: the K7 timer is due exactly when the standing hold_confirm approval expires, so the confirm goes out at or after its expiry', () => {
    let h = bookingIn('held');
    h = ok(next(h, reply('DEPOSIT', { deposit: { amountMinor: 200_000, currency: 'KES' } }), at(sent(), 10)));
    h = ok(next(h, { type: 'deposit_paid' }, at(sent(), 12)));
    const timer = timerOf(h, 'hold_confirm_by');
    const standing = confirmRecord(h); // expires at K7 (plan/12 2.4)
    expect(standing.expiresAt).toBe(K7.toISOString());
    expect(timer.dueAt).toBe(standing.expiresAt);
    // One millisecond early the timer does nothing; at K7 the confirm goes out under the approval that ends at K7.
    expect(next(h, { type: 'timer_fired', timerId: timer.id }, new Date(K7.getTime() - 1)).outcome).toBe('ignored');
    const r = fire(h, 'hold_confirm_by');
    expect(sends(r)).toEqual([expect.objectContaining({ step: 'hold_confirm', coveredBy: 'hold_confirm', approvalId: standing.id })]);
    expect(new Date(standing.expiresAt).getTime()).toBeLessThanOrEqual(new Date(timer.dueAt).getTime());
    // The machine itself reads that record as past at K7 when it arrives on an event (the lock).
    expect(next(h, lockEvent(h), K7).outcome).toBe('refused');
  });

  it('DESIGN.md hands the question to the plan owner under "Left for G8 and G4", with both options', () => {
    const design = readFileSync(fileURLToPath(new URL('./DESIGN.md', import.meta.url)), 'utf8');
    const left = design.slice(design.indexOf('### Left for G8 and G4'), design.indexOf('## What parts 2 and 3 do'));
    const item = left.split('\n- ').find((x) => x.startsWith('**The deposit-paid confirm at K7'));
    expect(item).toBeTruthy();
    expect(item).toContain('`hold_confirm`');
    expect(item).toContain('`plan/12` 2.4');
    expect(item).toMatch(/a short grace after K7/);
    expect(item).toMatch(/a separate standing action/);
    expect(item).toMatch(/plan owner/);
  });
});

describe('r3 finding 3: a self-route tap on a hold draft leaves no hold behind', () => {
  const tapped = () => next(asHold(() => fresh()), { type: 'self_route_tapped', route: 'self_whatsapp', others: [] }, NOON);

  it('the draft was a hold; after the tap it is a request with no hold facts, and nothing is sent', () => {
    const draft = asHold(() => fresh());
    expect(draft.intent).toBe('hold');
    expect(draft.hold).not.toBeNull();
    const r = tapped();
    expect(r.booking.state).toBe('handed_off');
    expect(r.booking.intent).toBe('request');
    expect(r.booking.hold).toBeNull();
    expect(sends(r)).toEqual([]);
    expect(timerOf(r.booking, 'self_check').kind).toBe('self_check'); // K12 only, no K7
    expect(r.booking.timers).toHaveLength(1);
  });

  it('"They said yes" then confirms it as a plain user-reported table: no hold intent or facts in confirmed, and K14 never releases it', () => {
    const c = next(ok(tapped()), { type: 'self_answer', answer: 'yes' }, at(sent(), 50));
    expect(c.booking.state).toBe('confirmed');
    expect(c.booking.intent).toBe('request');
    expect(c.booking.hold).toBeNull();
    expect(c.booking.confirmed).toMatchObject({ by: 'user_reported' });
    const k14 = next(c.booking, { type: 'still_on_lapsed', peopleIn: 0 }, eat('2026-12-04T18:00'));
    expect(k14.booking.state).toBe('confirmed');
    expect(sends(k14)).toEqual([]);
  });
});

describe('r3 finding 4: the confirmed tracker uses the words of plan/03 8.2, for each confirm source', () => {
  it('the plan row says "Booked with Plansy" + code, or "Confirmed by you"; the old "You\'re booked" is gone from the table and DESIGN', () => {
    const plan = readFileSync(fileURLToPath(new URL('../../../../plan/03-ai-and-agents.md', import.meta.url)), 'utf8');
    const row = plan.split('\n').find((l) => l.startsWith('| `confirmed` |'));
    expect(row).toContain('"Booked with Plansy" + code, or "Confirmed by you"');
    expect(TRACKER_TEXT.confirmed).toBe('Booked with Plansy + code, or Confirmed by you');
    const design = readFileSync(fileURLToPath(new URL('./DESIGN.md', import.meta.url)), 'utf8');
    const designRow = design.split('\n').find((l) => l.startsWith('| `confirmed` |'));
    expect(designRow).toContain('"Booked with Plansy" + code, or "Confirmed by you"');
    expect(design).not.toContain("You're booked");
    expect(Object.values(TRACKER_TEXT).join('|')).not.toContain("You're booked");
  });

  it('a venue yes, a desk confirm and a hold confirm show "Booked with Plansy" + code', () => {
    const venue = bookingIn('confirmed');
    expect(venue.confirmed!.by).toBe('venue');
    expect(trackerText(venue)).toBe('Booked with Plansy + code');
    const desk = ok(next(bookingIn('human_review'), { type: 'desk_confirm' }, at(sent(), 20)));
    expect(desk.confirmed!.by).toBe('human');
    expect(trackerText(desk)).toBe('Booked with Plansy + code');
    expect(trackerText(autoConfirmed())).toBe('Booked with Plansy + code');
  });

  it('"They said yes" on a self route, and the organiser\'s own report on the agent route, show "Confirmed by you"', () => {
    const self = ok(next(bookingIn('handed_off'), { type: 'self_answer', answer: 'yes' }, at(sent(), 50)));
    expect(self.confirmed!.by).toBe('user_reported');
    expect(trackerText(self)).toBe('Confirmed by you');
    const otherTime = ok(next(bookingIn('handed_off'), { type: 'self_answer', answer: 'another_time', slot: OFFER }, at(sent(), 50)));
    expect(trackerText(otherTime)).toBe('Confirmed by you');
    const reported = ok(next(bookingIn('no_reply'), { type: 'user_reported_confirmed' }, at(sent(), 50)));
    expect(reported.confirmed!.by).toBe('user_reported');
    expect(trackerText(reported)).toBe('Confirmed by you');
  });

  it('every other state shows its 8.2 text unchanged', () => {
    for (const s of BOOKING_STATES) if (s !== 'confirmed') expect(trackerText(bookingIn(s)), s).toBe(TRACKER_TEXT[s]);
  });
});

describe('r3 finding 5: STOP after the organiser paid a deposit gives the deposit notice and the desk hand-over', () => {
  const DEPOSIT = { deposit: { amountMinor: 200_000, currency: 'KES' } };
  const depositNotice = { type: 'notify_organiser', notice: 'deposit_paid_directly', options: ['call_yourself'] };
  const stop = (b: Booking) => next(b, reply('STOP', { confidence: 1 }), at(sent(), 20));
  const heldWithAsk = () => ok(next(bookingIn('held'), reply('DEPOSIT', DEPOSIT), at(sent(), 10)));

  it('held with "Deposit paid" set: venue_opted_out, the notice, the desk; nothing sent and no timer left', () => {
    const paid = ok(next(heldWithAsk(), { type: 'deposit_paid' }, at(sent(), 12)));
    const r = stop(paid);
    expect(r.booking.state).toBe('venue_opted_out');
    expect(r.actions).toContainEqual(depositNotice);
    expect(r.actions).toContainEqual({ type: 'hand_to_desk', reason: 'the booking ended after the organiser paid a deposit to the venue' });
    expect(has(r, 'record_opt_out')).toBe(true);
    expect(sends(r)).toEqual([]);
    expect(r.booking.timers).toEqual([]);
  });

  it('deposit_info with "I\'ve paid" tapped: the same', () => {
    const paid = ok(next(bookingIn('deposit_info'), { type: 'deposit_paid' }, at(sent(), 10)));
    const r = stop(paid);
    expect(r.booking.state).toBe('venue_opted_out');
    expect(r.actions).toContainEqual(depositNotice);
    expect(has(r, 'hand_to_desk')).toBe(true);
    expect(sends(r)).toEqual([]);
  });

  it('with a deposit asked but not paid, or none asked, STOP gives no deposit notice and no desk hand-over', () => {
    for (const b of [heldWithAsk(), bookingIn('held'), bookingIn('deposit_info'), bookingIn('sent')]) {
      const r = stop(b);
      expect(r.booking.state).toBe('venue_opted_out');
      expect(r.actions).not.toContainEqual(depositNotice);
      expect(has(r, 'hand_to_desk')).toBe(false);
      expect(r.actions).toContainEqual(expect.objectContaining({ type: 'notify_organiser', notice: 'venue_opted_out' }));
    }
  });
});

// ---------- fix2a: round 2 majors ----------

describe('fix2a major 2: a later cancel, change or running-late note goes only inside the sending hours', () => {
  type Step = 'cancel' | 'change' | 'running_late';
  const STEPS: Step[] = ['cancel', 'change', 'running_late'];
  const run = (step: Step, local: string, rules: typeof PILOT_RULES | undefined): { r: StepResult; b: Booking } => {
    const t = eat(local);
    // The venue spoke an hour ago, so the 24-hour window is open and only the clock decides.
    const b = { ...bookingIn('confirmed'), lastVenueReplyAt: new Date(t.getTime() - ms(60)).toISOString() };
    const c = b.confirmed!;
    let r: StepResult;
    if (step === 'cancel') {
      const ap = approvalFor(b, { action: 'booking_cancel', details: { placeId: b.details.placeId, slot: c.slot, partySize: c.partySize } }, t);
      r = next(b, { type: 'cancel', approval: ap }, t, rules);
    } else if (step === 'change') {
      const ap = approvalFor(b, { action: 'booking_change', details: { placeId: b.details.placeId, slot: c.slot, partySize: 10 } }, t);
      r = next(b, { type: 'change', approval: ap, partySize: 10 }, t, rules);
    } else {
      const ap = approvalFor(b, { action: 'venue_message', details: { placeId: b.details.placeId, kind: 'running_late', minutes: 30 } }, t);
      r = next(b, { type: 'running_late', approval: ap, minutes: 30 }, t, rules);
    }
    return { r, b };
  };
  const inside = (step: Step, local: string, rules?: typeof PILOT_RULES) => {
    const { r } = run(step, local, rules);
    expect(sends(r).map((x) => x.step), `${step} ${local}`).toEqual([step]);
  };
  const outside = (step: Step, local: string, rules?: typeof PILOT_RULES) => {
    const { r, b } = run(step, local, rules);
    expect(sends(r), `${step} ${local}`).toEqual([]);
    expect(r.actions).toContainEqual(expect.objectContaining({ type: 'offer_self_route', routes: ['self_whatsapp', 'call_self'] }));
    expect(r.actions).toContainEqual(expect.objectContaining({ type: 'log_refusal', reason: expect.stringMatching(/^outside_send_hours/) }));
    if (step === 'cancel') {
      expect(r.booking.state).toBe('cancelled_by_user');
      expect(r.booking.venueNotTold).toBe(true);
      expect(r.booking.closedToVenue).toBe(false);
      expect(notice(r)).toBe('venue_not_told');
    }
    if (step === 'change') {
      expect(r.booking.openAsk).toBeNull();
      expect(r.booking.tappedPartySize).toBe(b.tappedPartySize);
      expect(r.booking.confirmed!.partySize).toBe(6);
    }
    if (step === 'running_late') expect(r.booking.openAsk).toBeNull();
  };

  for (const step of STEPS) {
    it(`${step}, default rules: sends Friday 12:00 and Monday 12:00, nothing Friday 23:30`, () => {
      inside(step, '2026-12-04T12:00');
      inside(step, '2026-12-07T12:00'); // the default desk is open every day and the send rule ignores it
      outside(step, '2026-12-04T23:30');
    });
    it(`${step}, default rules: 09:00 sends, 08:59 does not, 20:59 sends, 21:00 does not`, () => {
      outside(step, '2026-12-04T08:59');
      inside(step, '2026-12-04T09:00');
      inside(step, '2026-12-04T20:59');
      outside(step, '2026-12-04T21:00');
    });
    it(`${step}, pilot rules: sends Friday 12:00 and Sunday 12:00; nothing Monday 12:00 (desk closed) or Friday 23:30`, () => {
      inside(step, '2026-12-04T12:00', PILOT_RULES);
      inside(step, '2026-12-06T12:00', PILOT_RULES);
      outside(step, '2026-12-07T12:00', PILOT_RULES);
      outside(step, '2026-12-04T23:30', PILOT_RULES);
    });
    it(`${step}, pilot rules: the desk opens at 10:00 and closes at 21:00`, () => {
      outside(step, '2026-12-04T09:30', PILOT_RULES); // inside K6 (09:00) but before the desk
      inside(step, '2026-12-04T10:00', PILOT_RULES);
      inside(step, '2026-12-04T20:59', PILOT_RULES);
      outside(step, '2026-12-04T21:00', PILOT_RULES);
    });
  }

  it('a venue that is open now does not widen the hours for a later note', () => {
    const t = eat('2026-12-04T23:30');
    const b = { ...bookingIn('confirmed'), lastVenueReplyAt: new Date(t.getTime() - ms(60)).toISOString() };
    const c = b.confirmed!;
    const ap = approvalFor(b, { action: 'booking_cancel', details: { placeId: b.details.placeId, slot: c.slot, partySize: c.partySize } }, t);
    expect(sends(next(b, { type: 'cancel', approval: ap }, t))).toEqual([]);
  });

  it('the hours check keeps the old rules: no send on a self route, and no approval still means no send', () => {
    const t = eat('2026-12-04T12:00');
    const b = bookingIn('confirmed');
    expect(() => next(b, { type: 'cancel', approval: null as never }, t)).not.toThrow();
    expect(sends(next(b, { type: 'cancel', approval: null as never }, t))).toEqual([]);
  });

  it('a request sent at 20:50 gets no follow-up at 21:10; the reply timers go on', () => {
    const b0 = approved(fresh('2026-12-05T20:00'), eat('2026-12-04T20:45'));
    const b1 = ok(next(b0, { type: 'send_started', key: b0.requestKey! }, eat('2026-12-04T20:50')));
    const b = sent(b1, eat('2026-12-04T20:50'));
    const t = timerOf(b, 'reply_window');
    expect(new Date(t.dueAt).getTime()).toBeGreaterThanOrEqual(eat('2026-12-04T21:00').getTime());
    const r = next(b, { type: 'timer_fired', timerId: t.id }, new Date(t.dueAt));
    expect(sends(r)).toEqual([]);
    expect(r.booking.followUpSent).toBe(true);
    expect(r.booking.state).toBe('sent');
    expect(r.actions).toContainEqual(expect.objectContaining({ type: 'log_refusal', reason: expect.stringMatching(/^outside_send_hours: followup/) }));
    expect(r.booking.timers.some((x) => x.kind === 'final_window' || x.kind === 'keep_waiting' || x.kind === 'hard_stop')).toBe(true);
  });

  it('a request sent at 12:00 still gets its one follow-up inside the hours', () => {
    const r = fire(sent(), 'reply_window');
    expect(sends(r).map((x) => x.step)).toEqual(['followup']);
=======
// ---------- review round 4 fixes (p10b29 fix-mac) ----------

describe('r4 finding 3: a cancel, change or late notice outside K6 is not sent; the organiser gets the text and a Call button', () => {
  const cancelAt = (b: Booking, t: Date) => {
    const c = b.confirmed!;
    return next(b, { type: 'cancel', approval: approvalFor(b, { action: 'booking_cancel', details: { placeId: b.details.placeId, slot: c.slot, partySize: c.partySize } }, t) }, t);
  };
  it('a cancel at 22:30 the night before: cancelled, nothing sent, venue not told, self route offered', () => {
    const b = bookingIn('confirmed');
    const t = eat('2026-12-03T22:30');
    const r = cancelAt({ ...b, lastVenueReplyAt: eat('2026-12-03T22:00').toISOString() }, t);
    expect(r.booking.state).toBe('cancelled_by_user');
    expect(sends(r)).toEqual([]);
    expect(r.booking.venueNotTold).toBe(true);
    expect(has(r, 'offer_self_route')).toBe(true);
    expect(notice(r)).toBe('tell_venue_yourself_outside_hours');
  });
  it('a cancel 1 hour before the table: not sent (K6, inside 2 hours)', () => {
    const b = bookingIn('confirmed');
    const r = cancelAt(b, eat('2026-12-04T19:00'));
    expect(r.booking.state).toBe('cancelled_by_user');
    expect(sends(r)).toEqual([]);
    expect(r.booking.venueNotTold).toBe(true);
  });
  it('a change or running-late tap inside 2 hours of the table sends nothing and opens no ask', () => {
    const b = bookingIn('confirmed');
    const t = eat('2026-12-04T18:30');
    const ch = changeTo(b, t, { partySize: 9 });
    expect(ch.outcome).toBe('stayed');
    expect(sends(ch)).toEqual([]);
    expect(ch.booking.openAsk).toBeNull();
    expect(ch.booking.tappedPartySize).toBe(6);
    const late = runningLate(b, t);
    expect(sends(late)).toEqual([]);
    expect(has(late, 'offer_self_route')).toBe(true);
  });
  it('pilot: a cancel on a Monday (no desk) is not sent', () => {
    const b = fresh('2026-12-09T20:00', 'bk-mon');
    const conf: Booking = { ...b, state: 'confirmed', approvalId: 'ap-x', confirmed: { slot: b.details.slot, partySize: 6, by: 'venue', at: eat('2026-12-07T11:00').toISOString() }, lastVenueReplyAt: eat('2026-12-07T11:00').toISOString() };
    const t = eat('2026-12-07T12:00');
    const r = next(conf, { type: 'cancel', approval: approvalFor(conf, { action: 'booking_cancel', details: { placeId: b.details.placeId, slot: b.details.slot, partySize: 6 } }, t) }, t, PILOT_RULES);
    expect(sends(r)).toEqual([]);
    expect(r.booking.venueNotTold).toBe(true);
  });
});

describe('r4 finding 4: a paid deposit is never released through a counter-offer', () => {
  const paidCounter = () => {
    const paid = ok(next(bookingIn('deposit_info'), { type: 'deposit_paid' }, at(sent(), 10)));
    return ok(next(paid, reply('OTHER_TIME', { offer: { slot: OFFER } }), at(sent(), 12)));
  };
  it('the counter hold lapses: no release note, the desk takes it', () => {
    const b = paidCounter();
    expect(b.state).toBe('counter_offered');
    const r = fire(b, 'counter_expiry');
    expect(r.booking.state).toBe('human_review');
    expect(sends(r)).toEqual([]);
    expect(has(r, 'hand_to_desk')).toBe(true);
  });
  it('the hard stop during the counter-offer: no release note, the desk takes it', () => {
    const r = fire(paidCounter(), 'hard_stop');
    expect(r.booking.state).toBe('human_review');
    expect(sends(r)).toEqual([]);
    expect(has(r, 'hand_to_desk')).toBe(true);
  });
});

describe('r4 finding 6: a self route ends with the Plan', () => {
  it('plan_expired moves handed_off to expired, sends nothing, pushes nothing, stops K12', () => {
    const b = bookingIn('handed_off');
    const r = next(b, { type: 'plan_expired' }, at(sent(), 600));
    expect(r.booking.state).toBe('expired');
    expect(sends(r)).toEqual([]);
    expect(r.actions.some((a) => a.type === 'notify_organiser')).toBe(false);
    expect(r.booking.timers).toEqual([]);
    expect(next(bookingIn('confirmed'), { type: 'plan_expired' }, at(sent(), 600)).outcome).toBe('refused');
  });
});

describe('r4 finding 7: STOP after "I\'ve paid" gives the deposit notice and the desk', () => {
  it('in deposit_info', () => {
    const paid = ok(next(bookingIn('deposit_info'), { type: 'deposit_paid' }, at(sent(), 10)));
    const r = next(paid, reply('STOP', { confidence: 1 }), at(sent(), 11));
    expect(r.booking.state).toBe('venue_opted_out');
    expect(r.actions).toContainEqual(expect.objectContaining({ type: 'notify_organiser', notice: 'deposit_paid_directly' }));
    expect(has(r, 'hand_to_desk')).toBe(true);
  });
});

describe('r4 finding 10: the tracker words for a confirmed table', () => {
  it('"Booked with Plansy" for the agent, "Confirmed by you" for a self route', () => {
    expect(trackerText(bookingIn('confirmed'))).toBe('Booked with Plansy + code');
    const self = ok(next(bookingIn('handed_off'), { type: 'self_answer', answer: 'yes' }, at(sent(), 60)));
    expect(trackerText(self)).toBe('Confirmed by you');
    expect(trackerText(bookingIn('held'))).toBe(TRACKER_TEXT.held);
  });
});

describe('r4 finding 13: K14 decides at 2 hours before, not later', () => {
  it('a lapse reported 30 minutes before the table keeps it and alarms the desk', () => {
    const r0 = CASES.T78!('confirmed');
    const late = next(r0.booking, r0.event, eat('2026-12-04T19:30'));
    expect(late.booking.state).toBe('confirmed');
    expect(sends(late)).toEqual([]);
    expect(has(late, 'hand_to_desk')).toBe(true);
    expect(next(r0.booking, r0.event, r0.now).booking.state).toBe('released');
>>>>>>> origin/main
  });
});

import { describe, expect, it } from 'vitest';
import {
  FALLBACKS,
  MESSAGE_BUDGET,
  PILOT_RULES,
  PLAN03_RULES,
  canonicalJson,
  checkApproval,
  checkAttempt,
  checkBeforeSend,
  checkContext,
  checkOnePerPlan,
  checkPauses,
  checkTiming,
  checkVenueOptIn,
  detailsMatch,
  guardSend,
  inDeskHours,
  type ApprovalExpectation,
  type ApprovalRecord,
  type SendContext,
} from './rules.js';

const EAT = 180;
const eat = (iso: string) => new Date(`${iso}:00+03:00`);
const NOON = eat('2026-12-04T12:00'); // Friday
const SLOT = eat('2026-12-04T20:00');

const details = { placeId: 'place-fake-1', slot: SLOT.toISOString(), windowFrom: SLOT.toISOString(), windowTo: SLOT.toISOString(), partySize: 6, tableName: 'Amani', notes: null };
const want: ApprovalExpectation = { userId: 'user-org', action: 'booking_send', targetTable: 'bookings', targetId: 'bk-1', details };
const approval = (over: Partial<ApprovalRecord> = {}): ApprovalRecord => ({
  id: 'ap-1',
  userId: 'user-org',
  action: 'booking_send',
  targetTable: 'bookings',
  targetId: 'bk-1',
  details: { ...details },
  expiresAt: new Date(NOON.getTime() + 30 * 60_000).toISOString(),
  usedAt: null,
  ...over,
});
const ctx = (over: Partial<SendContext> = {}): SendContext => ({
  venue: { exists: true, optedOut: false, paused: false, openNow: false },
  pauses: { agent: false, venue: false, city: false },
  attempt: 1,
  others: [],
  ...over,
});

describe('8.1 row 1: an approval exists, unexpired, with matching details', () => {
  it('passes for the exact tap', () => {
    expect(checkApproval(approval(), want, NOON)).toEqual({ ok: true });
  });

  it('key order does not matter, values do', () => {
    const reversed = Object.fromEntries(Object.entries(details).reverse());
    expect(canonicalJson(reversed)).toBe(canonicalJson(details));
    expect(detailsMatch(reversed, details)).toBe(true);
    expect(detailsMatch({ ...details, partySize: '6' as unknown as number }, details)).toBe(false);
  });

  it.each([
    ['no approval', null, 'no_approval'],
    ['an approval with no id', approval({ id: '' }), 'no_approval'],
    ['another action', approval({ action: 'booking_cancel' }), 'wrong_action'],
    ['another booking', approval({ targetId: 'bk-2' }), 'wrong_target'],
    ['another table', approval({ targetTable: 'plans' }), 'wrong_target'],
    ['another person', approval({ userId: 'user-x' }), 'wrong_user'],
    ['used once already', approval({ usedAt: NOON.toISOString() }), 'used'],
    ['expired exactly now', approval({ expiresAt: NOON.toISOString() }), 'expired'],
    ['different party size', approval({ details: { ...details, partySize: 8 } }), 'details_mismatch'],
    ['different time', approval({ details: { ...details, slot: eat('2026-12-04T21:00').toISOString() } }), 'details_mismatch'],
    ['different venue', approval({ details: { ...details, placeId: 'place-fake-9' } }), 'details_mismatch'],
    ['different name', approval({ details: { ...details, tableName: 'Zawadi' } }), 'details_mismatch'],
    ['different notes', approval({ details: { ...details, notes: 'window seat' } }), 'details_mismatch'],
    ['an extra key', approval({ details: { ...details, extra: 1 } }), 'details_mismatch'],
  ] as const)('refuses %s', (_name, a, reason) => {
    expect(checkApproval(a, want, NOON)).toEqual({ ok: false, reason });
  });
});

describe('8.1 row 2: the venue opted in, is not opted out, not paused', () => {
  it('passes with an opt-in row', () => expect(checkVenueOptIn({ exists: true, optedOut: false, paused: false })).toEqual({ ok: true }));
  it('fails without a row', () => expect(checkVenueOptIn({ exists: false, optedOut: false, paused: false })).toEqual({ ok: false, reason: 'no_opt_in' }));
  it('fails when opted out', () => expect(checkVenueOptIn({ exists: true, optedOut: true, paused: false })).toEqual({ ok: false, reason: 'venue_opted_out' }));
  it('fails when paused', () => expect(checkVenueOptIn({ exists: true, optedOut: false, paused: true })).toEqual({ ok: false, reason: 'venue_paused' }));
  it('the fallback is the self route', () => {
    expect(FALLBACKS.no_opt_in).toEqual(['self_whatsapp', 'call_self']);
    const r = checkBeforeSend({ approval: approval(), want, bookingId: 'bk-1', slot: SLOT, utcOffsetMinutes: EAT, ctx: ctx({ venue: { exists: false, optedOut: false, paused: false, openNow: true } }), now: NOON });
    expect(r).toEqual({ ok: false, reason: 'no_opt_in', fallback: ['self_whatsapp', 'call_self'] });
  });
});

describe('8.1 rows 3 and 4: two hours ahead, and quiet hours', () => {
  it('sends now inside 09:00 to 21:00', () => {
<<<<<<< HEAD
    expect(checkTiming(NOON, SLOT, false, EAT)).toEqual({ ok: true, sendAt: 'now' });
  });

  it('exactly 2 hours before passes; one minute later fails as too close', () => {
    expect(checkTiming(eat('2026-12-04T18:00'), SLOT, false, EAT)).toEqual({ ok: true, sendAt: 'now' });
    expect(checkTiming(eat('2026-12-04T18:01'), SLOT, true, EAT)).toEqual({ ok: false, reason: 'too_close' });
=======
    expect(checkTiming(NOON, SLOT, EAT)).toEqual({ ok: true, sendAt: 'now' });
  });

  it('exactly 2 hours before passes; one minute later fails as too close', () => {
    expect(checkTiming(eat('2026-12-04T18:00'), SLOT, EAT)).toEqual({ ok: true, sendAt: 'now' });
    expect(checkTiming(eat('2026-12-04T18:01'), SLOT, EAT)).toEqual({ ok: false, reason: 'too_close' });
>>>>>>> origin/main
    expect(FALLBACKS.too_close).toEqual(['call_self', 'walk_in']);
  });

  it('21:00 is outside the window; 20:59 is inside', () => {
    const tomorrow = eat('2026-12-05T20:00');
<<<<<<< HEAD
    expect(checkTiming(eat('2026-12-04T20:59'), tomorrow, false, EAT)).toEqual({ ok: true, sendAt: 'now' });
    expect(checkTiming(eat('2026-12-04T21:00'), tomorrow, false, EAT)).toEqual({ ok: true, sendAt: 'queued', at: eat('2026-12-05T09:00').toISOString() });
  });

  it('a venue that is open now may be asked late at night', () => {
    expect(checkTiming(eat('2026-12-04T22:30'), eat('2026-12-05T13:00'), true, EAT)).toEqual({ ok: true, sendAt: 'now' });
  });

  it('before 09:00 it queues for 09:00 the same day', () => {
    expect(checkTiming(eat('2026-12-04T07:15'), SLOT, false, EAT)).toEqual({ ok: true, sendAt: 'queued', at: eat('2026-12-04T09:00').toISOString() });
  });

  it('queues only if 09:00 still leaves 2 hours; else call yourself', () => {
    expect(checkTiming(eat('2026-12-04T07:00'), eat('2026-12-04T11:00'), false, EAT)).toEqual({ ok: true, sendAt: 'queued', at: eat('2026-12-04T09:00').toISOString() });
    expect(checkTiming(eat('2026-12-04T07:00'), eat('2026-12-04T10:59'), false, EAT)).toEqual({ ok: false, reason: 'closed_now' });
=======
    expect(checkTiming(eat('2026-12-04T20:59'), tomorrow, EAT)).toEqual({ ok: true, sendAt: 'now' });
    expect(checkTiming(eat('2026-12-04T21:00'), tomorrow, EAT)).toEqual({ ok: true, sendAt: 'queued', at: eat('2026-12-05T09:00').toISOString() });
  });

  it('K6: late at night it queues for 09:00, whether or not the venue is open', () => {
    expect(checkTiming(eat('2026-12-04T22:30'), eat('2026-12-05T13:00'), EAT)).toEqual({ ok: true, sendAt: 'queued', at: eat('2026-12-05T09:00').toISOString() });
  });

  it('before 09:00 it queues for 09:00 the same day', () => {
    expect(checkTiming(eat('2026-12-04T07:15'), SLOT, EAT)).toEqual({ ok: true, sendAt: 'queued', at: eat('2026-12-04T09:00').toISOString() });
  });

  it('queues only if 09:00 still leaves 2 hours; else call yourself', () => {
    expect(checkTiming(eat('2026-12-04T07:00'), eat('2026-12-04T11:00'), EAT)).toEqual({ ok: true, sendAt: 'queued', at: eat('2026-12-04T09:00').toISOString() });
    expect(checkTiming(eat('2026-12-04T07:00'), eat('2026-12-04T10:59'), EAT)).toEqual({ ok: false, reason: 'closed_now' });
>>>>>>> origin/main
    expect(FALLBACKS.closed_now).toEqual(['call_self']);
  });

  it('pilot (plan/12 K6 and K24): only inside desk hours, Thursday to Sunday 10:00 to 21:00', () => {
    // Friday noon: inside.
<<<<<<< HEAD
    expect(checkTiming(NOON, SLOT, false, EAT, PILOT_RULES)).toEqual({ ok: true, sendAt: 'now' });
    // Friday 09:30: inside 09:00-21:00 but before the desk opens; open-now does not widen it.
    expect(checkTiming(eat('2026-12-04T09:30'), SLOT, true, EAT, PILOT_RULES)).toEqual({ ok: true, sendAt: 'queued', at: eat('2026-12-04T10:00').toISOString() });
    // Monday noon for a Friday table: waits for Thursday 10:00.
    expect(checkTiming(eat('2026-11-30T12:00'), SLOT, false, EAT, PILOT_RULES)).toEqual({ ok: true, sendAt: 'queued', at: eat('2026-12-03T10:00').toISOString() });
    // Monday noon for a Monday evening table: no desk day in time.
    expect(checkTiming(eat('2026-11-30T12:00'), eat('2026-11-30T20:00'), false, EAT, PILOT_RULES)).toEqual({ ok: false, reason: 'closed_now' });
=======
    expect(checkTiming(NOON, SLOT, EAT, PILOT_RULES)).toEqual({ ok: true, sendAt: 'now' });
    // Friday 09:30: inside 09:00-21:00 but before the desk opens; open-now does not widen it.
    expect(checkTiming(eat('2026-12-04T09:30'), SLOT, EAT, PILOT_RULES)).toEqual({ ok: true, sendAt: 'queued', at: eat('2026-12-04T10:00').toISOString() });
    // Monday noon for a Friday table: waits for Thursday 10:00.
    expect(checkTiming(eat('2026-11-30T12:00'), SLOT, EAT, PILOT_RULES)).toEqual({ ok: true, sendAt: 'queued', at: eat('2026-12-03T10:00').toISOString() });
    // Monday noon for a Monday evening table: no desk day in time.
    expect(checkTiming(eat('2026-11-30T12:00'), eat('2026-11-30T20:00'), EAT, PILOT_RULES)).toEqual({ ok: false, reason: 'closed_now' });
>>>>>>> origin/main
  });

  it('desk hours: plan/03 10:00-23:00 every day; pilot Thu-Sun 10:00-21:00', () => {
    expect(inDeskHours(eat('2026-12-02T22:30'), EAT, PLAN03_RULES.deskHours)).toBe(true);
    expect(inDeskHours(eat('2026-12-02T12:00'), EAT, PILOT_RULES.deskHours)).toBe(false);
    expect(inDeskHours(eat('2026-12-06T20:59'), EAT, PILOT_RULES.deskHours)).toBe(true);
    expect(inDeskHours(eat('2026-12-06T21:00'), EAT, PILOT_RULES.deskHours)).toBe(false);
    expect(inDeskHours(eat('2026-12-04T09:59'), EAT, PLAN03_RULES.deskHours)).toBe(false);
  });
});

describe('8.1 row 5: attempt 1, 2 or 3; attempt 4 goes to the desk', () => {
  it.each([1, 2, 3])('attempt %i passes', (n) => expect(checkAttempt(n)).toEqual({ ok: true }));
  it.each([0, 4, 5, 1.5])('attempt %s fails', (n) => expect(checkAttempt(n)).toEqual({ ok: false, reason: 'attempt_limit' }));
  it('the fallback is the human desk', () => {
    expect(checkContext('bk-1', ctx({ attempt: 4 }))).toEqual({ ok: false, reason: 'attempt_limit', fallback: ['desk'] });
  });
});

describe('8.1 row 6: no pause switch', () => {
  it('passes with none', () => expect(checkPauses({ agent: false, venue: false, city: false })).toEqual({ ok: true }));
  it.each([
    [{ agent: true, venue: false, city: false }, 'agent_paused'],
    [{ agent: false, venue: true, city: false }, 'venue_paused_by_ops'],
    [{ agent: false, venue: false, city: true }, 'city_paused'],
  ] as const)('fails for %o', (p, reason) => {
    expect(checkPauses(p)).toEqual({ ok: false, reason });
    expect(FALLBACKS[reason]).toEqual(['self_whatsapp', 'call_self']);
  });
});

describe('one attempt per Plan, and one hold per Plan (GD-5)', () => {
  it('passes with no other attempt, or only finished ones', () => {
    expect(checkOnePerPlan('bk-2', 'request', [])).toEqual({ ok: true });
    for (const state of ['declined', 'expired', 'withdrawn', 'send_failed', 'cancelled_by_venue', 'venue_opted_out']) {
      expect(checkOnePerPlan('bk-2', 'request', [{ bookingId: 'bk-1', kind: 'request', state }])).toEqual({ ok: true });
    }
  });

  it('fix1 finding 11: a draft that was never sent does not block the next request', () => {
    expect(checkOnePerPlan('bk-2', 'request', [{ bookingId: 'bk-1', kind: 'request', state: 'draft' }])).toEqual({ ok: true });
  });

  it('refuses a second request while one is open, including one waiting after no reply', () => {
    for (const state of ['sent', 'waiting', 'clarifying', 'counter_offered', 'no_reply', 'human_review']) {
      expect(checkOnePerPlan('bk-2', 'request', [{ bookingId: 'bk-1', kind: 'request', state }])).toEqual({ ok: false, reason: 'another_attempt_active' });
    }
  });

  it('allows one replacement request beside a confirmed table (the swap of plan/12 2.5)', () => {
    expect(checkOnePerPlan('bk-2', 'request', [{ bookingId: 'bk-1', kind: 'request', state: 'confirmed' }])).toEqual({ ok: true });
    // But not a second replacement while the first is still open.
    expect(
      checkOnePerPlan('bk-3', 'request', [
        { bookingId: 'bk-1', kind: 'request', state: 'confirmed' },
        { bookingId: 'bk-2', kind: 'request', state: 'sent' },
      ]),
    ).toEqual({ ok: false, reason: 'another_attempt_active' });
  });

  it('one hold per Plan: a second hold is refused, and a request is refused while a hold is live', () => {
    expect(checkOnePerPlan('h-2', 'hold', [{ bookingId: 'h-1', kind: 'hold', state: 'held' }])).toEqual({ ok: false, reason: 'another_hold_active' });
    expect(checkOnePerPlan('h-2', 'hold', [{ bookingId: 'h-1', kind: 'hold', state: 'sent' }])).toEqual({ ok: false, reason: 'another_hold_active' });
    expect(checkOnePerPlan('bk-2', 'request', [{ bookingId: 'h-1', kind: 'hold', state: 'held' }])).toEqual({ ok: false, reason: 'another_attempt_active' });
    // A released hold (withdrawn) no longer counts.
    expect(checkOnePerPlan('h-2', 'hold', [{ bookingId: 'h-1', kind: 'hold', state: 'withdrawn' }])).toEqual({ ok: true });
  });

  it('ignores itself in the list', () => {
    expect(checkOnePerPlan('bk-1', 'request', [{ bookingId: 'bk-1', kind: 'request', state: 'sent' }])).toEqual({ ok: true });
  });
});

describe('checkBeforeSend runs every 8.1 check, approval first', () => {
  const base = { approval: approval(), want, bookingId: 'bk-1', slot: SLOT, utcOffsetMinutes: EAT, ctx: ctx(), now: NOON };

  it('passes and says when to send', () => {
    expect(checkBeforeSend(base)).toEqual({ ok: true, sendAt: 'now' });
  });

  it('no approval is refused before anything else, with no fallback offered', () => {
    expect(checkBeforeSend({ ...base, approval: null, ctx: ctx({ attempt: 9, pauses: { agent: true, venue: true, city: true } }) })).toEqual({ ok: false, reason: 'no_approval', fallback: [] });
  });

  it('an approval for different details is refused even when everything else passes', () => {
    expect(checkBeforeSend({ ...base, approval: approval({ details: { ...details, partySize: 7 } }) })).toEqual({ ok: false, reason: 'details_mismatch', fallback: [] });
  });

  it('order after the approval: attempts, one per plan, pauses, opt-in, then the clock', () => {
    const all = ctx({ attempt: 4, others: [{ bookingId: 'x', kind: 'request', state: 'sent' }], pauses: { agent: true, venue: false, city: false }, venue: { exists: false, optedOut: false, paused: false, openNow: false } });
    expect(checkBeforeSend({ ...base, ctx: all })).toMatchObject({ reason: 'attempt_limit' });
    expect(checkBeforeSend({ ...base, ctx: { ...all, attempt: 1 } })).toMatchObject({ reason: 'another_attempt_active' });
    expect(checkBeforeSend({ ...base, ctx: { ...all, attempt: 1, others: [] } })).toMatchObject({ reason: 'agent_paused' });
    expect(checkBeforeSend({ ...base, ctx: { ...all, attempt: 1, others: [], pauses: { agent: false, venue: false, city: false } } })).toMatchObject({ reason: 'no_opt_in' });
    expect(checkBeforeSend({ ...base, now: eat('2026-12-04T19:00'), approval: approval({ expiresAt: eat('2026-12-04T19:30').toISOString() }) })).toMatchObject({ reason: 'too_close' });
  });
});

describe('guardSend: the last check before each message leaves', () => {
  const okCtx = { venue: { exists: true, optedOut: false, paused: false }, pauses: { agent: false, venue: false, city: false } };
  it('passes with an approval inside the budget', () => expect(guardSend({ approvalId: 'ap-1', sequence: 1 }, okCtx)).toEqual({ ok: true }));
  it('refuses without an approval', () => expect(guardSend({ approvalId: null, sequence: 1 }, okCtx)).toEqual({ ok: false, reason: 'no_approval' }));
  it('refuses a seventh message', () => {
    expect(guardSend({ approvalId: 'ap-1', sequence: MESSAGE_BUDGET }, okCtx)).toEqual({ ok: true });
    expect(guardSend({ approvalId: 'ap-1', sequence: MESSAGE_BUDGET + 1 }, okCtx)).toEqual({ ok: false, reason: 'over_budget' });
  });
  it('refuses after the venue said stop, or under a pause that came on since the tap', () => {
    expect(guardSend({ approvalId: 'ap-1', sequence: 2 }, { ...okCtx, venue: { exists: true, optedOut: true, paused: false } })).toEqual({ ok: false, reason: 'venue_opted_out' });
    expect(guardSend({ approvalId: 'ap-1', sequence: 2 }, { ...okCtx, pauses: { agent: false, venue: false, city: true } })).toEqual({ ok: false, reason: 'city_paused' });
  });
});

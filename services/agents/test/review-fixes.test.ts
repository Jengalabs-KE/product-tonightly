/**
 * Tests added by the review of 30 Nov 2026 (README, "Review notes").
 * Each one failed before its fix. Rules are from plan/03-ai-and-agents.md.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { buildRecordings } from '../eval/run.js';
import { EVAL_NOW } from '../eval/cases.js';
import { AuditLog } from '../src/audit/log.js';
import { BookingAgent, BookingError, type BookingRequest } from '../src/booking/agent.js';
import { PLACES } from '../src/fixtures/places.js';
import { Finder } from '../src/finder/router.js';
import { BudgetBreaker, UserQuota } from '../src/finder/limits.js';
import { ApprovalError, TapRegistry, type TapAction } from '../src/guardrails/approval.js';
import { checkPlace } from '../src/guardrails/hard-limits.js';
import { FixtureProvider } from '../src/model/fixture-provider.js';
import { PlanManager, type PlanMember } from '../src/plan/manager.js';
import { createMockTools, type MockTools } from '../src/tools/mocks/index.js';
import { NO_LIMITS, type HardLimits, type UserContext } from '../src/types.js';
import { ManualClock, NAIROBI } from '../src/util/clock.js';
import { CounterIds } from '../src/util/ids.js';

const ORG = 'u_org';
let clock: ManualClock;
let ids: CounterIds;
let tools: MockTools;
let taps: TapRegistry;
let audit: AuditLog;
let agent: BookingAgent;

const req = (over: Partial<BookingRequest> = {}): BookingRequest => ({
  planId: 'plan_1',
  organiserId: ORG,
  venueId: 'pl_009',
  start: '2026-12-04T17:00:00Z', // Fri 8pm Nairobi
  windowFrom: '2026-12-04T16:30:00Z',
  windowTo: '2026-12-04T18:00:00Z',
  partySize: 6,
  guestFirstName: 'Amani',
  ...over,
});

/** What the app does when the organiser taps: issue an approval for exactly what the sheet showed. */
const tap = (id: string, action: TapAction = 'send_booking_request', userId = ORG, extra?: Parameters<BookingAgent['approvalScope']>[2]) =>
  taps.issue({ userId, action, subjectId: id, scope: agent.approvalScope(id, action, extra) }).id;

function makeAgent(opts: { payments?: 'off' | 'sandbox' } = {}) {
  agent = new BookingAgent({ tools, taps: taps.verifier(), audit, clock, ids, model: new FixtureProvider({}), payments: opts.payments });
}

beforeEach(() => {
  clock = new ManualClock('2026-12-03T11:00:00Z'); // Thursday 2pm
  ids = new CounterIds();
  tools = createMockTools(clock, ids);
  taps = new TapRegistry(clock, ids);
  audit = new AuditLog(clock);
  makeAgent();
});

describe('review: counter-offers always need the organiser', () => {
  it('a counter-offer inside the approved window is not accepted by the agent', async () => {
    const b = await agent.create(req());
    await agent.handle(b.id, { type: 'user_tap', approvalId: tap(b.id) });
    await agent.handle(b.id, { type: 'venue_reply', text: 'We can do 9pm instead' });
    expect(b.state).toBe('counter_offer');
    expect(tools.whatsapp.sent).toHaveLength(1); // only the request; nothing said to the venue
    expect(tools.notifier.sent.at(-1)!.buttons).toContain('Accept');
    await agent.handle(b.id, { type: 'venue_reply', text: 'YES' });
    expect(b.state).not.toBe('confirmed');
  });

  it('the counter-offer hold reminds at 10 minutes and releases at 15', async () => {
    const b = await agent.create(req());
    await agent.handle(b.id, { type: 'user_tap', approvalId: tap(b.id) });
    await agent.handle(b.id, { type: 'venue_reply', text: 'We can do 9pm instead' });
    clock.advanceMinutes(10);
    await agent.tick();
    expect(tools.notifier.sent.at(-1)!.text).toMatch(/still holding/i);
    clock.advanceMinutes(5);
    await agent.tick();
    expect(b.state).toBe('stalled');
    expect(tools.whatsapp.sent.at(-1)!.text).toMatch(/release/i);
  });

  it('an approval for an old counter time cannot accept a new one', async () => {
    const b = await agent.create(req());
    await agent.handle(b.id, { type: 'user_tap', approvalId: tap(b.id) });
    await agent.handle(b.id, { type: 'venue_reply', text: 'We can do 9pm instead' });
    const stale = taps.issue({ userId: ORG, action: 'accept_counter_offer', subjectId: b.id, scope: { venueId: 'pl_009', start: '2026-12-04T19:30:00.000Z', partySize: 6 } }).id;
    await expect(agent.handle(b.id, { type: 'accept_counter', approvalId: stale })).rejects.toThrow(ApprovalError);
    await agent.handle(b.id, { type: 'accept_counter', approvalId: tap(b.id, 'accept_counter_offer') });
    expect(b.state).toBe('confirming');
    await agent.handle(b.id, { type: 'venue_reply', text: 'YES' });
    expect(b.state).toBe('confirmed');
    expect(b.request.start).toBe('2026-12-04T18:00:00.000Z');
  });

  it('partner: accepting a counter-offer is not "confirmed" when the partner refuses the booking', async () => {
    tools.availability.slotsByVenue.set('partner:acacia', [{ start: '2026-12-04T19:00:00Z', partySize: 8 }]);
    const b = await agent.create(req({ venueId: 'pl_050' }));
    await agent.handle(b.id, { type: 'user_tap', approvalId: tap(b.id) });
    expect(b.state).toBe('counter_offer');
    tools.availability.refuseBookings = true;
    await agent.handle(b.id, { type: 'accept_counter', approvalId: tap(b.id, 'accept_counter_offer') });
    expect(b.state).not.toBe('confirmed');
    expect(b.reference).toBeUndefined();
  });
});

describe('review: approvals match what the organiser saw', () => {
  it('a send approval for different details is refused', async () => {
    const b = await agent.create(req());
    const wrong = taps.issue({ userId: ORG, action: 'send_booking_request', subjectId: b.id, scope: { ...agent.approvalScope(b.id, 'send_booking_request'), partySize: 2 } }).id;
    await expect(agent.handle(b.id, { type: 'user_tap', approvalId: wrong })).rejects.toThrow(/does not match/);
    expect(tools.whatsapp.sent).toHaveLength(0);
  });

  it('a tap with no details at all is refused', async () => {
    const b = await agent.create(req());
    const bare = taps.issue({ userId: ORG, action: 'send_booking_request', subjectId: b.id }).id;
    await expect(agent.handle(b.id, { type: 'user_tap', approvalId: bare })).rejects.toThrow(/does not match/);
  });

  it('an approval to try one alternative cannot be used for another venue', async () => {
    const b = await agent.create(req());
    await agent.handle(b.id, { type: 'user_tap', approvalId: tap(b.id) });
    await agent.handle(b.id, { type: 'venue_reply', text: 'We are full' });
    const [first, second] = b.alternatives;
    expect(second).toBeDefined();
    const forFirst = tap(b.id, 'send_booking_request', ORG, { venueId: first });
    await expect(agent.handle(b.id, { type: 'pick_alternative', venueId: second!, approvalId: forFirst })).rejects.toThrow(/does not match/);
  });
});

describe('review: before anything is sent (plan 03, 8.1)', () => {
  it('a fourth booking attempt for the same plan goes to a person and sends nothing', async () => {
    for (let i = 0; i < 3; i++) await agent.create(req());
    const fourth = await agent.create(req());
    expect(fourth.state).toBe('human_help');
    expect(tools.whatsapp.sent).toHaveLength(0);
  });

  it('less than 2 hours before the booking, WhatsApp is not offered', async () => {
    clock.set('2026-12-04T15:30:00Z'); // 6:30pm for 8pm
    const b = await agent.create(req());
    expect(b.state).toBe('call_yourself');
    expect(tools.whatsapp.sent).toHaveLength(0);
  });

  it('a tap that arrives inside the last 2 hours sends nothing', async () => {
    clock.set('2026-12-04T14:55:00Z'); // 2h05m before
    const b = await agent.create(req());
    expect(b.state).toBe('awaiting_tap');
    const t = tap(b.id);
    clock.advanceMinutes(10); // the tap lands 1h55m before
    await agent.handle(b.id, { type: 'user_tap', approvalId: t });
    expect(tools.whatsapp.sent).toHaveLength(0);
    expect(b.state).toBe('call_yourself');
  });

  it('alternatives respect the group\'s hard limits', async () => {
    const limits: HardLimits = { ...NO_LIMITS, diet: ['halal'] };
    const b = await agent.create(req({ limits }));
    await agent.handle(b.id, { type: 'user_tap', approvalId: tap(b.id) });
    await agent.handle(b.id, { type: 'venue_reply', text: 'We are full' });
    expect(b.alternatives.length).toBeGreaterThan(0);
    for (const id of b.alternatives) expect(checkPlace(PLACES.find((p) => p.id === id)!, limits).ok).toBe(true);
  });
});

describe('review: timers (plan 03, 8.3)', () => {
  it('peak runs to 11pm on Thursday to Saturday', async () => {
    clock.set('2026-12-04T19:15:00Z'); // Fri 10:15pm
    const b = await agent.create(req({ start: '2026-12-05T17:00:00Z', windowFrom: '2026-12-05T16:30:00Z', windowTo: '2026-12-05T18:00:00Z' }));
    await agent.handle(b.id, { type: 'user_tap', approvalId: tap(b.id) });
    clock.advanceMinutes(20);
    await agent.tick();
    expect(b.state).toBe('followed_up');
  });

  it('a same-day request made after 4pm uses the peak window', async () => {
    clock.set('2026-12-07T13:30:00Z'); // Mon 4:30pm
    const b = await agent.create(req({ start: '2026-12-07T18:00:00Z', windowFrom: '2026-12-07T17:30:00Z', windowTo: '2026-12-07T18:30:00Z' }));
    await agent.handle(b.id, { type: 'user_tap', approvalId: tap(b.id) });
    clock.advanceMinutes(20);
    await agent.tick();
    expect(b.state).toBe('followed_up');
  });
});

describe('review: sending, retries and duplicates (plan 03, 8.4)', () => {
  it('a temporary failure is retried at 10 s and 60 s, and the request goes out once', async () => {
    tools.whatsapp.failNext = ['temporary', 'temporary'];
    const b = await agent.create(req());
    await agent.handle(b.id, { type: 'user_tap', approvalId: tap(b.id) });
    expect(b.state).toBe('sending');
    clock.advanceMinutes(10 / 60);
    await agent.tick();
    expect(b.state).toBe('sending');
    clock.advanceMinutes(1);
    await agent.tick();
    expect(b.state).toBe('waiting_reply');
    expect(tools.whatsapp.sent).toHaveLength(1);
  });

  it('three failed retries end in send_failed with do-it-yourself options', async () => {
    tools.whatsapp.failNext = ['temporary', 'temporary', 'temporary', 'temporary'];
    const b = await agent.create(req());
    await agent.handle(b.id, { type: 'user_tap', approvalId: tap(b.id) });
    for (const m of [10 / 60, 1, 5]) {
      clock.advanceMinutes(m);
      await agent.tick();
    }
    expect(b.state).toBe('send_failed');
    expect(tools.notifier.sent.at(-1)!.buttons).toContain('Message the venue');
  });

  it('a permanent failure is not retried', async () => {
    tools.whatsapp.failNext = ['permanent'];
    const b = await agent.create(req());
    await agent.handle(b.id, { type: 'user_tap', approvalId: tap(b.id) });
    expect(b.state).toBe('send_failed');
    expect(b.timers).toHaveLength(0);
  });

  it('every outbound message has its own idempotency key', async () => {
    const b = await agent.create(req());
    await agent.handle(b.id, { type: 'user_tap', approvalId: tap(b.id) });
    await agent.handle(b.id, { type: 'venue_reply', text: 'What name?', messageId: 'in_1' });
    const keys = tools.whatsapp.sent.map((m) => m.idempotencyKey);
    expect(keys.every(Boolean)).toBe(true);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('the same inbound webhook twice is handled once', async () => {
    const b = await agent.create(req());
    await agent.handle(b.id, { type: 'user_tap', approvalId: tap(b.id) });
    await agent.handle(b.id, { type: 'venue_reply', text: 'What name?', messageId: 'in_1' });
    await agent.handle(b.id, { type: 'venue_reply', text: 'What name?', messageId: 'in_1' });
    expect(tools.whatsapp.sent).toHaveLength(2);
  });

  it('a second yes after confirmation does not crash', async () => {
    const b = await agent.create(req());
    await agent.handle(b.id, { type: 'user_tap', approvalId: tap(b.id) });
    await agent.handle(b.id, { type: 'venue_reply', text: 'YES' });
    await agent.handle(b.id, { type: 'venue_reply', text: 'Yes confirmed' });
    expect(b.state).toBe('confirmed');
  });
});

describe('review: deposits at MVP (plan 03, 8.5 and 9.2)', () => {
  const askDeposit = async (amount = '2,000') => {
    const b = await agent.create(req());
    await agent.handle(b.id, { type: 'user_tap', approvalId: tap(b.id) });
    await agent.handle(b.id, { type: 'venue_reply', text: `Booked, but we need a deposit of KES ${amount} to till 123456. Refundable up to 24 hours before.` });
    return b;
  };

  it('by default no payment request is ever made; the organiser pays the venue and taps "I\'ve paid"', async () => {
    const b = await askDeposit();
    expect(b.state).toBe('deposit_requested');
    expect(tools.notifier.sent.at(-1)!.text).toMatch(/does not handle this payment/);
    await expect(
      agent.handle(b.id, { type: 'pay_deposit', payerId: ORG, payerRef: 'payer:1', approvalId: tap(b.id, 'pay') }),
    ).rejects.toThrow(BookingError);
    expect(tools.mpesa.requests).toHaveLength(0);
    await agent.handle(b.id, { type: 'deposit_paid_self', approvalId: tap(b.id, 'report_paid') });
    expect(b.state).toBe('confirming');
    expect(tools.mpesa.requests).toHaveLength(0);
    await agent.handle(b.id, { type: 'venue_reply', text: 'YES' });
    expect(b.state).toBe('confirmed');
  });

  it('sandbox: the pay tap must match the amount and till shown', async () => {
    makeAgent({ payments: 'sandbox' });
    const b = await askDeposit();
    const wrong = taps.issue({ userId: ORG, action: 'pay', subjectId: b.id, scope: { amountKes: 2000, payeeTill: '999999' } }).id;
    await expect(agent.handle(b.id, { type: 'pay_deposit', payerId: ORG, payerRef: 'payer:1', approvalId: wrong })).rejects.toThrow(/does not match/);
    await agent.handle(b.id, { type: 'pay_deposit', payerId: ORG, payerRef: 'payer:1', approvalId: tap(b.id, 'pay') });
    expect(tools.mpesa.requests).toHaveLength(1);
  });

  it('sandbox: a deposit over KSh 20,000 goes to a person', async () => {
    makeAgent({ payments: 'sandbox' });
    const b = await askDeposit('25,000');
    expect(b.state).toBe('human_help');
  });
});

describe('review: Square up never pushes money to a person (plan 03, 9.1 and 9.2)', () => {
  const members = (n: number): PlanMember[] =>
    Array.from({ length: n }, (_, i) => ({ id: i === 0 ? ORG : `u_m${i}`, alias: `Friend ${i + 1}`, status: 'in' as const }));

  it('members pay in their own M-Pesa and tap "I\'ve paid"; the payer confirms; no STK push', async () => {
    const pm = new PlanManager({ tools, taps: taps.verifier(), audit, clock, ids, model: new FixtureProvider({}), venue: { messageVenue: async () => true, bookedPartySize: () => undefined }, replan: { startReplan: async () => undefined } });
    const plan = await pm.lock({ organiserId: ORG, title: 'Friday', venue: { id: 'pl_009', name: 'Savanna Smoke', area: 'Karen' }, start: '2026-12-04T17:00:00Z', end: '2026-12-04T20:00:00Z', members: members(3) });
    await pm.handle(plan.id, { type: 'square_up', totalKes: 3000, paidById: ORG, payToRef: 'payee:org', split: 'even' });
    expect(tools.notifier.sent.at(-1)!.text).toMatch(/own M-Pesa/);
    const approvalId = taps.issue({ userId: 'u_m1', action: 'report_paid', subjectId: plan.id, scope: { amountKes: 1000 } }).id;
    await pm.handle(plan.id, { type: 'pay_share', memberId: 'u_m1', approvalId });
    expect(tools.mpesa.requests).toHaveLength(0);
    expect(plan.squareUp!.shares[0]!.status).toBe('payment_sent');
    await expect(pm.handle(plan.id, { type: 'share_paid', memberId: 'u_m1', confirmedBy: 'u_m2' })).rejects.toThrow(/payer/);
    await pm.handle(plan.id, { type: 'share_paid', memberId: 'u_m1', confirmedBy: ORG });
    expect(plan.squareUp!.shares[0]!.status).toBe('paid');
  });
});

describe('review: finder caps and cache', () => {
  const user = (id: string, limits: Partial<HardLimits> = {}): UserContext => ({
    userId: id,
    city: 'Nairobi',
    channel: 'app',
    limits: { ...NO_LIMITS, ...limits },
    signedIn: true,
    phoneVerified: false,
  });
  function finderSetup(breaker?: (c: ManualClock) => BudgetBreaker) {
    const c = new ManualClock(EVAL_NOW);
    const i = new CounterIds();
    const t = createMockTools(c, i);
    const finder = new Finder({ model: new FixtureProvider(buildRecordings()), tools: t, clock: c, ids: i, audit: new AuditLog(c), breaker: breaker?.(c) });
    return { finder, tools: t };
  }

  it('a cached answer never breaks a lower budget in the same band', async () => {
    const { finder } = finderSetup();
    const first = await finder.ask(user('u1', { budgetMaxKes: 1500 }), 'best biryani near Parklands');
    expect(first.kind === 'options' && first.options.some((o) => (o.priceFromKes ?? 0) > 1100)).toBe(true);
    const second = await finder.ask(user('u2', { budgetMaxKes: 1100 }), 'best biryani near Parklands');
    expect(second.kind).toBe('options');
    if (second.kind === 'options') for (const o of second.options) expect(o.priceFromKes ?? 0).toBeLessThanOrEqual(1100);
  });

  it('the daily breaker holds when requests run at the same time', async () => {
    const { finder, tools: t } = finderSetup((c) => new BudgetBreaker(c, NAIROBI, { search: 1, pages: 1, tier_s: 1 }));
    (finder.breaker as BudgetBreaker).setSpent('search', 0.995);
    await Promise.all([finder.ask(user('u1'), 'sushi in Westlands'), finder.ask(user('u2'), 'sushi in Westlands')]);
    expect(t.web.calls).toHaveLength(1);
  });

  it('a user over $0.50 of Tilly spend this month gets data and cache only', async () => {
    const { finder, tools: t } = finderSetup();
    (finder.quota as UserQuota).setMonthSpent('u1', 0.497); // a live web Ask books about $0.007
    const a = await finder.ask(user('u1'), 'sushi in Westlands');
    expect(a.levelReached).toBe(1);
    expect(t.web.calls).toHaveLength(0);
    expect(a.kind === 'options' || a.kind === 'no_results' ? a.notes.join(' ') : '').toMatch(/this month/);
  });

  it('spend from every request counts toward the monthly cap', async () => {
    const { finder } = finderSetup();
    await finder.ask(user('u1'), 'sushi in Westlands');
    expect((finder.quota as UserQuota).monthSpent('u1')).toBeGreaterThan(0.005); // one search at least
  });
});

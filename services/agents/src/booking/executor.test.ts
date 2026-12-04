/**
 * The booking executor (B29 part 2): approvals spent only for a send that goes, covered sends checked against the
 * spent request approval, guardSend before every send, the write order, retries under the same key, and repeats
 * that change nothing. The gateway here is a small fake; `tests/fake-venues/sim.test.ts` runs the real simulator.
 */
import { describe, expect, it } from 'vitest';
import { FixtureProvider } from '../model/fixture-provider.js';
import { BookingExecutor, MemoryApprovals, MemoryBookingStore, MemoryEffects, MemoryTimers, VersionConflict } from './executor.js';
import { composeVenueMessage, type GatewayPort, type GatewaySendResult, type OutboundRequest } from './gateway-port.js';
import { readVenueReply, readerRecordKey } from './read-reply.js';
import type { ApprovalRecord, SendContext } from './rules.js';
import { createBooking, requestApprovalDetails, type Booking } from './state-machine.js';

const MIN = 60_000;
const t0 = new Date('2026-12-04T09:00:00.000Z'); // 12:00 in Nairobi, Friday
const slot = '2026-12-04T17:00:00.000Z'; // 20:00

class FakeGateway implements GatewayPort {
  readonly sent: OutboundRequest[] = [];
  readonly results: GatewaySendResult[] = [];
  private seq = 0;
  private readonly byKey = new Map<string, string>();
  async send(req: OutboundRequest): Promise<GatewaySendResult> {
    const forced = this.results.shift();
    if (forced) return forced;
    const prev = this.byKey.get(req.key);
    if (prev) return { status: 'accepted', messageId: prev, repeat: true };
    this.sent.push(req);
    const id = `wamid.T${++this.seq}`;
    this.byKey.set(req.key, id);
    return { status: 'accepted', messageId: id };
  }
}

function setup(opts: { paused?: boolean } = {}) {
  const store = new MemoryBookingStore();
  const approvals = new MemoryApprovals();
  const timers = new MemoryTimers();
  const effects = new MemoryEffects();
  const gateway = new FakeGateway();
  const facts = { venue: { exists: true, optedOut: false, paused: !!opts.paused }, pauses: { agent: false, venue: false, city: false } };
  const ctx: SendContext = { venue: { ...facts.venue, paused: false, openNow: true }, pauses: facts.pauses, attempt: 1, others: [] };
  const executor = new BookingExecutor({
    store,
    approvals,
    gateway,
    timers,
    effects,
    facts: { sendFacts: () => facts, sendContext: () => ctx },
    reader: (i) => readVenueReply(new FixtureProvider({}), i),
  });
  const b = createBooking({ id: 'bk-ex-1', planId: 'plan-ex', organiserId: 'user-ex', attempt: 1, details: { placeId: 'place-ex', slot, windowFrom: slot, windowTo: new Date(new Date(slot).getTime() + 60 * MIN).toISOString(), partySize: 6, tableName: 'Amani', notes: null } });
  store.insert(b);
  let n = 0;
  const tap = (action: ApprovalRecord['action'], details: ApprovalRecord['details'], over: Partial<ApprovalRecord> = {}) =>
    approvals.add({ id: `ap-ex-${++n}`, userId: 'user-ex', action, targetTable: 'bookings', targetId: b.id, details, expiresAt: new Date(t0.getTime() + 30 * MIN).toISOString(), usedAt: null, ...over });
  const load = (): Booking => store.load(b.id)!;
  const approve = async (at = t0) => {
    const ap = tap('booking_send', requestApprovalDetails(b));
    const r = await executor.dispatch(b.id, { type: 'approve', approval: ap, ctx }, at);
    return { ap, r };
  };
  /** Fires every timer due by `until`, in order. */
  const fireUntil = async (until: Date) => {
    for (let t = timers.nextDue(); t && new Date(t.dueAt) <= until; t = timers.nextDue()) {
      timers.markFired(t.id, new Date(t.dueAt));
      await executor.fireTimer(b.id, t.id, new Date(t.dueAt));
    }
  };
  return { store, approvals, timers, effects, gateway, executor, b, tap, load, approve, fireUntil, ctx, facts };
}

describe('the request', () => {
  it('goes out once as the request template, spends its approval for the request key, and writes its rows', async () => {
    const s = setup();
    const { ap, r } = await s.approve();
    expect(r.map((x) => `${x.event}:${x.outcome}:${x.state}`)).toEqual(['approve:moved:approved', 'send_started:moved:sending', 'send_accepted:moved:sent']);
    const b = s.load();
    expect(s.gateway.sent).toHaveLength(1);
    expect(s.gateway.sent[0]).toMatchObject({ key: b.requestKey, step: 'request', message: { type: 'template', name: 'venue_booking_request', vars: ['6', 'Fri 4 Dec', '8pm', '8pm to 9pm', 'Amani'] } });
    expect(s.approvals.get(ap.id)).toMatchObject({ usedForKey: b.requestKey });
    expect(s.approvals.get(ap.id)!.usedAt).not.toBeNull();
    expect(s.store.outbound(b.requestKey!)).toMatchObject({ status: 'accepted', waMessageId: 'wamid.T1', approvalId: ap.id, coveredBy: 'booking_send' });
    expect(s.store.agentActions).toEqual([expect.objectContaining({ kind: 'send', key: b.requestKey, approvalId: ap.id, coveredBy: 'booking_send' })]);
    // One booking_events row per moved step.
    expect(s.store.events.map((e) => `${e.fromState}>${e.toState}`)).toEqual(['draft>approved', 'approved>sending', 'sending>sent']);
    // Timers are in the job table.
    expect(s.timers.jobs.map((j) => j.kind).sort()).toEqual(['final_window', 'hard_stop', 'not_delivered', 'reply_window']);
  });

  it('a refused tap (other details) leaves the approval unspent and logs the refusal; nothing is sent', async () => {
    const s = setup();
    const ap = s.tap('booking_send', { ...requestApprovalDetails(s.b), partySize: 9 });
    const r = await s.executor.dispatch(s.b.id, { type: 'approve', approval: ap, ctx: s.ctx }, t0);
    expect(r[0]).toMatchObject({ outcome: 'refused', reason: 'details_mismatch' });
    expect(s.approvals.get(ap.id)!.usedAt).toBeNull();
    expect(s.gateway.sent).toHaveLength(0);
    expect(s.store.agentActions).toEqual([expect.objectContaining({ kind: 'refusal', approvalId: ap.id, reason: 'details_mismatch' })]);
    expect(s.load().version).toBe(0);
  });

  it('an approval not on file is no approval, whatever the event carries', async () => {
    const s = setup();
    const ghost: ApprovalRecord = { id: 'ap-not-stored', userId: 'user-ex', action: 'booking_send', targetTable: 'bookings', targetId: s.b.id, details: requestApprovalDetails(s.b), expiresAt: new Date(t0.getTime() + 30 * MIN).toISOString(), usedAt: null };
    const r = await s.executor.dispatch(s.b.id, { type: 'approve', approval: ghost, ctx: s.ctx }, t0);
    expect(r[0]).toMatchObject({ outcome: 'refused', reason: 'no_approval' });
    expect(s.gateway.sent).toHaveLength(0);
  });

  it('a stale copy of a spent approval is refused: the stored row decides', async () => {
    const s = setup();
    const ap = s.tap('booking_send', requestApprovalDetails(s.b), { usedAt: t0.toISOString() });
    const r = await s.executor.dispatch(s.b.id, { type: 'approve', approval: { ...ap, usedAt: null }, ctx: s.ctx }, t0);
    expect(r[0]).toMatchObject({ outcome: 'refused', reason: 'used' });
  });

  it('guardSend refuses a send to a paused venue: nothing goes, the approval stays unspent, the organiser gets a self route', async () => {
    const s = setup({ paused: true });
    const { ap, r } = await s.approve();
    expect(r.map((x) => x.state)).toEqual(['approved', 'sending', 'send_failed']);
    expect(s.gateway.sent).toHaveLength(0);
    expect(s.approvals.get(ap.id)!.usedAt).toBeNull();
    expect(s.store.agentActions[0]).toMatchObject({ kind: 'refusal', reason: 'guard: venue_paused' });
    expect(s.store.outboundRows[0]).toMatchObject({ status: 'refused' });
    expect(s.effects.rows.map((x) => x.action.type)).toContain('offer_self_route');
  });

  it('a temporary failure is retried under the same key with the same words; the approval is spent once', async () => {
    const s = setup();
    s.gateway.results.push({ status: 'failed_temp', detail: 'HTTP 503' });
    const { ap } = await s.approve();
    expect(s.load().state).toBe('sending');
    const retry = s.timers.jobs.find((j) => j.kind === 'send_retry')!;
    await s.fireUntil(new Date(retry.dueAt));
    const b = s.load();
    expect(b.state).toBe('sent');
    expect(s.gateway.sent).toHaveLength(1);
    expect(s.gateway.sent[0]!.key).toBe(b.requestKey);
    expect(s.store.agentActions.filter((a) => a.kind === 'send').map((a) => a.reason ?? 'first')).toEqual(['first', 'retry']);
    expect(s.approvals.get(ap.id)!.usedForKey).toBe(b.requestKey);
  });

  it('a permanent gateway failure ends in send_failed with a self route', async () => {
    const s = setup();
    s.gateway.results.push({ status: 'failed_perm', reason: 'opted_out: recipient sent STOP' });
    await s.approve();
    expect(s.load().state).toBe('send_failed');
    expect(s.effects.rows.map((x) => x.action.type)).toEqual(expect.arrayContaining(['flag_venue_ops', 'notify_organiser', 'offer_self_route']));
  });
});

describe('covered sends (DESIGN: a covered send goes under the spent request approval)', () => {
  it('the follow-up goes under the request approval, names coveredBy and that approval, and spends nothing more', async () => {
    const s = setup();
    const { ap } = await s.approve();
    await s.fireUntil(new Date(t0.getTime() + 30 * MIN));
    const b = s.load();
    expect(b.state).toBe('followed_up');
    expect(s.gateway.sent.map((x) => x.step)).toEqual(['request', 'followup']);
    const row = s.store.agentActions.find((a) => a.step === 'followup')!;
    expect(row).toMatchObject({ kind: 'send', coveredBy: 'booking_send', approvalId: ap.id, coveredByApprovalId: ap.id });
    expect(s.approvals.get(ap.id)!.usedForKey).toBe(b.requestKey);
  });

  it('a covered send with no spent request approval behind it is refused and fed back as a failure', async () => {
    const s = setup();
    const { ap } = await s.approve();
    // The approval row loses its spend (say it was written for another key): the follow-up must not go.
    s.approvals.rows.get(ap.id)!.usedForKey = 'bk-ex-1:request:99';
    await s.fireUntil(new Date(t0.getTime() + 30 * MIN));
    expect(s.gateway.sent.map((x) => x.step)).toEqual(['request']);
    expect(s.store.agentActions.find((a) => a.step === 'followup')).toMatchObject({ kind: 'refusal', reason: 'covered_send_without_spent_request_approval' });
    expect(s.effects.rows.some((x) => x.action.type === 'notify_organiser' && x.action.notice === 'send_failed')).toBe(true);
  });

  it('an answer to a venue question is written from the approved details only', async () => {
    const s = setup();
    await s.approve();
    await s.executor.onGatewayEvent({ kind: 'message', messageId: 'wamid.IN1', placeId: 'place-ex', replyTo: 'wamid.T1', content: { type: 'text', text: 'What name should we put it under?' } }, new Date(t0.getTime() + 3 * MIN), 'What name should we put it under?');
    const answer = s.gateway.sent.find((x) => x.step === 'answer')!;
    expect(answer.message).toMatchObject({ type: 'text' });
    expect((answer.message as { body: string }).body).toContain('The name is Amani.');
    expect((answer.message as { body: string }).body).not.toContain('What name');
    expect(s.store.inboundRows[0]).toMatchObject({ waMessageId: 'wamid.IN1', parsedAnswer: 'NEEDS_INFO', by: 'rules', body: 'What name should we put it under?' });
  });
});

describe('repeats change nothing', () => {
  it('a repeated acceptance from the gateway is ignored', async () => {
    const s = setup();
    await s.approve();
    const b = s.load();
    const r = await s.executor.dispatch(b.id, { type: 'send_accepted', key: b.requestKey! }, t0);
    expect(r).toEqual([expect.objectContaining({ outcome: 'ignored' })]);
    expect(s.load().version).toBe(b.version);
    expect(s.store.events).toHaveLength(3);
  });

  it('a repeated inbound message is not read again, and a repeated status moves nothing', async () => {
    const s = setup();
    await s.approve();
    const at = new Date(t0.getTime() + 2 * MIN);
    const ev = { kind: 'message' as const, messageId: 'wamid.IN9', placeId: 'place-ex', content: { type: 'button' as const, id: 'v1:bk:bk-ex-1:yes', title: 'Yes' } };
    await s.executor.onGatewayEvent(ev, at);
    const b = s.load();
    expect(b.state).toBe('confirmed');
    expect(await s.executor.onGatewayEvent(ev, at)).toEqual([]);
    expect(s.store.inboundRows).toHaveLength(1);
    const st = { kind: 'status' as const, messageId: 'wamid.T1', status: 'read' as const };
    await s.executor.onGatewayEvent(st, at);
    const v = s.load().version;
    await s.executor.onGatewayEvent(st, at);
    expect(s.load().version).toBe(v);
    // A status for a message we never sent is not ours.
    expect(await s.executor.onGatewayEvent({ kind: 'status', messageId: 'wamid.UNKNOWN', status: 'delivered' }, at)).toEqual([]);
  });

  it('a timer that already fired, or was cancelled, does nothing', async () => {
    const s = setup();
    await s.approve();
    await s.executor.onGatewayEvent({ kind: 'message', messageId: 'wamid.IN2', placeId: 'place-ex', content: { type: 'button', id: 'v1:bk:bk-ex-1:yes', title: 'Yes' } }, new Date(t0.getTime() + MIN));
    const cancelled = s.timers.jobs.find((j) => j.kind === 'reply_window')!;
    expect(cancelled.result).toBe('cancelled');
    const r = await s.executor.fireTimer(s.b.id, cancelled.id, new Date(cancelled.dueAt));
    expect(r[0]).toMatchObject({ outcome: 'ignored' });
  });
});

describe('which booking a venue message is for (r1 finding 1: two bookings at one place, no reply context)', () => {
  /** A at t0 and B a minute later, both at place-ex, both with the request out (A's is wamid.T1, B's wamid.T2). */
  async function twoBookings() {
    const s = setup();
    await s.approve();
    const b2 = createBooking({ id: 'bk-ex-2', planId: 'plan-ex-2', organiserId: 'user-ex', attempt: 1, details: s.b.details });
    s.store.insert(b2);
    const t1 = new Date(t0.getTime() + MIN);
    const ap2 = s.approvals.add({ id: 'ap-ex-b2', userId: 'user-ex', action: 'booking_send', targetTable: 'bookings', targetId: b2.id, details: requestApprovalDetails(b2), expiresAt: new Date(t0.getTime() + 30 * MIN).toISOString(), usedAt: null });
    await s.executor.dispatch(b2.id, { type: 'approve', approval: ap2, ctx: s.ctx }, t1);
    const A = () => s.store.load('bk-ex-1')!;
    const B = () => s.store.load('bk-ex-2')!;
    expect([A().state, B().state]).toEqual(['sent', 'sent']);
    expect(s.gateway.sent.map((x) => x.key)).toEqual([A().requestKey, B().requestKey]);
    const at = new Date(t0.getTime() + 5 * MIN);
    const typed = (id: string, text: string, replyTo?: string, when = at) => s.executor.onGatewayEvent({ kind: 'message', messageId: id, placeId: 'place-ex', ...(replyTo ? { replyTo } : {}), content: { type: 'text', text } }, when, text);
    const button = (id: string, payload: string, placeId = 'place-ex') => s.executor.onGatewayEvent({ kind: 'message', messageId: id, placeId, content: { type: 'button', id: payload, title: 'Yes' } }, at, 'Yes');
    return { ...s, A, B, at, typed, button };
  }

  it("(a) a Yes tap with A's payload and no reply context confirms A; B is untouched and nothing is sent", async () => {
    const s = await twoBookings();
    const vB = s.B().version;
    await s.button('wamid.INa', 'v1:bk:bk-ex-1:yes');
    expect(s.A().state).toBe('confirmed');
    expect(s.B()).toMatchObject({ state: 'sent', version: vB });
    expect(s.gateway.sent.map((x) => x.step)).toEqual(['request', 'request']);
    expect(s.store.inboundRows).toEqual([expect.objectContaining({ bookingId: 'bk-ex-1', parsedAnswer: 'YES', by: 'button', routedBy: 'button' })]);
  });

  it('(b) a typed yes with no reply context and two live bookings is not guessed: it goes to the desk, nothing moves', async () => {
    const s = await twoBookings();
    const [vA, vB] = [s.A().version, s.B().version];
    expect(await s.typed('wamid.INb', 'Yes, confirmed!')).toEqual([]);
    expect([s.A().version, s.B().version]).toEqual([vA, vB]);
    expect(s.gateway.sent).toHaveLength(2);
    expect(s.store.inboundRows).toEqual([]);
    expect(s.store.unroutedRows).toEqual([expect.objectContaining({ waMessageId: 'wamid.INb', placeId: 'place-ex', reason: 'several_live_bookings', candidates: ['bk-ex-2', 'bk-ex-1'], appliedTo: [], body: 'Yes, confirmed!' })]);
    // A redelivery does not make a second desk item.
    expect(await s.typed('wamid.INb', 'Yes, confirmed!')).toEqual([]);
    expect(s.store.unroutedRows).toHaveLength(1);
    // The desk picks A: it is read for A and applied there.
    await s.executor.deliverTo('bk-ex-1', { kind: 'message', messageId: 'wamid.INb', placeId: 'place-ex', content: s.store.unroutedRows[0]!.content }, s.at, 'Yes, confirmed!');
    expect(s.A().state).toBe('confirmed');
    expect(s.B().state).toBe('sent');
    expect(s.store.inboundRows).toEqual([expect.objectContaining({ bookingId: 'bk-ex-1', parsedAnswer: 'YES', routedBy: 'desk' })]);
  });

  it('(c) B declined by a No tap, then a typed yes a few minutes later: it may be about B, so it is not put on A (N1)', async () => {
    const s = await twoBookings();
    await s.button('wamid.INc1', 'v1:bk:bk-ex-2:no');
    expect(s.B().state).toBe('declined');
    const vA = s.A().version;
    await s.typed('wamid.INc2', 'Yes, confirmed!');
    expect(s.A()).toMatchObject({ state: 'sent', version: vA });
    expect(s.store.inboundRows.map((r) => [r.bookingId, r.parsedAnswer, r.routedBy])).toEqual([['bk-ex-2', 'NO', 'button']]);
    expect(s.store.unroutedRows).toEqual([expect.objectContaining({ waMessageId: 'wamid.INc2', reason: 'live_and_recently_closed', candidates: ['bk-ex-1', 'bk-ex-2'], appliedTo: [] })]);
  });

  it('(c2) the same typed yes hours later, before the slot, still goes to the desk (N1, p2fix3)', async () => {
    const s = await twoBookings();
    await s.button('wamid.INc3', 'v1:bk:bk-ex-2:no');
    const vA = s.A().version;
    await s.typed('wamid.INc4', 'Yes, confirmed!', undefined, new Date(t0.getTime() + 3 * 60 * MIN));
    expect(s.A()).toMatchObject({ state: 'sent', version: vA });
    expect(s.store.unroutedRows).toEqual([expect.objectContaining({ waMessageId: 'wamid.INc4', reason: 'live_and_recently_closed', candidates: ['bk-ex-1', 'bk-ex-2'] })]);
  });

  it('(c3) past both bounds (more than 24 h after the slot and after the last touch) the same typed yes is for the only live booking, A', async () => {
    const s = await twoBookings();
    await s.button('wamid.INc5', 'v1:bk:bk-ex-2:no');
    await s.typed('wamid.INc6', 'Yes, confirmed!', undefined, new Date(t0.getTime() + 50 * 60 * MIN));
    expect(s.A().state).toBe('confirmed');
    expect(s.store.inboundRows.map((r) => [r.bookingId, r.parsedAnswer, r.routedBy])).toEqual([
      ['bk-ex-2', 'NO', 'button'],
      ['bk-ex-1', 'YES', 'only_live'],
    ]);
  });

  describe('a venue answers a booking that has just closed, with a second live booking at the venue (N1)', () => {
    /** The same executor and stores, with a reader on a model that answers `kind`, and a count of its calls. */
    function withModel(s: Awaited<ReturnType<typeof twoBookings>>, kind: 'yes' | 'no', when?: Date) {
      const recordings: Record<string, { reply: { kind: string; confidence: number } }> = {};
      const model = new FixtureProvider(recordings);
      const executor = new BookingExecutor({ store: s.store, approvals: s.approvals, gateway: s.gateway, timers: s.timers, effects: s.effects, facts: { sendFacts: () => s.facts, sendContext: () => s.ctx }, reader: (i) => readVenueReply(model, i) });
      const say = (id: string, text: string) => {
        recordings[readerRecordKey(text)] = { reply: { kind, confidence: 0.95 } };
        return executor.onGatewayEvent({ kind: 'message', messageId: id, placeId: 'place-ex', content: { type: 'text', text } }, when ?? s.at, text);
      };
      return { model, say };
    }
    const unmoved = (s: Awaited<ReturnType<typeof twoBookings>>, before: { version: number; sent: number }) => {
      expect(s.B()).toMatchObject({ state: 'sent', version: before.version });
      expect(s.gateway.sent).toHaveLength(before.sent);
    };

    it('a withdraw (closing note to the venue), then "Noted 👍": B does not move and nothing is sent about it', async () => {
      const s = await twoBookings();
      await s.executor.dispatch('bk-ex-1', { type: 'withdraw', reason: 'organiser' }, new Date(t0.getTime() + 2 * MIN));
      expect(s.A().state).toBe('withdrawn');
      expect(s.gateway.sent.map((x) => x.step)).toEqual(['request', 'request', 'closing']);
      const before = { version: s.B().version, sent: s.gateway.sent.length };
      const m = withModel(s, 'yes');
      await m.say('wamid.INn1', 'Noted 👍');
      unmoved(s, before);
      expect(m.model.calls).toHaveLength(0);
      expect(s.store.inboundRows).toEqual([]);
      expect(s.store.unroutedRows).toEqual([expect.objectContaining({ reason: 'live_and_recently_closed', candidates: ['bk-ex-2', 'bk-ex-1'], appliedTo: [] })]);
    });

    it('a withdraw, then "Ok, cancelled. Thanks" with a model that answers no: B is not declined', async () => {
      const s = await twoBookings();
      await s.executor.dispatch('bk-ex-1', { type: 'withdraw', reason: 'organiser' }, new Date(t0.getTime() + 2 * MIN));
      const before = { version: s.B().version, sent: s.gateway.sent.length };
      const m = withModel(s, 'no');
      await m.say('wamid.INn2', 'Ok, cancelled. Thanks');
      unmoved(s, before);
      expect(m.model.calls).toHaveLength(0);
      expect(s.effects.rows.filter((r) => r.bookingId === 'bk-ex-2' && r.action.type === 'replan')).toEqual([]);
    });

    it('a No tap, then a typed "Yes, confirmed." with a model that answers yes: B is not confirmed', async () => {
      const s = await twoBookings();
      await s.button('wamid.INn3', 'v1:bk:bk-ex-1:no');
      expect(s.A().state).toBe('declined');
      const before = { version: s.B().version, sent: s.gateway.sent.length };
      const m = withModel(s, 'yes');
      await m.say('wamid.INn4', 'Yes, confirmed.');
      unmoved(s, before);
      expect(m.model.calls).toHaveLength(0);
    });

    it('a STOP is still honoured on the live booking and on the one that just closed', async () => {
      const s = await twoBookings();
      await s.executor.dispatch('bk-ex-1', { type: 'withdraw', reason: 'organiser' }, new Date(t0.getTime() + 2 * MIN));
      await s.typed('wamid.INn5', 'STOP');
      expect(s.B().state).toBe('venue_opted_out');
      expect(s.store.unroutedRows[0]).toMatchObject({ reason: 'live_and_recently_closed', appliedTo: ['bk-ex-2', 'bk-ex-1'] });
    });

    it('a message whose only candidate is a closed booking is applied to no live booking (no live one: the old rule, shown not acted on)', async () => {
      const s = setup();
      await s.approve();
      await s.executor.dispatch('bk-ex-1', { type: 'withdraw', reason: 'organiser' }, new Date(t0.getTime() + 2 * MIN));
      await s.executor.onGatewayEvent({ kind: 'message', messageId: 'wamid.INn6', placeId: 'place-ex', content: { type: 'text', text: 'Noted 👍' } }, new Date(t0.getTime() + 4 * MIN), 'Noted 👍');
      expect(s.load().state).toBe('withdrawn');
      expect(s.store.inboundRows[0]).toMatchObject({ bookingId: 'bk-ex-1', routedBy: 'only_booking' });
    });

    it('past both bounds (slot + 24 h and last touch + 24 h) the closing note no longer counts: the message goes to the live booking', async () => {
      const s = await twoBookings();
      await s.executor.dispatch('bk-ex-1', { type: 'withdraw', reason: 'organiser' }, new Date(t0.getTime() + 2 * MIN));
      await s.typed('wamid.INn7', 'Yes, confirmed!', undefined, new Date(t0.getTime() + 50 * 60 * MIN));
      expect(s.B().state).toBe('confirmed');
      expect(s.store.inboundRows[0]).toMatchObject({ bookingId: 'bk-ex-2', routedBy: 'only_live' });
    });

    // p2fix3: a late answer is as good as a quick one.
    for (const minutes of [40, 90]) {
      it(`a withdraw at +2, then "Ok, cancelled. Thanks" at +${minutes} with a model that answers no: B stays sent, no model call, no send, one desk row`, async () => {
        const s = await twoBookings();
        await s.executor.dispatch('bk-ex-1', { type: 'withdraw', reason: 'organiser' }, new Date(t0.getTime() + 2 * MIN));
        const before = { version: s.B().version, sent: s.gateway.sent.length };
        const m = withModel(s, 'no', new Date(t0.getTime() + minutes * MIN));
        await m.say('wamid.INl1', 'Ok, cancelled. Thanks');
        unmoved(s, before);
        expect(m.model.calls).toHaveLength(0);
        expect(s.store.inboundRows).toEqual([]);
        expect(s.store.unroutedRows).toEqual([expect.objectContaining({ reason: 'live_and_recently_closed', candidates: ['bk-ex-2', 'bk-ex-1'], appliedTo: [] })]);
      });
    }

    it('a withdraw at +2, then "Noted 👍" at +40: B stays sent and no clarify is sent', async () => {
      const s = await twoBookings();
      await s.executor.dispatch('bk-ex-1', { type: 'withdraw', reason: 'organiser' }, new Date(t0.getTime() + 2 * MIN));
      const before = { version: s.B().version, sent: s.gateway.sent.length };
      const m = withModel(s, 'yes', new Date(t0.getTime() + 40 * MIN));
      await m.say('wamid.INl2', 'Noted 👍');
      unmoved(s, before);
      expect(m.model.calls).toHaveLength(0);
      expect(s.gateway.sent.map((x) => x.step)).toEqual(['request', 'request', 'closing']);
    });

    it('no tap on A at +3, then a typed yes at +45 with a model that answers yes: B is not confirmed, the message is for the desk', async () => {
      const s = await twoBookings();
      await s.executor.dispatch('bk-ex-1', { type: 'withdraw', reason: 'organiser' }, new Date(t0.getTime() + 3 * MIN));
      const before = { version: s.B().version, sent: s.gateway.sent.length };
      const m = withModel(s, 'yes', new Date(t0.getTime() + 45 * MIN));
      await m.say('wamid.INl3', 'Sorry, we can do the 8 people after all. Yes, confirmed.');
      unmoved(s, before);
      expect(m.model.calls).toHaveLength(0);
      expect(s.store.unroutedRows).toHaveLength(1);
    });

    it('a STOP at +40 is applied to the live and the closed booking, and nothing is sent after it', async () => {
      const s = await twoBookings();
      await s.executor.dispatch('bk-ex-1', { type: 'withdraw', reason: 'organiser' }, new Date(t0.getTime() + 2 * MIN));
      const sent = s.gateway.sent.length;
      await s.typed('wamid.INl4', 'STOP', undefined, new Date(t0.getTime() + 40 * MIN));
      expect(s.B().state).toBe('venue_opted_out');
      expect(s.store.unroutedRows[0]).toMatchObject({ reason: 'live_and_recently_closed', appliedTo: ['bk-ex-2', 'bk-ex-1'] });
      expect(s.gateway.sent).toHaveLength(sent);
    });

    it('a closed booking whose slot passed less than 24 h ago is a candidate even with no recent touch (slot grace)', async () => {
      const s = await twoBookings();
      await s.button('wamid.INl5', 'v1:bk:bk-ex-2:no');
      // 20 h after the slot; the last touch (+5 min) is 31 h old. Make A the declined one's twin: B is closed, A live.
      const at = new Date(new Date(slot).getTime() + 20 * 60 * MIN);
      await s.typed('wamid.INl6', 'Yes, confirmed!', undefined, at);
      expect(s.A().state).toBe('sent');
      expect(s.store.unroutedRows).toEqual([expect.objectContaining({ reason: 'live_and_recently_closed' })]);
    });

    it('a closed booking with an old slot but a touch in the last 24 h is a candidate (last-touch case)', async () => {
      const s = await twoBookings();
      const closeAt = new Date(new Date(slot).getTime() + 30 * 60 * MIN); // 30 h after the slot
      await s.executor.dispatch('bk-ex-1', { type: 'withdraw', reason: 'organiser' }, closeAt);
      await s.typed('wamid.INl7', 'Yes, confirmed!', undefined, new Date(closeAt.getTime() + 10 * MIN));
      expect(s.B().state).toBe('sent');
      expect(s.store.unroutedRows).toEqual([expect.objectContaining({ reason: 'live_and_recently_closed' })]);
    });
  });

  describe('deliverTo, the desk\'s choice (N4)', () => {
    it("refuses a message from another place's venue, a message that was not left for the desk, and a booking that is not a candidate", async () => {
      const s = await twoBookings();
      const other = createBooking({ id: 'bk-other', planId: 'plan-other', organiserId: 'user-ex', attempt: 1, details: { ...s.b.details, placeId: 'place-other' } });
      s.store.insert(other);
      const ev = (id: string) => ({ kind: 'message' as const, messageId: id, placeId: 'place-ex', content: { type: 'text' as const, text: 'Yes, confirmed!' } });
      await s.typed('wamid.INo1', 'Yes, confirmed!');
      expect(s.store.unroutedRows).toHaveLength(1);
      const versions = [s.A().version, s.B().version, s.store.load('bk-other')!.version];
      // Another place's booking.
      await expect(s.executor.deliverTo('bk-other', ev('wamid.INo1'), s.at, 'Yes, confirmed!')).rejects.toThrow(/another place/);
      // Even with an override: the place never matches.
      await expect(s.executor.deliverTo('bk-other', ev('wamid.INo1'), s.at, 'Yes, confirmed!', { reason: 'desk slip' })).rejects.toThrow(/another place/);
      // A message nobody left for the desk.
      await expect(s.executor.deliverTo('bk-ex-1', ev('wamid.INo2'), s.at, 'Yes')).rejects.toThrow(/not left for the desk/);
      expect([s.A().version, s.B().version, s.store.load('bk-other')!.version]).toEqual(versions);
      expect(s.store.inboundRows).toEqual([]);
    });

    it('a booking that is not among the candidates needs a reason from the desk, which is logged', async () => {
      const s = await twoBookings();
      const b3 = createBooking({ id: 'bk-ex-3', planId: 'plan-ex-3', organiserId: 'user-ex', attempt: 1, details: s.b.details });
      s.store.insert(b3);
      const ev = { kind: 'message' as const, messageId: 'wamid.INo3', placeId: 'place-ex', content: { type: 'text' as const, text: 'Yes, confirmed!' } };
      await s.typed('wamid.INo3', 'Yes, confirmed!');
      await expect(s.executor.deliverTo('bk-ex-3', ev, s.at, 'Yes, confirmed!')).rejects.toThrow(/not a candidate/);
      await expect(s.executor.deliverTo('bk-ex-3', ev, s.at, 'Yes, confirmed!', { reason: '  ' })).rejects.toThrow(/needs a reason/);
      expect(s.store.agentActions.filter((a) => a.kind === 'desk_override')).toEqual([]);
      await s.executor.deliverTo('bk-ex-3', ev, s.at, 'Yes, confirmed!', { reason: 'venue phoned: it is the 3rd booking' });
      expect(s.store.agentActions.filter((a) => a.kind === 'desk_override')).toEqual([expect.objectContaining({ bookingId: 'bk-ex-3', reason: expect.stringContaining('venue phoned') })]);
      expect(s.store.inboundRows[0]).toMatchObject({ bookingId: 'bk-ex-3', routedBy: 'desk' });
    });
  });

  it("a typed reply that quotes B's request goes to B", async () => {
    const s = await twoBookings();
    await s.typed('wamid.INd', 'Yes, confirmed!', s.store.outbound(s.B().requestKey!)!.waMessageId!);
    expect([s.A().state, s.B().state]).toEqual(['sent', 'confirmed']);
    expect(s.store.inboundRows[0]).toMatchObject({ bookingId: 'bk-ex-2', routedBy: 'reply_to' });
  });

  it('a STOP with no context is honoured on every live booking at the place at once', async () => {
    const s = await twoBookings();
    await s.typed('wamid.INe', 'STOP');
    expect([s.A().state, s.B().state]).toEqual(['venue_opted_out', 'venue_opted_out']);
    expect(s.store.unroutedRows[0]).toMatchObject({ reason: 'several_live_bookings', appliedTo: ['bk-ex-2', 'bk-ex-1'] });
    expect(s.effects.rows.filter((r) => r.action.type === 'record_opt_out').map((r) => r.bookingId).sort()).toEqual(['bk-ex-1', 'bk-ex-2']);
    expect(s.gateway.sent).toHaveLength(2);
  });

  it("a button naming a booking at another place, or a reply context to another place's message, moves nothing", async () => {
    const s = await twoBookings();
    const [vA, vB] = [s.A().version, s.B().version];
    await s.button('wamid.INf1', 'v1:bk:bk-ex-1:yes', 'place-other');
    await s.button('wamid.INf2', 'v1:bk:bk-unknown:yes');
    expect([s.A().version, s.B().version]).toEqual([vA, vB]);
    expect(s.store.unroutedRows.map((r) => r.reason)).toEqual(['not_this_place', 'not_this_place']);
  });

  it('an old-format button with no booking in it is routed like a typed reply, and read as Unclear (r1 finding 7)', async () => {
    const s = setup();
    await s.approve();
    await s.executor.onGatewayEvent({ kind: 'message', messageId: 'wamid.INg', placeId: 'place-ex', content: { type: 'button', id: 'v1:plan:xyz:join', title: 'Yes' } }, new Date(t0.getTime() + 2 * MIN), 'Yes');
    expect(s.store.inboundRows[0]).toMatchObject({ bookingId: 'bk-ex-1', parsedAnswer: 'UNCLEAR', routedBy: 'only_live' });
    expect(s.load().state).not.toBe('confirmed');
  });

  it('with no live booking, a reply goes to the only booking that had its request out (and is shown, not acted on)', async () => {
    const s = setup();
    await s.approve();
    await s.executor.onGatewayEvent({ kind: 'message', messageId: 'wamid.INh1', placeId: 'place-ex', content: { type: 'button', id: 'v1:bk:bk-ex-1:no', title: 'No' } }, new Date(t0.getTime() + 2 * MIN), 'No');
    expect(s.load().state).toBe('declined');
    const v = s.load().version;
    await s.executor.onGatewayEvent({ kind: 'message', messageId: 'wamid.INh2', placeId: 'place-ex', content: { type: 'text', text: 'Yes, confirmed!' } }, new Date(t0.getTime() + 3 * MIN), 'Yes, confirmed!');
    expect(s.load()).toMatchObject({ state: 'declined' });
    expect(s.load().version).toBeGreaterThanOrEqual(v);
    expect(s.store.inboundRows[1]).toMatchObject({ routedBy: 'only_booking' });
    expect(s.effects.rows.some((r) => r.action.type === 'notify_organiser' && r.action.notice === 'reply_after_close')).toBe(true);
  });

  it('a message from a number that is no venue we know is not a booking message', async () => {
    const s = setup();
    await s.approve();
    expect(await s.executor.onGatewayEvent({ kind: 'message', messageId: 'wamid.INi', placeId: null, content: { type: 'text', text: 'Yes' } }, t0)).toEqual([]);
    expect(s.store.inboundRows).toEqual([]);
    expect(s.store.unroutedRows).toEqual([]);
  });
});

describe('statuses, retries and wording (r1 findings 10 and 11)', () => {
  it('a failed message stays failed when a later delivered or read status arrives', async () => {
    const s = setup();
    await s.approve();
    const at = new Date(t0.getTime() + 2 * MIN);
    await s.executor.onGatewayEvent({ kind: 'status', messageId: 'wamid.T1', status: 'failed' }, at);
    expect(s.store.outbound(s.load().requestKey!)!.status).toBe('failed');
    await s.executor.onGatewayEvent({ kind: 'status', messageId: 'wamid.T1', status: 'delivered' }, at);
    await s.executor.onGatewayEvent({ kind: 'status', messageId: 'wamid.T1', status: 'read' }, at);
    expect(s.store.outbound(s.load().requestKey!)!.status).toBe('failed');
  });

  it('a retry of a message that was refused (no words on file) is refused, not sent with an empty body', async () => {
    const s = setup();
    s.gateway.results.push({ status: 'failed_temp', detail: 'HTTP 503' });
    await s.approve();
    const key = s.load().requestKey!;
    // The stored row is the refused placeholder: its message is `{ type: 'text', body: '' }`, which is not null.
    Object.assign(s.store.outbound(key)!, { status: 'refused', message: { type: 'text', body: '' } });
    const retry = s.timers.jobs.find((j) => j.kind === 'send_retry')!;
    await s.fireUntil(new Date(retry.dueAt));
    expect(s.gateway.sent).toHaveLength(0);
    expect(s.store.agentActions.find((a) => a.kind === 'refusal')).toMatchObject({ key, reason: 'retry_of_unknown_message' });
    expect(s.load().state).toBe('send_failed');
  });

  it("an answer to a diet question gives the guest's note itself, said once with an occasion question", () => {
    const b = createBooking({ id: 'bk-ex-n', planId: 'plan-ex', organiserId: 'user-ex', attempt: 1, details: { placeId: 'place-ex', slot, windowFrom: slot, windowTo: slot, partySize: 6, tableName: 'Amani', notes: '2 vegetarian, 1 no nuts' } });
    const a = { type: 'send' as const, step: 'answer' as const, key: 'bk-ex-n:answer:2', sequence: 2, approvalId: 'ap', coveredBy: 'booking_send' as const, mode: 'freeform' as const };
    const one = composeVenueMessage(b, a, { asks: ['diet_counts'] }) as { body: string };
    expect(one.body).toContain("The guest's note: 2 vegetarian, 1 no nuts");
    expect(one.body).not.toContain('note above');
    const both = composeVenueMessage(b, a, { asks: ['occasion', 'diet_counts'] }) as { body: string };
    expect(both.body.split("The guest's note").length - 1).toBe(1);
    expect((composeVenueMessage({ ...b, details: { ...b.details, notes: null } }, a, { asks: ['diet_counts'] }) as { body: string }).body).toContain('No special diet needs.');
  });
});

describe('the store', () => {
  it('refuses a write on a stale version', () => {
    const s = setup();
    const b = s.load();
    s.store.save({ ...b, version: 1 }, 0);
    expect(() => s.store.save({ ...b, version: 1 }, 0)).toThrow(VersionConflict);
  });
});

describe('the package entry point', () => {
  it('exports the new machine under the bookingMachine namespace, beside the old BookingAgent', async () => {
    const pkg = await import('../index.js');
    expect(typeof pkg.bookingMachine.next).toBe('function');
    expect(typeof pkg.bookingMachine.BookingExecutor).toBe('function');
    expect(typeof pkg.bookingMachine.readVenueReply).toBe('function');
    expect(typeof pkg.bookingMachine.guardSend).toBe('function');
    expect(typeof pkg.bookingMachine.composeVenueMessage).toBe('function');
    expect(typeof pkg.BookingAgent).toBe('function');
  });
});

/**
 * The booking executor (B29 part 2): approvals spent only for a send that goes, covered sends checked against the
 * spent request approval, guardSend before every send, the write order, retries under the same key, and repeats
 * that change nothing. The gateway here is a small fake; `tests/fake-venues/sim.test.ts` runs the real simulator.
 */
import { describe, expect, it } from 'vitest';
import { FixtureProvider } from '../model/fixture-provider.js';
import { BookingExecutor, MemoryApprovals, MemoryBookingStore, MemoryEffects, MemoryTimers, VersionConflict } from './executor.js';
import type { GatewayPort, GatewaySendResult, OutboundRequest } from './gateway-port.js';
import { readVenueReply } from './read-reply.js';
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

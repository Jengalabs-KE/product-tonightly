/**
 * ps114: a daily limit on model calls for each person. Over it, no model call is made and the person
 * still gets a plain answer (never an error), for Asks and for each other caller a person can trigger.
 */
import { describe, expect, it } from 'vitest';
import { EVAL_NOW } from '../eval/cases.js';
import { AuditLog } from '../src/audit/log.js';
import { classifyKey } from '../src/finder/classify.js';
import { MVP_LIMITS, UserQuota } from '../src/finder/limits.js';
import { Finder } from '../src/finder/router.js';
import { COPY } from '../src/guardrails/topic.js';
import { createTilly } from '../src/index.js';
import { DEFAULT_CALL_CAPS, ModelCallCap } from '../src/model/call-cap.js';
import { type ModelProvider, type ModelRequest, type ModelResponse, type ModelTask } from '../src/model/provider.js';
import { createMockTools } from '../src/tools/mocks/index.js';
import { NO_LIMITS, type UserContext } from '../src/types.js';
import { ManualClock, NAIROBI } from '../src/util/clock.js';
import { CounterIds } from '../src/util/ids.js';

const REPLIES: Partial<Record<ModelTask, unknown>> = {
  'finder.classify': { topic: 'going_out', intent: 'food', categories: ['food'], tags: ['pizza'], diet: [], forGroup: false, language: 'en' },
  'booking.read_reply': { kind: 'unclear', confidence: 0.2 },
  'plan.read_message': { kind: 'other', confidence: 0.9 },
  'review.draft': { text: 'Lovely place', scores: [], tags: [], personalData: [] },
};

class Spy implements ModelProvider {
  readonly name = 'spy';
  readonly seen: ModelRequest[] = [];
  async complete(req: ModelRequest): Promise<ModelResponse> {
    this.seen.push(req);
    return { text: JSON.stringify(REPLIES[req.task] ?? {}), usage: { inputTokens: 10, outputTokens: 10 }, model: 'spy', tier: req.tier, costUsd: 0.00001 };
  }
  count(task: ModelTask) {
    return this.seen.filter((r) => r.task === task).length;
  }
}

function setup(caps = DEFAULT_CALL_CAPS) {
  const clock = new ManualClock('2026-12-03T11:00:00Z'); // Thursday 2pm in Nairobi
  const ids = new CounterIds();
  const tools = createMockTools(clock, ids);
  const model = new Spy();
  const callCap = new ModelCallCap(clock, caps);
  const tilly = createTilly({ model, clock, ids, tools, callCap });
  return { clock, ids, tools, model, tilly, callCap };
}

describe('ModelCallCap', () => {
  it('counts each person apart, each task apart, and counts nothing it refuses', () => {
    const clock = new ManualClock('2026-12-03T11:00:00Z');
    const cap = new ModelCallCap(clock, { 'review.draft': 2, 'plan.read_message': 1, 'booking.read_reply': 1 });
    expect(cap.take('a', 'review.draft')).toBe(true);
    expect(cap.take('a', 'review.draft')).toBe(true);
    expect(cap.take('a', 'review.draft')).toBe(false);
    expect(cap.take('a', 'review.draft')).toBe(false);
    expect(cap.count('a', 'review.draft')).toBe(2);
    expect(cap.take('b', 'review.draft')).toBe(true);
    expect(cap.take('a', 'plan.read_message')).toBe(true);
    expect(cap.take('a', 'plan.read_message')).toBe(false);
  });

  it('opens again on the next Nairobi day, not the next UTC day', () => {
    const clock = new ManualClock('2026-12-03T20:30:00Z'); // 23:30 in Nairobi
    const cap = new ModelCallCap(clock, { 'review.draft': 1, 'plan.read_message': 1, 'booking.read_reply': 1 }, NAIROBI);
    expect(cap.take('a', 'review.draft')).toBe(true);
    expect(cap.take('a', 'review.draft')).toBe(false);
    clock.set('2026-12-03T21:30:00Z'); // 00:30 in Nairobi, still 3 Dec in UTC
    expect(cap.take('a', 'review.draft')).toBe(true);
  });

  it('has a limit for every task a person can trigger', () => {
    for (const t of ['review.draft', 'plan.read_message', 'booking.read_reply'] as const) expect(DEFAULT_CALL_CAPS[t]).toBeGreaterThan(0);
  });
});

describe('Asks: 20 a day for members and Plan guests, 10 for visitors', () => {
  const finderWith = (requestsPerDay: number) => {
    const clock = new ManualClock(EVAL_NOW);
    const ids = new CounterIds();
    const model = new Spy();
    const finder = new Finder({ model, tools: createMockTools(clock, ids), clock, ids, audit: new AuditLog(clock), liveWeb: false, limits: { ...MVP_LIMITS, requestsPerDay }, quota: new UserQuota(clock, NAIROBI, { ...MVP_LIMITS, requestsPerDay }) });
    return { finder, model };
  };
  const person = (id: string): UserContext => ({ userId: id, city: 'Nairobi', channel: 'app', limits: NO_LIMITS, signedIn: true, phoneVerified: false });
  // "Cosy" is not understood by the rules, so every one of these Asks needs the model (the parse is saved after the first).
  const text = (i: number) => `a cosy pizza place number ${i} in Karen`;

  for (const [who, cap] of [['a member', 20], ['a visitor', 10]] as const) {
    it(`${who}: the ${cap + 1}st Ask makes no model call and gets the plain "come back tomorrow" answer`, async () => {
      const { finder, model } = finderWith(cap);
      for (let i = 0; i < cap; i++) {
        const a = await finder.ask(person('p'), text(i));
        expect(a.kind).not.toBe('rate_limited');
      }
      const callsBefore = model.seen.length;
      const over = await finder.ask(person('p'), text(99));
      expect(over.kind).toBe('rate_limited');
      expect(over.kind === 'rate_limited' && over.message).toBe(COPY.rateLimited);
      expect(model.seen.length).toBe(callsBefore);
    });
  }

  it('another person is not held back by the first one\'s cap', async () => {
    const { finder } = finderWith(2);
    await finder.ask(person('p'), text(1));
    await finder.ask(person('p'), text(2));
    expect((await finder.ask(person('p'), text(3))).kind).toBe('rate_limited');
    expect((await finder.ask(person('q'), text(3))).kind).not.toBe('rate_limited');
  });

  it('a model parse is saved: the same Ask again from the same person needs no second call', async () => {
    const { finder, model } = finderWith(20);
    await finder.ask(person('p'), text(1));
    await finder.ask(person('p'), text(1));
    expect(model.seen.filter((r) => r.task === 'finder.classify').length).toBe(1);
    expect(classifyKey(text(1))).toContain('cosy pizza place');
  });
});

describe('a Take draft (review.draft)', () => {
  it('over the cap, no model call: the person gets their own words with the filler taken out, and a plain note', async () => {
    const { tilly, model } = setup({ ...DEFAULT_CALL_CAPS, 'review.draft': 2 });
    const draft = (n: number) => tilly.reviews.draftFromVoiceNote({ authorId: 'u_a', placeId: 'pl_009', transcript: `um the food was good ${n}` });
    await draft(1);
    await draft(2);
    expect(model.count('review.draft')).toBe(2);
    const third = await draft(3);
    expect(model.count('review.draft')).toBe(2);
    expect(third.text).toBe('The food was good 3');
    expect(third.scores).toEqual([]);
    expect(third.costUsd).toBe(0);
    expect(third.checks.join(' ')).toMatch(/used up for today/);
  });

  it('is per person: another author still gets a model draft', async () => {
    const { tilly, model } = setup({ ...DEFAULT_CALL_CAPS, 'review.draft': 1 });
    await tilly.reviews.draftFromVoiceNote({ authorId: 'u_a', placeId: 'pl_009', transcript: 'the food was good' });
    await tilly.reviews.draftFromVoiceNote({ authorId: 'u_a', placeId: 'pl_009', transcript: 'the food was good again' });
    await tilly.reviews.draftFromVoiceNote({ authorId: 'u_b', placeId: 'pl_009', transcript: 'the food was good' });
    expect(model.count('review.draft')).toBe(2);
  });

  it('opens again the next day', async () => {
    const { tilly, model, clock } = setup({ ...DEFAULT_CALL_CAPS, 'review.draft': 1 });
    await tilly.reviews.draftFromVoiceNote({ authorId: 'u_a', placeId: 'pl_009', transcript: 'the food was good' });
    await tilly.reviews.draftFromVoiceNote({ authorId: 'u_a', placeId: 'pl_009', transcript: 'the food was good too' });
    expect(model.count('review.draft')).toBe(1);
    clock.set('2026-12-04T11:00:00Z');
    await tilly.reviews.draftFromVoiceNote({ authorId: 'u_a', placeId: 'pl_009', transcript: 'the food was good once more' });
    expect(model.count('review.draft')).toBe(2);
  });

  it('the Take helper (the API route) gets the same plain answer, not an error', async () => {
    const { tilly, model } = setup({ ...DEFAULT_CALL_CAPS, 'review.draft': 1 });
    await tilly.takeHelper.draft({ authorId: 'u_a', placeId: 'pl_009', text: 'the food was good' });
    const second = await tilly.takeHelper.draft({ authorId: 'u_a', placeId: 'pl_009', text: 'um the food was nice' });
    expect(model.count('review.draft')).toBe(1);
    expect(second.draft.text).toBe('The food was nice');
  });
});

describe('a plan message (plan.read_message)', () => {
  async function plan(tilly: ReturnType<typeof setup>['tilly']) {
    return tilly.plans.lock({
      organiserId: 'u_org',
      title: 'Friday dinner',
      venue: { id: 'pl_009', name: 'Savanna Smoke', area: 'Karen' },
      start: '2026-12-04T17:00:00Z',
      end: '2026-12-04T20:00:00Z',
      members: [
        { id: 'u_org', alias: 'Mosi', status: 'in' as const },
        { id: 'u_m1', alias: 'Kiki', status: 'in' as const },
        { id: 'u_m2', alias: 'Pendo', status: 'in' as const },
      ],
    });
  }

  it('over the cap, no model call and no error: the message is noted like any other it cannot read', async () => {
    const { tilly, model } = setup({ ...DEFAULT_CALL_CAPS, 'plan.read_message': 1 });
    const p = await plan(tilly);
    await tilly.plans.handle(p.id, { type: 'member_message', memberId: 'u_m1', text: 'what should I wear?' });
    expect(model.count('plan.read_message')).toBe(1);
    await expect(tilly.plans.handle(p.id, { type: 'member_message', memberId: 'u_m1', text: 'and what about the weather?' })).resolves.not.toThrow();
    expect(model.count('plan.read_message')).toBe(1);
    expect(tilly.audit.forSubject(p.id).filter((e) => e.action === 'plan.message_noted')).toHaveLength(2);
  });

  it('the rules still work over the cap: "can\'t make it" and "15 min late" are read without a model', async () => {
    const { tilly, model } = setup({ ...DEFAULT_CALL_CAPS, 'plan.read_message': 0 });
    const p = await plan(tilly);
    await tilly.plans.handle(p.id, { type: 'member_message', memberId: 'u_m1', text: 'running 10 mins late sorry' });
    await tilly.plans.handle(p.id, { type: 'member_message', memberId: 'u_m2', text: "so sorry, can't make it tonight" });
    expect(model.count('plan.read_message')).toBe(0);
    expect(p.members.find((m) => m.id === 'u_m2')!.status).toBe('out');
    expect(p.members.find((m) => m.id === 'u_m1')!.lateMinutes).toBe(10);
  });
});

describe('a venue reply (booking.read_reply)', () => {
  async function open(tilly: ReturnType<typeof setup>['tilly']) {
    const b = await tilly.booking.create({
      planId: 'plan_1',
      organiserId: 'u_org',
      venueId: 'pl_009',
      start: '2026-12-04T17:00:00Z',
      windowFrom: '2026-12-04T16:30:00Z',
      windowTo: '2026-12-04T18:00:00Z',
      partySize: 6,
      guestFirstName: 'Amani',
    });
    const approvalId = tilly.taps.issue({ userId: 'u_org', action: 'send_booking_request', subjectId: b.id, scope: tilly.booking.approvalScope(b.id, 'send_booking_request') }).id;
    await tilly.booking.handle(b.id, { type: 'user_tap', approvalId });
    return b;
  }

  it('over the cap, a reply the rules cannot read is "unclear" with no model call, and nothing throws', async () => {
    const { tilly, model } = setup({ ...DEFAULT_CALL_CAPS, 'booking.read_reply': 1 });
    const b = await open(tilly);
    await tilly.booking.handle(b.id, { type: 'venue_reply', text: 'Let me check with the manager and revert' });
    expect(model.count('booking.read_reply')).toBe(1);
    await expect(tilly.booking.handle(b.id, { type: 'venue_reply', text: 'Hmm, checking the diary now' })).resolves.toBeDefined();
    expect(model.count('booking.read_reply')).toBe(1);
    expect(b.unclearReplies).toBe(2);
    expect(['confirmed', 'declined']).not.toContain(b.state);
  });

  it('the rules still read a clear reply over the cap: a plain YES confirms with no model', async () => {
    const { tilly, model } = setup({ ...DEFAULT_CALL_CAPS, 'booking.read_reply': 0 });
    const b = await open(tilly);
    await tilly.booking.handle(b.id, { type: 'venue_reply', text: 'YES' });
    expect(b.state).toBe('confirmed');
    expect(model.count('booking.read_reply')).toBe(0);
  });

  it('the cap is counted against the organiser, across bookings', async () => {
    const { tilly, model } = setup({ ...DEFAULT_CALL_CAPS, 'booking.read_reply': 1 });
    const one = await open(tilly);
    const two = await open(tilly);
    await tilly.booking.handle(one.id, { type: 'venue_reply', text: 'Let me check with the manager and revert' });
    await tilly.booking.handle(two.id, { type: 'venue_reply', text: 'Let me check with the manager and revert' });
    expect(model.count('booking.read_reply')).toBe(1);
  });
});

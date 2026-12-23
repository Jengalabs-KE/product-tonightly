import { beforeEach, describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/log.js';
import { BookingAgent, venuePortFor } from '../src/booking/agent.js';
import { ApprovalError, TapRegistry } from '../src/guardrails/approval.js';
import { FixtureProvider } from '../src/model/fixture-provider.js';
import { PlanManager, type Plan, type PlanMember } from '../src/plan/manager.js';
import { createMockTools, type MockTools } from '../src/tools/mocks/index.js';
import { ManualClock } from '../src/util/clock.js';
import { CounterIds } from '../src/util/ids.js';
import { normalise } from '../src/util/text.js';

let clock: ManualClock;
let tools: MockTools;
let taps: TapRegistry;
let audit: AuditLog;
let booking: BookingAgent;
let pm: PlanManager;
let replans: string[];

const ORG = 'u_org';
const members = (n: number, over: Partial<PlanMember>[] = []): PlanMember[] =>
  Array.from({ length: n }, (_, i) => ({ id: i === 0 ? ORG : `u_m${i}`, alias: `Friend ${i + 1}`, status: 'in' as const, fromArea: 'Westlands', ...over[i] }));

beforeEach(() => {
  clock = new ManualClock('2026-12-03T11:00:00Z'); // Thursday 2pm
  const ids = new CounterIds();
  tools = createMockTools(clock, ids);
  taps = new TapRegistry(clock, ids);
  audit = new AuditLog(clock);
  const model = new FixtureProvider({
    [`plan.read_message:${normalise('traffic ni mbaya, nitafika kama nusu saa')}`]: { reply: { kind: 'late', minutes: 30, confidence: 0.9 } },
    [`plan.read_message:${normalise('what should I wear?')}`]: { reply: { kind: 'other', confidence: 0.95 } },
  });
  booking = new BookingAgent({ tools, taps: taps.verifier(), audit, clock, ids, model, group: { tell: (id, text) => pm.bookingNews(id, text) } });
  replans = [];
  pm = new PlanManager({
    tools,
    taps: taps.verifier(),
    audit,
    clock,
    ids,
    model,
    venue: venuePortFor(booking),
    replan: { startReplan: async (id) => void replans.push(id) },
  });
});

async function confirmedBooking(partySize: number) {
  const b = await booking.create({
    planId: 'plan_x',
    organiserId: ORG,
    venueId: 'pl_009',
    start: '2026-12-04T17:00:00Z',
    windowFrom: '2026-12-04T16:30:00Z',
    windowTo: '2026-12-04T18:00:00Z',
    partySize,
    guestFirstName: 'Amani',
  });
  await booking.handle(b.id, {
    type: 'user_tap',
    approvalId: taps.issue({ userId: ORG, action: 'send_booking_request', subjectId: b.id, scope: booking.approvalScope(b.id, 'send_booking_request') }).id,
  });
  await booking.handle(b.id, { type: 'venue_reply', text: 'YES' });
  return b;
}

async function lockPlan(n = 6, bookingId?: string, over: Partial<PlanMember>[] = []): Promise<Plan> {
  return pm.lock({
    organiserId: ORG,
    title: 'Friday dinner',
    venue: { id: 'pl_009', name: 'Savanna Smoke', area: 'Karen' },
    start: '2026-12-04T17:00:00Z', // Fri 8pm
    end: '2026-12-04T20:00:00Z', // Fri 11pm
    bookingId,
    members: members(n, over),
  });
}

describe('plan manager', () => {
  it('on lock: calendar invites, reminders and a leave-now nudge per member', async () => {
    const plan = await lockPlan(3);
    expect(tools.calendar.invites).toHaveLength(3);
    expect(plan.timers.map((t) => t.kind).sort()).toEqual(['day_before', 'end_of_night', 'leave_now', 'leave_now', 'leave_now', 'next_morning', 'two_hours']);
    clock.set('2026-12-03T17:00:00Z'); // day before
    await pm.tick();
    expect(tools.notifier.sent.at(-1)!.text).toMatch(/^Tomorrow: Savanna Smoke/);
    clock.set('2026-12-04T16:20:00Z');
    await pm.tick();
    expect(tools.notifier.sent.some((n) => n.text.startsWith('Leave now'))).toBe(true);
    expect(plan.state).toBe('on_the_night');
  });

  const approveUpdate = (planId: string) =>
    pm.handle(planId, { type: 'approve_venue_update', approvalId: taps.issue({ userId: ORG, action: 'message_venue', subjectId: planId }).id });

  it('a change of 1 is never sent; 2 or more waits for the organiser\'s tap', async () => {
    const b = await confirmedBooking(6);
    const plan = await lockPlan(6, b.id);
    const sentBefore = tools.whatsapp.sent.length;
    await pm.handle(plan.id, { type: 'member_out', memberId: 'u_m1' });
    expect(tools.whatsapp.sent.length).toBe(sentBefore);
    expect(plan.pendingVenueUpdate).toBeUndefined();
    // The group hears it by alias, not by name.
    expect(tools.notifier.sent.some((n) => n.text === "Friend 2 can't make it. Now 5 going.")).toBe(true);

    await pm.handle(plan.id, { type: 'member_out', memberId: 'u_m2' });
    expect(tools.whatsapp.sent.length).toBe(sentBefore);
    expect(plan.pendingVenueUpdate).toBeDefined();
    await expect(pm.handle(plan.id, { type: 'approve_venue_update', approvalId: 'none' })).rejects.toThrow(ApprovalError);
    await approveUpdate(plan.id);
    expect(tools.whatsapp.sent.length).toBe(sentBefore + 1);
    expect(tools.whatsapp.sent.at(-1)!.text).toMatch(/now 4 people/);
    // The table stays at 6 until the venue agrees.
    expect([b.state, b.request.partySize]).toEqual(['confirming', 6]);
    await booking.handle(b.id, { type: 'venue_reply', text: 'Sorry no' });
    expect([b.state, b.request.partySize]).toEqual(['confirmed', 6]);
  });

  it('counts the guests who are not members in the size it asks the venue for', async () => {
    const b = await confirmedBooking(6);
    const plan = await pm.lock({
      organiserId: ORG, title: 'Friday dinner', venue: { id: 'pl_009', name: 'Savanna Smoke', area: 'Karen' },
      start: '2026-12-04T17:00:00Z', end: '2026-12-04T20:00:00Z', bookingId: b.id, members: members(4), othersComing: 2,
    });
    expect(plan.bookedPartySize).toBe(6);
    await pm.handle(plan.id, { type: 'member_out', memberId: 'u_m1' });
    expect(plan.pendingVenueUpdate).toBeUndefined();
    await pm.handle(plan.id, { type: 'member_out', memberId: 'u_m2' });
    expect(plan.pendingVenueUpdate?.text).toMatch(/now 4 people/);
  });

  it('a venue update that did not send stays waiting and the organiser is told', async () => {
    const b = await confirmedBooking(6);
    const plan = await lockPlan(6, b.id);
    await pm.handle(plan.id, { type: 'member_out', memberId: 'u_m1' });
    await pm.handle(plan.id, { type: 'member_out', memberId: 'u_m2' });
    tools.whatsapp.failNext.push('permanent');
    await approveUpdate(plan.id);
    expect(plan.pendingVenueUpdate).toBeDefined();
    expect(plan.bookedPartySize).toBe(6);
    expect(tools.notifier.sent.at(-1)!.text).toMatch(/have not been told/);
    await approveUpdate(plan.id);
    expect(plan.pendingVenueUpdate).toBeUndefined();
  });

  it('after a refusal, the next change is measured against the size really booked', async () => {
    const b = await confirmedBooking(6);
    const plan = await lockPlan(6, b.id);
    await pm.handle(plan.id, { type: 'member_out', memberId: 'u_m1' });
    await pm.handle(plan.id, { type: 'member_out', memberId: 'u_m2' });
    await approveUpdate(plan.id);
    expect(plan.bookedPartySize).toBe(6);
    await booking.handle(b.id, { type: 'venue_reply', text: 'Sorry no' });
    await pm.handle(plan.id, { type: 'member_out', memberId: 'u_m3' });
    expect(plan.pendingVenueUpdate?.text).toMatch(/now 3 people/);
  });

  it('45 minutes of silence, then yes: the booking and the plan move', async () => {
    const b = await confirmedBooking(6);
    const plan = await lockPlan(6, b.id);
    await pm.handle(plan.id, { type: 'member_out', memberId: 'u_m1' });
    await pm.handle(plan.id, { type: 'member_out', memberId: 'u_m2' });
    await approveUpdate(plan.id);
    clock.advanceMinutes(45);
    await booking.tick();
    expect([b.state, b.request.partySize, plan.bookedPartySize]).toEqual(['confirmed', 6, 6]);
    await booking.handle(b.id, { type: 'venue_reply', text: 'YES' });
    expect([b.state, b.request.partySize, plan.bookedPartySize]).toEqual(['confirmed', 4, 4]);
    expect(tools.notifier.sent.some((n) => n.userRef === 'u_m3' && /Table booked.*4 people/.test(n.text))).toBe(true);
  });

  it('drops a draft once the head count is back within 1', async () => {
    const b = await confirmedBooking(6);
    const plan = await lockPlan(6, b.id);
    await pm.handle(plan.id, { type: 'member_out', memberId: 'u_m1' });
    await pm.handle(plan.id, { type: 'member_out', memberId: 'u_m2' });
    for (const m of plan.members) m.status = 'in';
    await pm.handle(plan.id, { type: 'member_out', memberId: 'u_m3' });
    expect(plan.pendingVenueUpdate).toBeUndefined();
  });

  it('tells everyone going, except the organiser, what happened to the booking', async () => {
    const b = await confirmedBooking(4);
    await lockPlan(4, b.id);
    const before = tools.notifier.sent.length;
    await pm.bookingNews(b.id, 'Table booked: Savanna Smoke.');
    expect(tools.notifier.sent.slice(before).map((n) => n.userRef)).toEqual(['u_m1', 'u_m2', 'u_m3']);
  });

  it('running late: tells the group; over 15 min drafts a venue message for the organiser', async () => {
    const b = await confirmedBooking(4);
    const plan = await lockPlan(4, b.id);
    await pm.handle(plan.id, { type: 'member_message', memberId: 'u_m1', text: 'running 10 mins late sorry' });
    expect(tools.notifier.sent.some((n) => n.text === 'Friend 2 is running about 10 min late.')).toBe(true);
    expect(plan.pendingVenueUpdate).toBeUndefined();
    await pm.handle(plan.id, { type: 'member_message', memberId: 'u_m2', text: 'traffic ni mbaya, nitafika kama nusu saa' });
    expect(plan.pendingVenueUpdate?.text).toMatch(/30 minutes late/);
    expect(tools.notifier.sent.at(-1)!.userRef).toBe(ORG);
  });

  it('reads "can\'t make it" as a drop-out and ignores small talk', async () => {
    const plan = await lockPlan(3);
    await pm.handle(plan.id, { type: 'member_message', memberId: 'u_m1', text: "so sorry, can't make it tonight" });
    expect(plan.members[1]!.status).toBe('out');
    await pm.handle(plan.id, { type: 'member_message', memberId: 'u_m2', text: 'what should I wear?' });
    expect(plan.members[2]!.status).toBe('in');
  });

  it('venue cancels: re-plan starts at once and the organiser is told', async () => {
    const plan = await lockPlan(3);
    await pm.handle(plan.id, { type: 'venue_cancelled' });
    expect(plan.state).toBe('replanning');
    expect(replans).toEqual([plan.id]);
    expect(tools.notifier.sent.some((n) => n.userRef === ORG && /cancelled/.test(n.text))).toBe(true);
    expect(plan.timers.every((t) => t.kind === 'next_morning')).toBe(true);
  });

  it('ride home and "home safe?": asks again at 90 min, then tells the trusted contact only if one is set', async () => {
    const plan = await lockPlan(3, undefined, [{}, { trustedContactRef: 'contact:sis' }, {}]);
    clock.set('2026-12-04T20:00:00Z'); // end of night
    await pm.tick();
    expect(plan.state).toBe('ended');
    expect(tools.notifier.sent.some((n) => n.buttons?.some((b) => b.startsWith('https://rides.example')))).toBe(true);
    await pm.handle(plan.id, { type: 'home_safe', memberId: ORG });
    clock.advanceMinutes(90);
    await pm.tick();
    expect(tools.notifier.sent.filter((n) => n.text === 'Did you get home OK?').map((n) => n.userRef).sort()).toEqual(['u_m1', 'u_m2']);
    await pm.handle(plan.id, { type: 'home_safe', memberId: 'u_m2' });
    clock.advanceMinutes(15);
    await pm.tick();
    const toContact = tools.notifier.sent.filter((n) => n.userRef === 'contact:sis');
    expect(toContact).toHaveLength(1);
    expect(toContact[0]!.text).toMatch(/Friend 2 left Savanna Smoke/);
    await pm.handle(plan.id, { type: 'home_safe', memberId: 'u_m1' });
    expect(tools.notifier.sent.at(-1)!.text).toBe('Everyone is home safe. Good night!');
  });

  it('Square up: sends requests; members pay in their own M-Pesa and tap "I\'ve paid"; no payment API', async () => {
    const plan = await lockPlan(4);
    await pm.handle(plan.id, { type: 'square_up', totalKes: 10_001, paidById: ORG, payToRef: 'payee:org', split: 'even' });
    expect(plan.squareUp!.shares).toHaveLength(3);
    expect(plan.squareUp!.shares.every((s) => s.amountKes === 2501)).toBe(true);
    const paid = (userId: string) => taps.issue({ userId, action: 'report_paid', subjectId: plan.id, scope: { amountKes: 2501 } }).id;
    await expect(pm.handle(plan.id, { type: 'pay_share', memberId: 'u_m1', approvalId: paid(ORG) })).rejects.toThrow(/someone else/);
    await pm.handle(plan.id, { type: 'pay_share', memberId: 'u_m1', approvalId: paid('u_m1') });
    expect(tools.notifier.sent.at(-1)).toMatchObject({ userRef: ORG, buttons: ['Yes, it arrived'] });
    for (const id of ['u_m1', 'u_m2', 'u_m3']) await pm.handle(plan.id, { type: 'share_paid', memberId: id, confirmedBy: ORG });
    expect(plan.state).toBe('closed');
    expect(tools.mpesa.requests).toHaveLength(0);
  });

  it('Square up by item must add up', async () => {
    const plan = await lockPlan(2);
    await expect(
      pm.handle(plan.id, { type: 'square_up', totalKes: 3000, paidById: ORG, payToRef: 'p', split: [{ memberId: 'u_m1', amountKes: 1000 }] }),
    ).rejects.toThrow(/adds up/);
  });

  it('next morning: a review nudge to those who went', async () => {
    const plan = await lockPlan(3);
    await pm.handle(plan.id, { type: 'member_out', memberId: 'u_m2' });
    clock.set('2026-12-05T06:30:00Z');
    await pm.tick();
    const nudges = tools.notifier.sent.filter((n) => n.text.startsWith('How was'));
    expect(nudges.map((n) => n.userRef).sort()).toEqual(['u_m1', 'u_org']);
  });
});

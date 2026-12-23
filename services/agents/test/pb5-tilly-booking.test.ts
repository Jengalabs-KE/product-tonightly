/**
 * pb5: Tilly recommends and books, and the booking agent runs on demo venues (F9, F14, F24).
 * Made-up places and people only. No model key: the one reply the rules cannot read uses a recording.
 */
import { describe, expect, it } from 'vitest';
import { FixtureProvider } from '../src/model/fixture-provider.js';
import { readReplyByRules } from '../src/booking/reply.js';
import {
  DEMO_REPLY_RECORDINGS,
  DEMO_SCRIPTS,
  DemoBookingRun,
  bookingStatus,
  clockFromText,
  counterSlot,
  createBooking,
  demoReplyText,
  requestApprovalDetails,
  suggestBooking,
  toReplyEvent,
  venueTime,
  type ApprovalRecord,
  type Booking,
  type BookableVenue,
  type DemoScript,
} from '../src/booking/tilly-booking.js';

const MIN = 60_000;
/** Thursday 17 Dec 2026, 14:00 in Nairobi. */
const START = new Date('2026-12-17T11:00:00.000Z');
/** 20:00 the same evening. */
const SLOT = '2026-12-17T17:00:00.000Z';
const ORG = '00000000-0000-4000-8000-0000000000a1';

function booking(id = '00000000-0000-4000-8000-00000000b001'): Booking {
  return createBooking({
    id,
    planId: '00000000-0000-4000-8000-00000000c001',
    organiserId: ORG,
    attempt: 1,
    details: {
      placeId: '00000000-0000-4000-8000-00000000d001',
      slot: SLOT,
      windowFrom: '2026-12-17T16:30:00.000Z',
      windowTo: '2026-12-17T17:30:00.000Z',
      partySize: 6,
      tableName: 'Testname',
      notes: null,
    },
  });
}

function tap(b: Booking, over: Partial<ApprovalRecord> = {}): ApprovalRecord {
  return {
    id: '00000000-0000-4000-8000-00000000e001',
    userId: ORG,
    action: 'booking_send',
    targetTable: 'bookings',
    targetId: b.id,
    details: requestApprovalDetails(b),
    expiresAt: new Date(START.getTime() + 30 * MIN).toISOString(),
    usedAt: null,
    ...over,
  };
}

async function sent(script: DemoScript, model?: FixtureProvider) {
  const b = booking();
  const run = new DemoBookingRun(script, b, START, model ? { model } : {});
  await run.approve(tap(b));
  return run;
}

describe('the demo venues, end to end on a moving clock', () => {
  it('confirms: sent, seen, answered, booked; one message out', async () => {
    const run = await sent('confirms');
    expect(run.booking.state).toBe('sent');
    expect(bookingStatus(run.booking).steps.map((s) => s.done)).toEqual([true, false, false, false]);
    await run.advance(20_000);
    expect(run.booking.state).toBe('read');
    await run.advance(30_000);
    expect(run.booking.state).toBe('confirmed');
    expect(run.booking.confirmed).toMatchObject({ slot: SLOT, partySize: 6, by: 'venue' });
    expect(run.outbox.map((o) => o.step)).toEqual(['request']);
    expect(run.replies[0]!.by).toBe('rules');
    const s = bookingStatus(run.booking);
    expect(s).toMatchObject({ tone: 'good', headline: 'Booked: 6 at 8pm', actions: ['cancel'] });
    expect(s.steps.every((x) => x.done)).toBe(true);
  });

  it('counter: the other time waits for the organiser’s tap, then books at that time', async () => {
    const run = await sent('counter');
    await run.advance(MIN);
    expect(run.booking.state).toBe('counter_offered');
    const offer = run.booking.counter!;
    expect(offer.slot).toBe(counterSlot(run.booking));
    const s = bookingStatus(run.booking);
    expect(s.actions).toEqual(['accept_counter', 'decline_counter', 'withdraw']);
    expect(s.headline).toBe('They can do 9:30pm for 6. Take it?');
    // A tap for the wrong time is refused, and nothing is sent.
    const wrong = await run.event({ type: 'accept_counter', approval: tap(run.booking, { action: 'counter_accept', details: { placeId: run.booking.details.placeId, slot: SLOT, partySize: 6, tableName: 'Testname' } }) });
    expect(wrong[0]!.result.outcome).toBe('refused');
    expect(run.outbox).toHaveLength(1);
    await run.event({
      type: 'accept_counter',
      approval: tap(run.booking, { id: '00000000-0000-4000-8000-00000000e002', action: 'counter_accept', details: { placeId: run.booking.details.placeId, slot: offer.slot, partySize: 6, tableName: 'Testname' } }),
    });
    await run.advance(MIN);
    expect(run.booking.state).toBe('confirmed');
    expect(run.booking.confirmed!.slot).toBe(offer.slot);
    expect(run.outbox.map((o) => o.step)).toEqual(['request', 'counter_accept']);
  });

  it('full: declined, and the organiser is offered another place', async () => {
    const run = await sent('full');
    await run.advance(MIN);
    expect(run.booking.state).toBe('declined');
    expect(run.recorded.some((a) => a.type === 'replan')).toBe(true);
    expect(bookingStatus(run.booking)).toMatchObject({ tone: 'ended', actions: ['replan'], final: true });
  });

  it('asks_name: Tilly answers from the approved details alone, then the venue confirms', async () => {
    const run = await sent('asks_name');
    await run.advance(MIN);
    expect(run.booking.state).toBe('waiting');
    expect(run.outbox.map((o) => o.step)).toEqual(['request', 'answer']);
    await run.advance(MIN);
    expect(run.booking.state).toBe('confirmed');
  });

  it('unsure: the recorded model reads it, Tilly asks for a one-word answer, then it is booked; the name never reaches the model', async () => {
    const model = new FixtureProvider(DEMO_REPLY_RECORDINGS);
    const run = await sent('unsure', model);
    await run.advance(MIN);
    expect(run.replies[0]!.by).toBe('model');
    expect(run.booking.state).toBe('clarifying');
    expect(bookingStatus(run.booking).headline).toBe('Checking a detail');
    await run.advance(MIN);
    expect(run.booking.state).toBe('confirmed');
    expect(run.outbox.map((o) => o.step)).toEqual(['request', 'clarify']);
    expect(model.calls).toHaveLength(1);
    expect(model.calls[0]!.prompt).not.toContain('Testname');
  });

  it('silent: one nudge at the reply window, then options at 45 minutes; keep waiting is offered once', async () => {
    const run = await sent('silent');
    await run.advance(31 * MIN);
    expect(run.booking.state).toBe('followed_up');
    expect(run.outbox.map((o) => o.step)).toEqual(['request', 'followup']);
    await run.advance(15 * MIN);
    expect(run.booking.state).toBe('no_reply');
    expect(bookingStatus(run.booking).actions).toEqual(['keep_waiting', 'replan', 'call_yourself', 'withdraw']);
    await run.event({ type: 'keep_waiting' });
    expect(run.booking.state).toBe('waiting');
    expect(bookingStatus(run.booking).actions).not.toContain('keep_waiting');
  });

  it('every script ends where it should after an hour (an unanswered other time lapses to options)', async () => {
    const ends: Record<DemoScript, string> = { confirms: 'confirmed', counter: 'no_reply', full: 'declined', asks_name: 'confirmed', unsure: 'confirmed', silent: 'no_reply' };
    for (const script of DEMO_SCRIPTS) {
      const run = await sent(script);
      await run.advance(60 * MIN);
      expect(run.booking.state, script).toBe(ends[script]);
      expect(run.outbox.length, script).toBeLessThanOrEqual(6);
    }
  });
});

describe('the tap and the last check before each send', () => {
  it('no tap, or a tap for other details, sends nothing', async () => {
    const b = booking();
    const run = new DemoBookingRun('confirms', b, START);
    expect((await run.approve(null))[0]!.result.outcome).toBe('refused');
    const other = tap(b, { details: { ...requestApprovalDetails(b), partySize: 8 } });
    expect((await run.approve(other))[0]!.result.outcome).toBe('refused');
    const used = tap(b, { usedAt: START.toISOString() });
    expect((await run.approve(used))[0]!.result.outcome).toBe('refused');
    expect(run.outbox).toEqual([]);
    expect(run.booking.state).toBe('draft');
  });

  it('a venue paused after the tap: the guard stops the send, the refusal is logged and the organiser is told', async () => {
    const b = booking();
    const run = new DemoBookingRun('confirms', b, START);
    const ctx = run.sendContext();
    run.facts = { venue: { exists: true, optedOut: false, paused: true }, pauses: run.facts.pauses };
    await run.event({ type: 'approve', approval: tap(b), ctx });
    expect(run.outbox).toEqual([]);
    expect(run.booking.state).toBe('send_failed');
    expect(run.recorded.some((a) => a.type === 'log_refusal' && a.reason.startsWith('guard: venue_paused'))).toBe(true);
    expect(run.recorded.some((a) => a.type === 'notify_organiser' && a.notice === 'send_failed')).toBe(true);
  });

  it('a repeated status or reply changes nothing', async () => {
    const run = await sent('confirms');
    await run.advance(MIN);
    const v = run.booking.version;
    const again = await run.event({ type: 'message_status', key: run.booking.requestKey!, status: 'delivered' });
    expect(['ignored', 'stayed']).toContain(again[0]!.result.outcome);
    const reply = await run.event({ type: 'venue_reply', messageId: run.replies[0]!.messageId, answer: 'NO', confidence: 1 });
    expect(reply[0]!.result.outcome).toBe('ignored');
    expect(run.booking.state).toBe('confirmed');
    expect(run.booking.version).toBeGreaterThanOrEqual(v);
  });

  it('withdraw while waiting: withdrawn, the venue gets one closing note, and a late reply is only noted', async () => {
    const run = await sent('confirms');
    await run.advance(20_000);
    await run.event({ type: 'withdraw', reason: 'organiser' });
    expect(run.booking.state).toBe('withdrawn');
    expect(run.outbox.map((o) => o.step)).toEqual(['request', 'closing']);
    await run.advance(MIN);
    expect(run.booking.state).toBe('withdrawn');
  });

  it('cancel after it is booked needs its own tap', async () => {
    const run = await sent('confirms');
    await run.advance(MIN);
    const refused = await run.event({ type: 'cancel', approval: null });
    expect(refused[0]!.result.outcome).toBe('refused');
    await run.event({
      type: 'cancel',
      approval: tap(run.booking, { id: '00000000-0000-4000-8000-00000000e009', action: 'booking_cancel', details: { placeId: run.booking.details.placeId, slot: SLOT, partySize: 6 } }),
    });
    expect(run.booking.state).toBe('cancelled_by_user');
    expect(run.outbox.map((o) => o.step)).toEqual(['request', 'cancel']);
  });
});

describe('reading the demo replies', () => {
  it('every scripted reply reads as the script means it', () => {
    const b = booking();
    const by = (script: DemoScript, step: 'request' | 'answer' | 'clarify' | 'counter_accept') => demoReplyText(script, b, { step });
    expect(readReplyByRules(by('confirms', 'request')!)).toMatchObject({ kind: 'yes' });
    expect(readReplyByRules(by('counter', 'request')!)).toMatchObject({ kind: 'counter', time: '21:30' });
    expect(readReplyByRules(by('full', 'request')!)).toMatchObject({ kind: 'full' });
    expect(readReplyByRules(by('asks_name', 'request')!)).toMatchObject({ kind: 'question', asks: 'name' });
    expect(readReplyByRules(by('asks_name', 'answer')!)).toMatchObject({ kind: 'yes' });
    expect(readReplyByRules(by('unsure', 'request')!)).toBeUndefined();
    expect(readReplyByRules(by('unsure', 'clarify')!)).toMatchObject({ kind: 'yes' });
    expect(readReplyByRules(by('counter', 'counter_accept')!)).toMatchObject({ kind: 'yes' });
    expect(by('silent', 'request')).toBeNull();
  });

  it('maps readings onto the eight answers; a counter time already past is Unclear', () => {
    const b = booking();
    expect(toReplyEvent(b, 'm1', { kind: 'yes', confidence: 0.95 }, START).answer).toBe('YES');
    expect(toReplyEvent(b, 'm1', { kind: 'yes', confidence: 0.6 }, START).answer).toBe('YES_UNSURE');
    expect(toReplyEvent(b, 'm1', { kind: 'waitlist', confidence: 0.9 }, START).answer).toBe('NO');
    expect(toReplyEvent(b, 'm1', { kind: 'deposit', confidence: 0.9, amountKes: 2000 }, START)).toMatchObject({ answer: 'DEPOSIT', deposit: { amountMinor: 200_000, currency: 'KES' } });
    expect(toReplyEvent(b, 'm1', { kind: 'counter', confidence: 0.92, time: '13:00' }, START)).toMatchObject({ answer: 'UNCLEAR', confidence: 0 });
    expect(toReplyEvent(b, 'm1', { kind: 'counter', confidence: 0.92, time: '21:30' }, START)).toMatchObject({ answer: 'OTHER_TIME', offer: { slot: '2026-12-17T18:30:00.000Z' } });
    expect(toReplyEvent(b, 'm1', { kind: 'stop', confidence: 1 }, START).answer).toBe('STOP');
  });

  it('writes times the venue way', () => {
    expect(venueTime('2026-12-17T17:00:00.000Z', 180)).toBe('8pm');
    expect(venueTime('2026-12-17T18:30:00.000Z', 180)).toBe('9:30pm');
    expect(venueTime('2026-12-17T09:00:00.000Z', 180)).toBe('12pm');
  });
});

describe('Tilly as a booking assistant', () => {
  const venues: BookableVenue[] = [
    { placeId: 'p-roof', name: 'Demo Rooftop', kind: 'Rooftop bar', area: 'Westlands', tags: ['rooftop', 'cocktails'], pricePerHeadMinor: 180_000, currency: 'KES' },
    { placeId: 'p-choma', name: 'Demo Choma Garden', kind: 'Nyama choma', area: 'Kilimani', tags: ['nyama_choma'], pricePerHeadMinor: 120_000, currency: 'KES' },
    { placeId: 'p-jazz', name: 'Demo Jazz Lounge', kind: 'Live music bar', area: 'Westlands', tags: ['live_music', 'jazz'], pricePerHeadMinor: 250_000, currency: 'KES' },
  ];

  it('recommends the place that fits and prepares the request, but books nothing', () => {
    const s = suggestBooking({ text: 'book a rooftop for 6 at 8pm', venues, now: START });
    expect(s.picks[0]).toMatchObject({ placeId: 'p-roof' });
    expect(s.picks[0]!.why).toContain('rooftop');
    expect(s.draft).toEqual({ placeId: 'p-roof', slot: SLOT, windowFrom: '2026-12-17T16:30:00.000Z', windowTo: '2026-12-17T17:30:00.000Z', partySize: 6 });
    expect(s.needsTap).toBe(true);
    expect(s.reply).toBe('I can ask Demo Rooftop for a table for 6 on Thursday at 8pm. Check the details and tap Send request. Nothing is booked until you do.');
  });

  it('reads a day, an area and a budget; over-budget places drop out', () => {
    const s = suggestBooking({ text: 'nyama choma in Kilimani for 4 on friday, under 1500 a head', venues, now: START });
    expect(s.picks.map((p) => p.placeId)).toEqual(['p-choma']);
    expect(s.read.timeGuessed).toBe(true);
    expect(s.draft!.slot).toBe('2026-12-18T17:00:00.000Z');
    expect(s.reply).toContain('I put 8pm');
  });

  it('keeps the lowest budget said', () => {
    const two = [{ ...venues[0]!, pricePerHeadMinor: 200_000 }, { ...venues[1]!, pricePerHeadMinor: 90_000 }];
    const s = suggestBooking({ text: 'Ijumaa, niko na 5k, max 1k each, meza ya watu 4', venues: two, now: START });
    expect(s.picks.map((p) => p.placeId)).toEqual(['p-choma']);
    expect(s.draft!.placeId).toBe('p-choma');
  });

  it.each(['book for 4 on Friday, sio rooftop', 'book for 4 on Friday, not a rooftop please'])('%s never picks or drafts a rooftop', (text) => {
    const s = suggestBooking({ text, venues, now: START });
    expect(s.picks.map((p) => p.placeId)).not.toContain('p-roof');
    expect(s.draft!.placeId).not.toBe('p-roof');
    expect(suggestBooking({ text, venues: [venues[0]!], now: START })).toMatchObject({ picks: [], draft: null });
  });

  it('a venue named in the Ask is still picked, whatever else is refused', () => {
    const s = suggestBooking({ text: 'book Demo Jazz Lounge for 4 on Friday, no jazz', venues, now: START });
    expect(s.picks[0]).toMatchObject({ placeId: 'p-jazz' });
  });

  it('asks for what is missing instead of guessing a head count', () => {
    const s = suggestBooking({ text: 'jazz tonight at 9pm', venues, now: START });
    expect(s.draft).toBeNull();
    expect(s.missing).toEqual(['party_size']);
    expect(s.reply).toBe('Demo Jazz Lounge looks right. Tell me how many people, and I’ll get the request ready.');
    const inPlan = suggestBooking({ text: 'jazz tonight at 9pm', venues, now: START, defaults: { partySize: 5 } });
    expect(inPlan.draft).toMatchObject({ placeId: 'p-jazz', partySize: 5 });
  });

  it('a time under 2 hours away is not drafted', () => {
    const s = suggestBooking({ text: 'rooftop for 2 today at 3pm', venues, now: START });
    expect(s.draft).toBeNull();
    expect(s.reply).toContain('less than 2 hours away');
  });

  it('a time with no day that has passed today means tomorrow', () => {
    const s = suggestBooking({ text: 'rooftop for 2 at 1pm', venues, now: START });
    expect(s.draft!.slot).toBe('2026-12-18T10:00:00.000Z');
  });

  it('reads clock times', () => {
    expect(clockFromText('at 8pm')).toEqual({ hour: 20, minute: 0 });
    expect(clockFromText('8:30 pm')).toEqual({ hour: 20, minute: 30 });
    expect(clockFromText('at 19:45')).toEqual({ hour: 19, minute: 45 });
    expect(clockFromText('12am')).toEqual({ hour: 0, minute: 0 });
    expect(clockFromText('for 6 people')).toBeNull();
  });

  it('with nothing bookable, says so', () => {
    expect(suggestBooking({ text: 'rooftop for 6 at 8pm', venues: [], now: START })).toMatchObject({ picks: [], draft: null });
  });
});

describe('the status view', () => {
  it('a draft offers only Send request and says nothing goes before the tap', () => {
    const s = bookingStatus(booking());
    expect(s).toMatchObject({ state: 'draft', tone: 'ready', actions: ['send'], final: false });
    expect(s.detail).toBe('Nothing goes to the venue until you tap Send request.');
  });
});

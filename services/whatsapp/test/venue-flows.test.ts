/* eslint-disable @typescript-eslint/no-explicit-any -- loosely typed mocks and fixtures */
import { beforeEach, describe, expect, it } from 'vitest';
import type { BookingRequestInput } from '../src/flows/venue.js';
import { createDemo, type Demo, lastText, PEOPLE, PLAN, VENUES } from '../src/sim/demo.js';
import { MINUTE } from '../src/util/clock.js';

let d: Demo;
const W = PEOPLE.wanjiru.phone;
const A = PEOPLE.amani.phone;
const V = VENUES.saffron.phone;

function booking(over: Partial<BookingRequestInput> = {}): BookingRequestInput {
  return {
    bookingId: 'bk_1',
    planId: PLAN.planId,
    venueId: VENUES.saffron.venueId,
    placeName: VENUES.saffron.name,
    venuePublicPhone: V,
    partySize: 6,
    slot: PLAN.slot,
    windowStart: PLAN.windowStart,
    windowEnd: PLAN.windowEnd,
    guestFirstName: 'Wanjiru',
    organiserRef: d.ref(W),
    approvedAt: d.clock.now(),
    ...over,
  };
}

const optIn = () => d.gw.registerVenueOptIn({ venueId: VENUES.saffron.venueId, name: VENUES.saffron.name, phone: V, method: 'venue_claim_flow', recordedBy: 'claim_123', evidenceRef: 'claim_123' });

beforeEach(async () => {
  d = createDemo();
  await d.say(W, `JOIN ${PLAN.code}`, 'Wanjiru Demo');
  await d.say(A, `JOIN ${PLAN.code}`, 'Amani Demo');
  d.huddle.lock(PLAN.planId);
});

describe('opt-in before any booking message', () => {
  it('a venue without opt-in gets nothing; the guest gets a wa.me link to send themselves', async () => {
    const r = await d.gw.requestBooking(booking());
    expect(r.route).toBe('deeplink');
    if (r.route !== 'deeplink') return;
    expect(r.url.startsWith(`https://wa.me/${V}?text=`)).toBe(true);
    expect(decodeURIComponent(r.url.split('text=')[1]!)).toBe(r.text);
    expect(r.text).toBe("Hi, I'd like to book a table for 6 on Fri 4 Dec at 8pm (7:30pm to 10pm also works). Name: Wanjiru. Found you on Tonightly.");
    expect(d.graph.to(V)).toHaveLength(0);
  });
  it('with no public number either, there is no route', async () => {
    expect(await d.gw.requestBooking(booking({ venuePublicPhone: undefined }))).toEqual({ route: 'refused', reason: 'no_route' });
  });
  it('the opt-in is recorded in the consent log with its evidence', () => {
    optIn();
    expect(d.gw.ctx.consent.latest(d.hash(V), 'venue_booking_requests')).toMatchObject({ granted: true, source: 'venue_claim_flow', evidenceRef: 'claim_123' });
  });
  it('needs the organiser tap, a slot in the window and 2 hours notice', async () => {
    optIn();
    expect(await d.gw.requestBooking(booking({ approvedAt: undefined }))).toEqual({ route: 'refused', reason: 'needs_organiser_tap' });
    expect(await d.gw.requestBooking(booking({ slot: new Date('2026-12-04T20:00:00Z') }))).toEqual({ route: 'refused', reason: 'slot_outside_window' });
    d.clock.set('2026-12-04T15:30:00Z');
    expect(await d.gw.requestBooking(booking())).toEqual({ route: 'refused', reason: 'too_late' });
  });
});

describe('booking request with buttons', () => {
  beforeEach(() => {
    optIn();
  });
  it('sends the approved template, says AI, and tells Tilly', async () => {
    const r = await d.gw.requestBooking(booking());
    expect(r.route).toBe('whatsapp');
    const text = lastText(d, V);
    expect(text).toContain("Hello, this is Tilly, Tonightly's booking assistant (AI)");
    expect(text).toContain('table for 6 on Fri 4 Dec at 8pm');
    expect(text).toContain('[Yes] [No] [Suggest another time]');
    expect(d.tilly.lastBooking()).toMatchObject({ type: 'request_sent', bookingId: 'bk_1' });
    expect(await d.gw.requestBooking(booking({ bookingId: 'bk_2' }))).toEqual({ route: 'refused', reason: 'already_open' });
  });
  it('Yes confirms, thanks the venue with a code, and tells the crew', async () => {
    await d.gw.requestBooking(booking());
    await d.tapTemplate(V, 'v1:bk:bk_1:yes', 'Yes');
    const b = d.gw.ctx.bookings.get('bk_1')!;
    expect(b.state).toBe('confirmed');
    expect(b.code).toMatch(/^TNL-[A-Z2-9]{4}$/);
    expect(lastText(d, V)).toMatch(/\bAI\b/);
    expect(lastText(d, V)).toContain(`Booking code ${b.code}`);
    expect(lastText(d, A)).toContain(`Your table at Saffron Yard is set: Fri 4 Dec at 8pm, table for 6. Booking code ${b.code}.`);
    expect(d.tilly.bookingEvents.map((e) => e.type)).toContain('venue_confirmed');
  });
  it('No declines and the crew hears there is no charge', async () => {
    await d.gw.requestBooking(booking());
    await d.tapTemplate(V, 'v1:bk:bk_1:no', 'No');
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('declined');
    expect(lastText(d, A)).toContain("You haven't been charged");
  });
  it('another venue cannot answer this booking', async () => {
    await d.gw.requestBooking(booking());
    d.gw.registerVenueOptIn({ venueId: 'venue_other', name: 'Other', phone: '15550100950', method: 'email', recordedBy: 'ops_1' });
    await d.tapTemplate('15550100950', 'v1:bk:bk_1:yes', 'Yes');
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('sent');
  });
});

describe('counter-offers', () => {
  beforeEach(async () => {
    optIn();
    await d.gw.requestBooking(booking());
  });
  it('free text "full at 8, can do 9:30pm" becomes a counter-offer for the organiser only', async () => {
    await d.say(V, 'Sorry we are full at 8, we can do 9:30pm');
    const b = d.gw.ctx.bookings.get('bk_1')!;
    expect(b.state).toBe('counter_offered');
    expect(b.counter?.toISOString()).toBe('2026-12-04T18:30:00.000Z');
    expect(lastText(d, W)).toContain('Update from Tilly: Saffron Yard is full at 8pm but can do 9:30pm on Fri 4 Dec. Should Tilly take that time?');
    expect(lastText(d, A)).not.toContain('Update from Tilly');
    expect(d.tilly.bookingEvents.some((e) => e.type === 'venue_counter_offer')).toBe(true);
  });
  it('only the organiser can accept; the venue then confirms the new time', async () => {
    await d.say(V, 'we can do 9:30pm');
    await d.tapTemplate(A, 'v1:ctr:bk_1:accept', 'Take it');
    expect(lastText(d, A)).toBe('Only the organiser can change the booking.');
    await d.tapTemplate(W, 'v1:ctr:bk_1:accept', 'Take it');
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('counter_accepted');
    expect(lastText(d, V)).toContain('the guest is happy with 9:30pm on Fri 4 Dec');
    await d.tap(V, 'v1:bk:bk_1:yes', 'Yes');
    const b = d.gw.ctx.bookings.get('bk_1')!;
    expect(b.state).toBe('confirmed');
    expect(b.slot.toISOString()).toBe('2026-12-04T18:30:00.000Z');
  });
  it('"Suggest another time" asks the venue for a time, then reads it', async () => {
    await d.tapTemplate(V, 'v1:bk:bk_1:alt', 'Suggest another time');
    expect(lastText(d, V)).toContain('what time could you do instead?');
    await d.say(V, '21:00');
    expect(d.gw.ctx.bookings.get('bk_1')!.counter?.toISOString()).toBe('2026-12-04T18:00:00.000Z');
  });
  it('the organiser can decline the counter-offer', async () => {
    await d.say(V, 'only at 10pm');
    await d.tapTemplate(W, 'v1:ctr:bk_1:decline', 'Find another');
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('closed');
    expect(d.tilly.lastBooking()).toMatchObject({ type: 'counter_declined' });
  });
});

describe('unclear replies', () => {
  beforeEach(async () => {
    optIn();
    await d.gw.requestBooking(booking());
  });
  it('"ok" is not a confirmation: the venue is asked once to tap', async () => {
    await d.say(V, 'ok');
    const b = d.gw.ctx.bookings.get('bk_1')!;
    expect(b.state).toBe('awaiting_confirm');
    expect((d.graph.last(V)!.body as any).interactive.action.buttons.map((x: any) => x.reply.title)).toEqual(['Yes', 'No', 'Another time']);
  });
  it('a second unclear reply goes to a human', async () => {
    await d.say(V, 'hmm');
    await d.say(V, '???');
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('needs_human');
    expect(d.tilly.lastBooking()).toMatchObject({ type: 'needs_human' });
  });
  it('another day goes to a human', async () => {
    await d.say(V, 'full tonight, tomorrow at 8pm?');
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('needs_human');
  });
  it('"let me check" waits without a reply', async () => {
    const n = d.graph.to(V).length;
    await d.say(V, 'let me check');
    expect(d.graph.to(V).length).toBe(n);
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('sent');
  });
});

describe('timeouts and caps', () => {
  beforeEach(() => {
    optIn();
  });
  it('follow-up at 20 min in peak hours, then gives up at 45 min', async () => {
    d.clock.set('2026-12-04T14:10:00Z'); // Fri 5:10pm Nairobi: peak (plan 03, 8.3)
    await d.gw.requestBooking(booking());
    d.clock.advance(19 * MINUTE);
    await d.gw.tick();
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('sent');
    d.clock.advance(1 * MINUTE);
    await d.gw.tick();
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('followed_up');
    expect(lastText(d, V)).toContain('Hello again, this is Tilly');
    d.clock.advance(25 * MINUTE);
    await d.gw.tick();
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('no_reply');
    expect(d.tilly.lastBooking()).toMatchObject({ type: 'venue_no_reply', stage: 'gave_up' });
  });
  it('follow-up waits 30 min outside peak', async () => {
    d.clock.set('2026-12-04T06:00:00Z'); // 9am Nairobi: off-peak
    await d.gw.requestBooking(booking());
    d.clock.advance(25 * MINUTE);
    await d.gw.tick();
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('sent');
    d.clock.advance(5 * MINUTE);
    await d.gw.tick();
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('followed_up');
  });
  it('hard stop 2 hours before the booking time', async () => {
    d.clock.set('2026-12-04T14:50:00Z');
    await d.gw.requestBooking(booking());
    await d.say(V, 'let me check');
    d.clock.set('2026-12-04T15:00:00Z');
    await d.gw.tick();
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('closed');
    expect(d.tilly.lastBooking()).toMatchObject({ type: 'venue_no_reply', stage: 'hard_stop' });
  });
  it('never more than 6 messages to the venue per booking', async () => {
    await d.gw.requestBooking(booking());
    d.gw.ctx.bookings.get('bk_1')!.messagesToVenue = 6;
    const n = d.graph.to(V).length;
    await d.say(V, 'hmm');
    expect(d.graph.to(V).length).toBe(n);
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('needs_human');
  });
  it('at most 3 booking attempts per plan', async () => {
    for (const id of ['bk_1', 'bk_2', 'bk_3']) {
      await d.gw.requestBooking(booking({ bookingId: id }));
      await d.tapTemplate(V, `v1:bk:${id}:no`, 'No');
    }
    expect(await d.gw.requestBooking(booking({ bookingId: 'bk_4' }))).toEqual({ route: 'refused', reason: 'too_many_attempts' });
  });
  it('a failed delivery hands the booking to a human', async () => {
    const r = await d.gw.requestBooking(booking());
    if (r.route !== 'whatsapp') throw new Error('expected whatsapp');
    await d.deliver(d.inbound.status(r.messageId, V, 'failed', d.clock.now(), { errors: [{ code: 131026, title: 'Message undeliverable' }] }));
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('needs_human');
    expect(d.tilly.bookingEvents.some((e) => e.type === 'delivery_failed')).toBe(true);
  });
});

describe('venue STOP', () => {
  it('revokes the opt-in at once, closes open bookings and tells Tilly', async () => {
    optIn();
    await d.gw.requestBooking(booking());
    await d.say(V, 'STOP');
    expect(lastText(d, V)).toContain("Tonightly won't send you booking requests any more");
    expect(d.gw.ctx.venues.isOptedIn(VENUES.saffron.venueId)).toBe(false);
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('closed');
    expect(d.tilly.lastBooking()).toMatchObject({ type: 'venue_opted_out', closedBookings: ['bk_1'] });
    const r = await d.gw.requestBooking(booking({ bookingId: 'bk_2' }));
    expect(r.route).toBe('deeplink');
  });
});

describe('review fixes', () => {
  beforeEach(() => {
    optIn();
  });
  it('"Not sure, let me check" does not confirm', async () => {
    await d.gw.requestBooking(booking());
    await d.say(V, 'Not sure, let me check');
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('sent');
  });
  it('a reply for a different party size is not a confirmation', async () => {
    await d.gw.requestBooking(booking());
    await d.say(V, 'Yes for 4 only, not 6');
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('awaiting_confirm');
  });
  it('at the message cap a yes still confirms and the venue still gets the code', async () => {
    await d.gw.requestBooking(booking());
    d.gw.ctx.bookings.get('bk_1')!.messagesToVenue = 6;
    await d.tapTemplate(V, 'v1:bk:bk_1:yes', 'Yes');
    const b = d.gw.ctx.bookings.get('bk_1')!;
    expect(b.state).toBe('confirmed');
    expect(lastText(d, V)).toContain(b.code!);
    expect(d.tilly.bookingEvents.some((e) => e.type === 'needs_human')).toBe(false);
  });
  it('a counter-offer less than 2 hours away goes to a human', async () => {
    d.clock.set('2026-12-04T13:30:00Z'); // 4:30pm Nairobi, slot 8pm
    await d.gw.requestBooking(booking());
    await d.say(V, 'we can do 6pm');
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('needs_human');
    expect(d.graph.to(W).some((m) => (m.body as any).template?.name === 'booking_counter_offer')).toBe(false);
  });
  it('the hard stop uses the accepted counter time', async () => {
    await d.gw.requestBooking(booking());
    await d.say(V, 'we can do 7:30pm');
    await d.tapTemplate(W, 'v1:ctr:bk_1:accept', 'Take it');
    d.clock.set('2026-12-04T14:35:00Z'); // under 2h before 7:30pm
    await d.gw.tick();
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('closed');
  });
  it('the organiser can answer a counter-offer from the app; others cannot', async () => {
    await d.gw.requestBooking(booking());
    await d.say(V, 'we can do 9:30pm');
    const offered = new Date('2026-12-04T18:30:00Z');
    expect(await d.gw.counterDecision({ bookingId: 'bk_1', memberRef: d.ref(A), answer: 'accept', offered })).toBe('not_organiser');
    expect(await d.gw.counterDecision({ bookingId: 'bk_1', memberRef: d.ref(W), answer: 'accept', offered: new Date('2026-12-04T19:00:00Z') })).toBe('stale');
    expect(await d.gw.counterDecision({ bookingId: 'bk_1', memberRef: d.ref(W), answer: 'accept', offered })).toBe('accepted');
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('counter_accepted');
  });
  it('a booking with a human blocks a second request for the same plan', async () => {
    await d.gw.requestBooking(booking());
    await d.say(V, 'hmm');
    await d.say(V, '???');
    expect(await d.gw.requestBooking(booking({ bookingId: 'bk_2' }))).toEqual({ route: 'refused', reason: 'already_open' });
  });
  it('while the guest decides, a venue "No" withdraws and other text goes to a human', async () => {
    await d.gw.requestBooking(booking());
    await d.say(V, 'we can do 9:30pm');
    await d.say(V, 'thanks');
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('counter_offered');
    await d.say(V, 'actually 10pm would be better');
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('needs_human');
  });
  it('an old or future organiser tap is refused', async () => {
    expect(await d.gw.requestBooking(booking({ approvedAt: new Date(d.clock.now().getTime() - 20 * MINUTE) }))).toEqual({ route: 'refused', reason: 'needs_organiser_tap' });
    expect(await d.gw.requestBooking(booking({ approvedAt: new Date(d.clock.now().getTime() + 10 * MINUTE) }))).toEqual({ route: 'refused', reason: 'needs_organiser_tap' });
  });
});

describe('second review round', () => {
  beforeEach(() => {
    optIn();
  });
  it('after handover, venue messages are passed on silently, not answered "no booking"', async () => {
    await d.gw.requestBooking(booking());
    await d.say(V, 'hmm');
    await d.say(V, '???');
    const n = d.graph.to(V).length;
    await d.say(V, 'What name is it under?');
    expect(d.graph.to(V).length).toBe(n);
    expect(d.tilly.lastBooking()).toMatchObject({ type: 'needs_human', reason: expect.stringContaining('staff') });
  });
  it('the hard stop during a counter-offer follows the offered time', async () => {
    d.clock.set('2026-12-04T14:50:00Z'); // 5:50pm; slot 8pm
    await d.gw.requestBooking(booking());
    await d.say(V, 'we can do 9:30pm');
    d.clock.set('2026-12-04T15:10:00Z'); // under 2h before 8pm, over 2h before 9:30pm, not stalled
    await d.gw.tick();
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('counter_offered');
  });
  it('the organiser is not asked about a counter-offer the cap sent to a human', async () => {
    await d.gw.requestBooking(booking());
    d.gw.ctx.bookings.get('bk_1')!.messagesToVenue = 6;
    await d.say(V, 'we can do 9:30pm');
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('needs_human');
    expect(d.graph.to(W).some((m) => (m.body as any).template?.name === 'booking_counter_offer')).toBe(false);
  });
});

describe('only a tap confirms', () => {
  beforeEach(() => {
    optIn();
  });
  it('a typed "Yes" gets the booking restated with buttons; the tap confirms', async () => {
    await d.gw.requestBooking(booking());
    await d.say(V, 'Yes we have a table');
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('awaiting_confirm');
    expect(lastText(d, V)).toContain('To confirm, please tap Yes for this booking: table for 6 on Fri 4 Dec at 8pm, guest name Wanjiru.');
    expect(d.tilly.bookingEvents.some((e) => e.type === 'venue_confirmed')).toBe(false);
    await d.tap(V, 'v1:bk:bk_1:yes', 'Yes');
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('confirmed');
  });
  it('typing yes twice instead of tapping goes to a human', async () => {
    await d.gw.requestBooking(booking());
    await d.say(V, 'Yes');
    await d.say(V, 'yes yes');
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('needs_human');
  });
});

describe('fourth review round: stale Yes after a counter-offer', () => {
  it('a Yes on the original 8pm request does not confirm the accepted 9:30pm', async () => {
    optIn();
    const r = await d.gw.requestBooking(booking());
    if (r.route !== 'whatsapp') throw new Error('expected whatsapp');
    await d.say(V, 'we can do 9:30pm');
    await d.tapTemplate(W, 'v1:ctr:bk_1:accept', 'Take it');
    await d.tapTemplate(V, 'v1:bk:bk_1:yes', 'Yes', r.messageId); // tap on the first message
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('counter_accepted');
    expect(lastText(d, V)).toContain('at 9:30pm');
    await d.tap(V, 'v1:bk:bk_1:yes', 'Yes'); // tap on the restatement
    const b = d.gw.ctx.bookings.get('bk_1')!;
    expect(b.state).toBe('confirmed');
    expect(b.slot.toISOString()).toBe('2026-12-04T18:30:00.000Z');
  });
});

describe('fifth review round: a Yes agrees only to the time on the message it answers', () => {
  beforeEach(async () => {
    optIn();
    await d.gw.requestBooking(booking());
    await d.say(V, 'we can do 9:30pm');
    await d.tapTemplate(W, 'v1:ctr:bk_1:accept', 'Take it');
  });
  it('"Another time" then Yes on the 9:30 message does not confirm 8pm', async () => {
    const msg930 = d.graph.last(V)!.messageId;
    await d.tap(V, 'v1:bk:bk_1:alt', 'Another time', msg930);
    await d.tap(V, 'v1:bk:bk_1:yes', 'Yes', msg930);
    const b = d.gw.ctx.bookings.get('bk_1')!;
    expect(b.state).not.toBe('confirmed');
    expect(b.slot.toISOString()).toBe(PLAN.slot.toISOString());
  });
  it('a new typed time after the acceptance goes to a human', async () => {
    await d.say(V, 'actually 10pm');
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('needs_human');
  });
  it('every clarify message states the time it asks about', async () => {
    await d.say(V, 'hmm');
    expect(lastText(d, V)).toContain('at 9:30pm');
    await d.tap(V, 'v1:bk:bk_1:yes', 'Yes');
    expect(d.gw.ctx.bookings.get('bk_1')!.slot.toISOString()).toBe('2026-12-04T18:30:00.000Z');
  });
  it('a Yes with no reply context is restated, not confirmed', async () => {
    await d.deliver(d.inbound.button(V, 'v1:bk:bk_1:yes', 'Yes', d.clock.now())); // no context.id
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('counter_accepted');
  });
});

describe('sixth review round: an old "Take it" cannot accept a newer offer', () => {
  it('Take it on the 9pm message after the venue moved to 10pm is refused', async () => {
    optIn();
    await d.gw.requestBooking(booking());
    await d.say(V, 'we can do 9pm');
    const n1 = d.graph.last(W)!.messageId;
    await d.tapTemplate(W, 'v1:ctr:bk_1:accept', 'Take it', n1);
    await d.tap(V, 'v1:bk:bk_1:alt', 'Another time');
    await d.say(V, '10pm');
    const n2 = d.graph.last(W)!.messageId;
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('counter_offered');
    await d.tapTemplate(W, 'v1:ctr:bk_1:accept', 'Take it', n1);
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('counter_offered');
    expect(lastText(d, W)).toContain('changed its offer');
    await d.tapTemplate(W, 'v1:ctr:bk_1:accept', 'Take it', n2); // the 10pm message
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('counter_accepted');
    expect(d.gw.ctx.bookings.get('bk_1')!.counter!.toISOString()).toBe('2026-12-04T19:00:00.000Z');
  });
});

/* eslint-disable @typescript-eslint/no-explicit-any -- loosely typed mocks and fixtures */
import { beforeEach, describe, expect, it } from 'vitest';
import { PLAN, VENUES } from '../../src/sim/demo.js';
import { HOUR, MINUTE } from '../../src/util/clock.js';
import { copy } from '../../src/templates/copy.js';
import { encodeVenueTap, HARD_STOP_BEFORE_SLOT_MS, MAX_MESSAGES_PER_BOOKING, type ReplyContext, type TapAnswer, type VenueReplyContext } from '../../src/venue/index.js';
import { BOOKING_RULES } from '../../src/flows/venue.js';
import { bookingInput, openRequest, setup, STRANGER, tapped, typed, V, V2, type Demo } from './support.js';

let d: Demo;
let ctx: VenueReplyContext;
let desk: Awaited<ReturnType<typeof setup>>['desk'];
let bookingId: string;
let requestId: string;

const booking = () => ctx.bookings.get(bookingId)!;
const tapId = (context: ReplyContext, answer: TapAnswer) => encodeVenueTap({ bookingId, context, answer });
/** A tap on one of the request template's buttons, answering the request message. */
const tapRequest = (answer: 'yes' | 'no' | 'alt', replyTo = requestId) => tapped(d, ctx, V, tapId('request', answer), answer, replyTo);
const events = () => (d.tilly as any).bookingEvents.map((e: any) => e.type);

beforeEach(async () => {
  ({ d, ctx, desk } = await setup());
  ({ bookingId, requestId } = await openRequest(d));
});

describe('button replies update the booking (request)', () => {
  it('Yes on the request message confirms: confirmed, a code, the time on offer, Tilly told, the venue thanked, the group owed a notice', async () => {
    const r = await tapRequest('yes');
    expect(r).toMatchObject({ handled: true, update: { kind: 'confirmed' }, notify: { kind: 'confirmed' } });
    expect(booking().state).toBe('confirmed');
    expect(booking().code).toMatch(/^TNL-[A-Z2-9]{4}$/);
    expect(booking().slot).toEqual(PLAN.slot);
    expect(booking().venueRepliedAt).toBeInstanceOf(Date);
    expect(events()).toContain('venue_confirmed');
    if (!r.handled) return;
    expect(r.venueMessage).toMatchObject({ purpose: 'booking_thanks', closing: true });
    expect((r.venueMessage!.message as any).body).toContain(booking().code);
    expect(desk.open()).toHaveLength(0);
  });

  it('No declines: declined, Tilly told, the venue thanked, the group owed a notice', async () => {
    const r = await tapRequest('no');
    expect(r).toMatchObject({ handled: true, update: { kind: 'declined' }, notify: { kind: 'declined' } });
    expect(booking().state).toBe('declined');
    expect(booking().code).toBeUndefined();
    expect(events()).toContain('venue_declined');
    if (r.handled) expect((r.venueMessage!.message as any).body).toBe(copy.venueThanksDeclined);
  });

  it('Another time asks the venue which time, and a typed time after it becomes a counter-offer for the organiser', async () => {
    const r = await tapRequest('alt');
    expect(r).toMatchObject({ handled: true, update: { kind: 'asked_for_time' } });
    expect(booking().state).toBe('awaiting_time');
    if (r.handled) expect((r.venueMessage!.message as any).body).toBe(copy.venueAskTime);
    const next = await typed(d, ctx, V, '9pm please');
    expect(next).toMatchObject({ handled: true, update: { kind: 'counter_offered' }, notify: { kind: 'counter_offer' } });
    expect(booking().state).toBe('counter_offered');
    expect(booking().counter?.toISOString()).toBe('2026-12-04T18:00:00.000Z');
    expect(events()).toContain('venue_counter_offer');
  });

  it('a Yes that does not answer the time now on offer never confirms (no reply-to, or an unknown one)', async () => {
    for (const replyTo of [undefined, 'wamid.NOT_OURS']) {
      ({ d, ctx, desk } = await setup());
      ({ bookingId, requestId } = await openRequest(d));
      const r = await tapped(d, ctx, V, tapId('request', 'yes'), 'Yes', replyTo);
      expect(r).toMatchObject({ handled: true, update: { kind: 'asked_to_tap' } });
      expect(booking().state).toBe('awaiting_confirm');
      expect(booking().code).toBeUndefined();
    }
  });

  it('Yes after the booking ended changes nothing and says it closed', async () => {
    await tapRequest('yes');
    const code = booking().code;
    const again = await tapRequest('yes');
    expect(again).toMatchObject({ handled: true, update: { kind: 'late_reply', reason: 'booking_ended' } });
    expect(booking().code).toBe(code);
    expect(events().filter((t: string) => t === 'venue_confirmed')).toHaveLength(1);
  });

  it('a No tap on the request buttons after the venue\'s yes is a venue cancelling: urgent desk item, organiser notice, Tilly needs_human', async () => {
    await tapRequest('yes');
    const r = await tapRequest('no');
    expect(r).toMatchObject({ handled: true, update: { kind: 'venue_cancelled' }, notify: { kind: 'venue_cancelled' }, desk: { priority: 'urgent' } });
    expect(events()).toContain('needs_human');
    expect(booking().state).toBe('confirmed');
    expect((booking() as any).venueCancelled).toBe(true);
  });

  it('an Another time tap on the request buttons after the venue\'s yes goes to the desk as venue_wants_other_time', async () => {
    await tapRequest('yes');
    const r = await tapRequest('alt');
    expect(r).toMatchObject({ handled: true, update: { kind: 'venue_wants_other_time' }, desk: {} });
    expect(booking().state).toBe('confirmed');
  });

  it('a tap on a booking id that is not ours is read as unknown and changes nothing', async () => {
    const r = await tapped(d, ctx, V, encodeVenueTap({ bookingId: 'bk_missing', context: 'request', answer: 'yes' }), 'Yes', requestId);
    expect(r).toEqual({ handled: false, reason: 'unknown_booking' });
    expect(booking().state).toBe('sent');
  });
});

describe('typed replies update the booking', () => {
  it('"ndio" is a clear yes but typed text never confirms: the booking is restated with buttons, once', async () => {
    const r = await typed(d, ctx, V, 'ndio', requestId);
    expect(r).toMatchObject({ handled: true, reading: { answer: 'yes' }, update: { kind: 'asked_to_tap' } });
    expect(booking().state).toBe('awaiting_confirm');
    expect(booking().code).toBeUndefined();
    expect(events()).not.toContain('venue_confirmed');
    if (!r.handled) return;
    const m = r.venueMessage!;
    expect(m.message.type).toBe('buttons');
    expect(m.asks).toEqual(PLAN.slot);
    expect((m.message as any).body).toContain('table for 6 on Fri 4 Dec at 8pm, guest name Wanjiru');
    expect((m.message as any).buttons.map((b: any) => b.title)).toEqual(['Yes', 'No', 'Another time']);
    // a typed yes again goes to the desk instead of looping
    const second = await typed(d, ctx, V, 'ndio ndio');
    expect(second).toMatchObject({ handled: true, update: { kind: 'sent_to_desk' } });
    expect(booking().state).toBe('needs_human');
  });

  it('"sorry full" declines', async () => {
    const r = await typed(d, ctx, V, 'sorry full', requestId);
    expect(r).toMatchObject({ handled: true, reading: { answer: 'no' }, update: { kind: 'declined' }, notify: { kind: 'declined' } });
    expect(booking().state).toBe('declined');
  });

  it('"can do 9pm" is a counter-offer for 9pm: the organiser decides, nothing is accepted here', async () => {
    const r = await typed(d, ctx, V, 'can do 9pm', requestId);
    expect(r).toMatchObject({ handled: true, update: { kind: 'counter_offered' }, notify: { kind: 'counter_offer' } });
    if (r.handled && r.notify?.kind === 'counter_offer') expect(r.notify.offered.toISOString()).toBe('2026-12-04T18:00:00.000Z');
    expect(booking().state).toBe('counter_offered');
    expect(booking().code).toBeUndefined();
  });

  it('a Swahili time is read: "tunaweza saa tatu usiku" is 9pm', async () => {
    await typed(d, ctx, V, 'tunaweza saa tatu usiku', requestId);
    expect(booking().state).toBe('counter_offered');
    expect(booking().counter?.toISOString()).toBe('2026-12-04T18:00:00.000Z');
  });

  it('a counter-offer for a time less than 2 hours away goes to the desk', async () => {
    d.clock.set('2026-12-04T15:40:00Z'); // 6:40pm; the slot is 8pm, a 7pm offer is 80 minutes away
    const r = await typed(d, ctx, V, 'we can do 7pm', requestId);
    expect(r).toMatchObject({ handled: true, update: { kind: 'sent_to_desk' } });
    expect(booking().state).toBe('needs_human');
  });

  it('a question about size, time or name is answered from the approved details only, at most twice', async () => {
    const r = await typed(d, ctx, V, 'how many people?', requestId);
    expect(r).toMatchObject({ handled: true, update: { kind: 'answered_from_details', topic: 'party_size' } });
    expect(booking().state).toBe('sent');
    if (r.handled) expect((r.venueMessage!.message as any).body).toContain('the table is for 6 on Fri 4 Dec at 8pm, guest name Wanjiru');
    await typed(d, ctx, V, 'what time?');
    const third = await typed(d, ctx, V, 'jina la mgeni?');
    expect(third).toMatchObject({ handled: true, update: { kind: 'sent_to_desk' } });
    expect(desk.open()).toHaveLength(1);
  });

  it('a question answered first does not use up the one restate: a typed yes after it is still asked to tap', async () => {
    await typed(d, ctx, V, 'how many people?', requestId);
    const r = await typed(d, ctx, V, 'ndio');
    expect(r).toMatchObject({ handled: true, update: { kind: 'asked_to_tap' } });
    expect(booking().state).toBe('awaiting_confirm');
    expect(await typed(d, ctx, V, 'ndio')).toMatchObject({ update: { kind: 'sent_to_desk' } });
  });

  it('any other question goes to the desk, with the venue words', async () => {
    const r = await typed(d, ctx, V, 'Do you have parking?', requestId);
    expect(r).toMatchObject({ handled: true, update: { kind: 'sent_to_desk' } });
    expect(booking().state).toBe('needs_human');
    expect(desk.open()[0]).toMatchObject({ bookingId, priority: 'normal', quote: 'Do you have parking?' });
  });

  it('money is never agreed: the desk gets it as urgent and nothing is confirmed', async () => {
    const r = await typed(d, ctx, V, 'yes but please pay a deposit of 2000 on mpesa', requestId);
    expect(r).toMatchObject({ handled: true, update: { kind: 'deposit_asked' } });
    expect(booking().state).toBe('needs_human');
    expect(booking().code).toBeUndefined();
    expect(desk.open()[0]!.priority).toBe('urgent');
  });

  it('"let me check" waits: no state change, no message, and the follow-up timer stops', async () => {
    const r = await typed(d, ctx, V, 'let me check', requestId);
    expect(r).toMatchObject({ handled: true, update: { kind: 'waiting' } });
    expect(booking().state).toBe('sent');
    expect(booking().venueRepliedAt).toBeInstanceOf(Date);
    if (r.handled) expect(r.venueMessage).toBeUndefined();
  });

  it('STOP is read as stop and leaves the opt-out itself to the flows (nothing is closed or sent here)', async () => {
    const r = await typed(d, ctx, V, 'stop', requestId);
    expect(r).toMatchObject({ handled: true, update: { kind: 'stop' } });
    expect(booking().state).toBe('sent');
  });

  it('while the guest decides on the venue\'s other time: thanks and ok do nothing, no withdraws it, the rest goes to the desk', async () => {
    await typed(d, ctx, V, 'can do 9pm', requestId);
    expect(await typed(d, ctx, V, 'thanks')).toMatchObject({ update: { kind: 'waiting' } });
    expect(await typed(d, ctx, V, 'ok')).toMatchObject({ update: { kind: 'waiting' } });
    expect(booking().state).toBe('counter_offered');
    expect(await typed(d, ctx, V, 'actually no, sorry')).toMatchObject({ update: { kind: 'declined' } });
    expect(booking().state).toBe('declined');
  });

  it('a photo or voice note goes to the desk', async () => {
    const r = await (await import('./support.js')).receive(d, ctx, d.inbound.image(V, 'media_1', d.clock.now()));
    expect(r).toMatchObject({ handled: true, update: { kind: 'sent_to_desk' }, reading: { reason: 'not_text' } });
  });
});

describe('a reply that cannot be read with confidence goes to the desk and never confirms', () => {
  it.each(['hmm', 'full tonight, tomorrow at 8pm?', 'yes but only until 10', 'yes for 4 only', 'we close at 11', 'saa 9', '🙂', 'yes no'])('"%s"', async (text) => {
    const r = await typed(d, ctx, V, text, requestId);
    expect(r).toMatchObject({ handled: true, update: { kind: 'sent_to_desk' }, desk: { bookingId, priority: 'normal' } });
    expect(booking().state).toBe('needs_human');
    expect(booking().code).toBeUndefined();
    expect(events()).not.toContain('venue_confirmed');
    expect(events()).toContain('needs_human');
    expect(desk.open()).toHaveLength(1);
    if (r.handled) expect((r.venueMessage!.message as any).body).toBe(copy.venueHandedToHuman);
  });
  it('a later message while the desk handles it is passed on, with no reply to the venue', async () => {
    await typed(d, ctx, V, 'hmm', requestId);
    const r = await typed(d, ctx, V, 'yes ok come');
    expect(r).toMatchObject({ handled: true, update: { kind: 'sent_to_desk' } });
    expect(booking().state).toBe('needs_human');
    expect(desk.open()).toHaveLength(2);
    if (r.handled) expect(r.venueMessage).toBeUndefined();
  });
  it('a tap we cannot decode goes to the desk, never a yes', async () => {
    const r = await tapped(d, ctx, V, 'v1:bk:bk_1:definitely', 'Yes', requestId);
    expect(r).toMatchObject({ handled: true, reading: { answer: 'unclear', reason: 'bad_button' }, update: { kind: 'sent_to_desk' } });
    expect(booking().state).toBe('needs_human');
  });
  it('no typed text, however clear, ever confirms: every yes-like reply leaves the booking unconfirmed', async () => {
    for (const text of ['Yes', 'ndio', 'sawa', 'confirmed', "you're booked, see you", 'no problem', '8pm works', 'ok', '👍', 'hakuna shida']) {
      ({ d, ctx, desk } = await setup());
      ({ bookingId, requestId } = await openRequest(d));
      await typed(d, ctx, V, text, requestId);
      expect(booking().state, text).not.toBe('confirmed');
      expect(booking().code, text).toBeUndefined();
    }
  });
  it('at the 6-message cap a reply that needs a message goes to the desk, with no message', async () => {
    const b = booking();
    b.messagesToVenue = MAX_MESSAGES_PER_BOOKING;
    ctx.bookings.put(b);
    const r = await typed(d, ctx, V, 'ndio', requestId);
    expect(r).toMatchObject({ handled: true, update: { kind: 'sent_to_desk' } });
    if (r.handled) expect(r.venueMessage).toBeUndefined();
    expect(booking().state).toBe('needs_human');
  });
});

describe('a reply from a number that is not the venue\'s is ignored and logged', () => {
  const ignoredLogs = () => (d.logger as any).entries.filter((e: any) => e.event === 'venue.reply_ignored');

  it('a stranger\'s tap and typed Yes change nothing and are logged without the number', async () => {
    const before = JSON.stringify(booking());
    const a = await tapped(d, ctx, STRANGER, tapId('request', 'yes'), 'Yes', requestId);
    const b = await typed(d, ctx, STRANGER, 'yes confirmed', requestId);
    expect(a).toEqual({ handled: false, reason: 'not_a_venue_number' });
    expect(b).toEqual({ handled: false, reason: 'not_a_venue_number' });
    expect(JSON.stringify(booking())).toBe(before);
    expect(events()).not.toContain('venue_confirmed');
    expect(desk.open()).toHaveLength(0);
    const logs = ignoredLogs();
    expect(logs).toHaveLength(2);
    expect(logs[0].data.reason).toBe('not_a_venue_number');
    expect(logs[0].data.from).toMatch(/^ph_/); // a hash
    expect(JSON.stringify(logs)).not.toContain(STRANGER);
  });

  it('another venue\'s number, tapping or replying to this booking\'s message, is ignored and logged', async () => {
    const before = JSON.stringify(booking());
    const a = await tapped(d, ctx, V2, tapId('request', 'yes'), 'Yes', requestId);
    const b = await typed(d, ctx, V2, 'yes we have a table', requestId);
    expect(a).toEqual({ handled: false, reason: 'booking_not_this_venues' });
    expect(b).toEqual({ handled: false, reason: 'booking_not_this_venues' });
    expect(JSON.stringify(booking())).toBe(before);
    expect(ignoredLogs().map((e: any) => e.data.reason)).toEqual(['booking_not_this_venues', 'booking_not_this_venues']);
  });

  it('the right venue with nothing to attach a typed reply to gets "no_booking", not a change', async () => {
    const r = await typed(d, ctx, V2, 'hello?');
    expect(r).toEqual({ handled: false, reason: 'no_booking' });
  });

  it('a venue that said STOP is ignored until START', async () => {
    d.gw.ctx.optOut.add(d.hash(V), d.clock.now());
    const r = await typed(d, ctx, V, 'yes', requestId);
    expect(r).toEqual({ handled: false, reason: 'venue_opted_out' });
    expect(booking().state).toBe('sent');
  });

  it('a number that is not a phone number at all is ignored', async () => {
    const r = await typed(d, ctx, '123', 'yes');
    expect(r).toEqual({ handled: false, reason: 'bad_number' });
  });
});

describe('after a venue\'s yes: reminder, change and cancel', () => {
  const confirmed = async () => {
    await tapRequest('yes');
    expect(booking().state).toBe('confirmed');
    d.clock.set('2026-12-04T09:10:00Z');
  };
  const reminder = (answer: 'yes' | 'no' | 'alt') => tapped(d, ctx, V, tapId('reminder', answer), answer);
  const change = (answer: 'yes' | 'no' | 'alt') => tapped(d, ctx, V, tapId('change', answer), answer);

  it('reminder: Still fine keeps the booking as it is', async () => {
    await confirmed();
    const code = booking().code;
    expect(await reminder('yes')).toMatchObject({ handled: true, update: { kind: 'still_on' } });
    expect(booking()).toMatchObject({ state: 'confirmed', code });
  });
  it('reminder: Can\'t host it is a venue cancelling after its yes: urgent for the desk, the organiser told at once, the booking left for a person', async () => {
    await confirmed();
    const r = await reminder('no');
    expect(r).toMatchObject({ handled: true, update: { kind: 'venue_cancelled' }, notify: { kind: 'venue_cancelled' }, desk: { priority: 'urgent' } });
    expect(events()).toContain('needs_human');
    expect(booking().state).toBe('confirmed');
    expect((booking() as any).venueCancelled).toBe(true);
  });
  it('reminder: Another time asks which time and tells the desk', async () => {
    await confirmed();
    const r = await reminder('alt');
    expect(r).toMatchObject({ handled: true, update: { kind: 'venue_wants_other_time' }, desk: { priority: 'normal' } });
    if (r.handled) expect((r.venueMessage!.message as any).body).toBe(copy.venueAskTime);
    expect(booking().state).toBe('confirmed');
  });
  it('reminder: typed "ndio" is still on; typed "sorry full" goes to the desk, urgent, with no organiser notice yet; typed "can do 9pm" is a request for another time; none change the booking', async () => {
    await confirmed();
    expect(await typed(d, ctx, V, 'ndio')).toMatchObject({ update: { kind: 'still_on' } });
    const full = await typed(d, ctx, V, 'sorry full');
    expect(full).toMatchObject({ update: { kind: 'sent_to_desk' }, desk: { priority: 'urgent' } });
    expect(full.handled && full.notify).toBeFalsy(); // held until a person or a tap confirms
    const r = await typed(d, ctx, V, 'can do 9pm');
    expect(r).toMatchObject({ update: { kind: 'venue_wants_other_time' } });
    if (r.handled && r.update.kind === 'venue_wants_other_time') expect(r.update.time?.toISOString()).toBe('2026-12-04T18:00:00.000Z');
    expect(booking().state).toBe('confirmed');
  });
  it('change: Yes accepts, No keeps the old booking and tells the organiser, Another time asks which time', async () => {
    await confirmed();
    expect(await change('yes')).toMatchObject({ handled: true, update: { kind: 'change_accepted' } });
    expect(await change('no')).toMatchObject({ handled: true, update: { kind: 'change_declined' }, notify: { kind: 'change_declined' } });
    expect(await change('alt')).toMatchObject({ handled: true, update: { kind: 'venue_wants_other_time' }, desk: {} });
    expect(booking().state).toBe('confirmed');
  });
  it('change: a typed reply is never taken as accepting the change: a person reads it', async () => {
    await confirmed();
    for (const text of ['yes', 'ndio', 'no', 'ok']) {
      const r = await receive2(text);
      expect(r).toMatchObject({ handled: true, update: { kind: 'sent_to_desk' } });
    }
    expect(booking().state).toBe('confirmed');
  });
  it('cancel: Got it (or a typed thanks) closes the loop; anything else goes to the desk', async () => {
    await confirmed();
    expect(await tapped(d, ctx, V, tapId('cancel', 'ack'), 'Got it')).toMatchObject({ update: { kind: 'cancel_acknowledged' } });
    ctx = { ...ctx, messageContext: () => 'cancel' };
    expect(await typed(d, ctx, V, 'thanks')).toMatchObject({ update: { kind: 'cancel_acknowledged' } });
    expect(await typed(d, ctx, V, 'but we already bought food for your group')).toMatchObject({ update: { kind: 'sent_to_desk' } });
  });
  it('two confirmed bookings and nothing says which: the desk, never a guess', async () => {
    await confirmed();
    d.clock.set('2026-12-04T09:00:00Z');
    // a second booking with the same venue, confirmed the same way (a made-up row)
    const other = { ...booking(), bookingId: 'bk_2', messageIds: ['wamid.OTHER'], lastActivityAt: new Date(d.clock.now().getTime() + MINUTE) };
    ctx.bookings.put(other);
    const r = await typed(d, ctx, V, 'sorry full');
    expect(r).toMatchObject({ handled: true, update: { kind: 'sent_to_desk' } });
    expect(ctx.bookings.get('bk_1')!.state).toBe('confirmed');
    expect(ctx.bookings.get('bk_2')!.state).toBe('confirmed');
    expect(events()).not.toContain('venue_declined');
  });

  async function receive2(text: string) {
    ctx = { ...ctx, messageContext: () => 'change' };
    return typed(d, ctx, V, text);
  }
});

describe('nothing in this part sends a message', () => {
  it('the venue code is given no sender and no Graph transport, and the simulator Graph sees nothing from it', async () => {
    expect(Object.keys(ctx)).not.toContain('sender');
    expect(Object.keys(ctx)).not.toContain('graph');
    const sentBefore = d.graph.sent.length;
    const callsBefore = d.graph.calls.length;
    const texts = ['ndio', 'sorry full', 'can do 9pm', 'how many people?', 'hmm', 'let me check', 'yes but deposit', 'stop'];
    for (const t of texts) await typed(d, ctx, V, t);
    await tapRequest('yes');
    await tapped(d, ctx, V, tapId('reminder', 'no'), 'x');
    await tapped(d, ctx, STRANGER, tapId('request', 'yes'), 'x');
    expect(d.graph.sent).toHaveLength(sentBefore);
    expect(d.graph.calls).toHaveLength(callsBefore);
  });
  it('run against a gateway context whose sender and transport throw if touched, every reply kind still works', async () => {
    const boom = new Proxy({}, { get: () => { throw new Error('the venue code touched the sender'); } });
    for (const t of ['ndio', 'sorry full', 'can do 9pm', 'hmm', 'how many people?', 'yes but deposit 2000']) {
      ({ d, ctx, desk } = await setup());
      ({ bookingId, requestId } = await openRequest(d));
      const h = { ...ctx, sender: boom, graph: boom } as unknown as VenueReplyContext;
      await expect(typed(d, h, V, t, requestId)).resolves.toMatchObject({ handled: true });
    }
    ({ d, ctx, desk } = await setup());
    ({ bookingId, requestId } = await openRequest(d));
    const h = { ...ctx, sender: boom, graph: boom } as unknown as VenueReplyContext;
    await expect(tapped(d, h, V, tapId('request', 'yes'), 'Yes', requestId)).resolves.toMatchObject({ handled: true, update: { kind: 'confirmed' } });
  });
  it('no source file in src/venue imports a sender or a transport or opens a connection', async () => {
    const { readdirSync, readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const dir = join(import.meta.dirname, '..', '..', 'src', 'venue');
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.ts'))) {
      const code = readFileSync(join(dir, f), 'utf8');
      expect(code, f).not.toMatch(/from '\.\.\/send\/(sender|transport|rate-limit|status|windows)\.js'/);
      expect(code, f).not.toMatch(/\bfetch\s*\(/);
      expect(code, f).not.toMatch(/node:(http|https|net|tls|dgram|child_process)/);
      expect(code, f).not.toMatch(/\.sender\b|\.graph\b|\bGraphTransport\b|\bnew Sender\b/);
    }
  });
});

describe('constants stay in step with the booking flow', () => {
  it('the hard stop and the message cap are the flow\'s', () => {
    expect(HARD_STOP_BEFORE_SLOT_MS).toBe(BOOKING_RULES.hardStopBeforeSlotMs);
    expect(HARD_STOP_BEFORE_SLOT_MS).toBe(2 * HOUR);
    expect(MAX_MESSAGES_PER_BOOKING).toBe(BOOKING_RULES.maxMessagesPerBooking);
  });
});

describe('friendly replies that start with "no" are not a refusal', () => {
  const PHRASES = ['No shida', 'hapana shida', 'no issue', 'No changes, all good', 'no change, see you', "No, it's fine", 'no it\'s ok'];
  it.each(PHRASES)('request: "%s" is not a decline', async (text) => {
    const r = await typed(d, ctx, V, text, requestId);
    expect(r).toMatchObject({ handled: true });
    expect(booking().state).not.toBe('declined');
    expect(r.handled && r.notify).toBeFalsy();
    expect(r.handled && r.reading.answer).not.toBe('no');
  });
  it.each(PHRASES)('reminder: "%s" does not cancel and does not notify the organiser', async (text) => {
    await tapped(d, ctx, V, tapId('request', 'yes'), 'Yes', requestId);
    expect(booking().state).toBe('confirmed');
    const r = await typed(d, ctx, V, text);
    expect(r).toMatchObject({ handled: true, update: { kind: 'still_on' } });
    expect(r.handled && r.notify).toBeFalsy();
    expect(r.handled && r.desk).toBeFalsy();
    expect(booking().state).toBe('confirmed');
  });
});

describe('round 2 fixes: a negation in front of a friendly phrase is never a yes', () => {
  const NEGATED = ['not still on', 'not all good', 'Not still on, we had a fire', 'not all good, the kitchen is down', "we're not good tonight"];
  it.each(NEGATED)('request: "%s" never reads as yes and never confirms', async (text) => {
    const r = await typed(d, ctx, V, text, requestId);
    expect(r.handled && r.reading.answer).not.toBe('yes');
    expect(booking().state).not.toBe('confirmed');
  });
  it.each(NEGATED)('reminder: "%s" goes to the desk, not still_on', async (text) => {
    await tapped(d, ctx, V, tapId('request', 'yes'), 'Yes', requestId);
    const r = await typed(d, ctx, V, text);
    expect(r.handled && r.reading.answer).not.toBe('yes');
    expect(r).toMatchObject({ handled: true });
    expect(r.handled && r.update.kind).not.toBe('still_on');
    expect(r.handled && r.desk).toBeTruthy();
    expect(r.handled && r.notify).toBeFalsy();
  });
});

describe('round 2 fixes: friendly "no, it is fine" and "no change" wording', () => {
  it.each(['no, it is fine', 'No, that is ok', 'no everything is good', 'No changes'])('reminder: "%s" is still_on', async (text) => {
    await tapped(d, ctx, V, tapId('request', 'yes'), 'Yes', requestId);
    const r = await typed(d, ctx, V, text);
    expect(r).toMatchObject({ handled: true, update: { kind: 'still_on' } });
  });
  it.each(['no changes possible tonight', "no, it's ok we will close early"])('reminder: "%s" goes to the desk, not still_on', async (text) => {
    await tapped(d, ctx, V, tapId('request', 'yes'), 'Yes', requestId);
    const r = await typed(d, ctx, V, text);
    expect(r.handled && r.update.kind).not.toBe('still_on');
    expect(r.handled && r.desk).toBeTruthy();
  });
});

describe('round 2 fixes: a venue cancel with the desk is not repeated', () => {
  const noTap = (kind: 'request' | 'reminder') => tapped(d, ctx, V, tapId(kind, 'no'), 'No', kind === 'request' ? requestId : undefined);
  beforeEach(async () => {
    await tapped(d, ctx, V, tapId('request', 'yes'), 'Yes', requestId);
  });
  it('a repeat No tap goes to the desk with no new notice, no Tilly event and no message', async () => {
    const first = await noTap('request');
    expect(first).toMatchObject({ handled: true, update: { kind: 'venue_cancelled' } });
    expect((booking() as any).venueCancelled).toBe(true);
    const before = events().length;
    for (const kind of ['request', 'reminder'] as const) {
      const r = await noTap(kind);
      expect(r).toMatchObject({ handled: true, update: { kind: 'sent_to_desk' } });
      expect(r.handled && r.notify).toBeFalsy();
      expect(r.handled && r.venueMessage).toBeFalsy();
      expect(r.handled && r.desk).toBeTruthy();
    }
    expect(events().length).toBe(before);
  });
  it('a later Yes tap after the cancel reaches the desk, not "closed"', async () => {
    await noTap('request');
    const r = await tapRequest('yes');
    expect(r).toMatchObject({ handled: true, update: { kind: 'sent_to_desk' } });
    expect(r.handled && r.desk).toBeTruthy();
    expect(r.handled && r.venueMessage).toBeFalsy();
    expect(r.handled && r.notify).toBeFalsy();
  });
});

describe('round 2 check fixes', () => {
  const WORDING = [
    'we wont be still on', 'dont think we are still on', 'it doesnt look all good', 'isnt all good', 'we arent still on',
    'aint all good', 'couldnt keep it, all good otherwise', 'we won\u2018t be still on', 'we won\u02BCt be still on', 'nt still on',
    'unable to host, all good otherwise', 'haitakuwa still on',
    'not quite all good', 'not really still on', "it's not really all good", 'not exactly still on', "we won't be still on",
    "doesn't look all good", 'nothing is all good', 'hatuko still on', 'not, all good', 'not.. all good',
  ];
  it.each(WORDING)('request: "%s" never reads as yes', async (text) => {
    const r = await typed(d, ctx, V, text, requestId);
    expect(r.handled && r.reading.answer).not.toBe('yes');
    expect(booking().state).not.toBe('confirmed');
  });
  it.each(WORDING)('reminder: "%s" goes to the desk, never yes, booking not confirmed again', async (text) => {
    await tapped(d, ctx, V, tapId('request', 'yes'), 'Yes', requestId);
    const r = await typed(d, ctx, V, text);
    expect(r.handled && r.reading.answer).not.toBe('yes');
    expect(r.handled && r.update.kind).not.toBe('still_on');
    expect(r.handled && r.desk).toBeTruthy();
  });
  it.each(['all good', 'still on, see you', "we're good", 'No problem, all good'])('reminder: "%s" is still a friendly yes', async (text) => {
    await tapped(d, ctx, V, tapId('request', 'yes'), 'Yes', requestId);
    const r = await typed(d, ctx, V, text);
    expect(r).toMatchObject({ handled: true, update: { kind: 'still_on' } });
  });

  it('after a venue cancel (No tap), the plan can book another place at once', async () => {
    await tapRequest('yes');
    const cancel = await tapRequest('no');
    expect(cancel).toMatchObject({ handled: true, update: { kind: 'venue_cancelled' } });
    const next = await d.gw.requestBooking(bookingInput(d, { bookingId: 'bk_2', venueId: VENUES.mercato.venueId, placeName: VENUES.mercato.name, venuePublicPhone: V2 }));
    expect(next.route).toBe('whatsapp');
  });
  it('a later tap or typed word from the cancelled venue still goes to the desk', async () => {
    await tapRequest('yes');
    await tapRequest('no');
    for (const r of [await tapRequest('yes'), await typed(d, ctx, V, 'sorry about that')]) {
      expect(r).toMatchObject({ handled: true, update: { kind: 'sent_to_desk' } });
      expect(r.handled && r.notify).toBeFalsy();
    }
  });
});

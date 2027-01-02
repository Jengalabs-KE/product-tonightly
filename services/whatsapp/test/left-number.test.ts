/** A venue moved to another number while a request was open at the old one, and then said no. All made up. */
import { beforeEach, describe, expect, it } from 'vitest';
import { createDemo, type Demo, PEOPLE, PLAN, VENUES } from '../src/sim/demo.js';
import { MINUTE } from '../src/util/clock.js';

const OLD = VENUES.saffron.phone;
const NEW = '15550107701';
const ID = VENUES.saffron.venueId;
const NEXT_DOOR = 'venue_next_door';

describe('a request that is open at a number the venue has left', () => {
  let d: Demo;
  const record = (venueId: string, phone: string) => ({ venueId, name: 'Saffron Yard', phone, method: 'venue_claim_flow' as const, recordedBy: 'demo', evidenceRef: `demo:${phone}` });
  const hear = (b: { raw: string; signature: string }) => d.gw.handleWebhook(b.raw, b.signature);
  const say = (phone: string, text: string, line: 'people' | 'venue' = 'venue') => {
    d.inbound.useNumber(line === 'venue' ? d.cfg.venuePhoneNumberId! : d.cfg.phoneNumberId);
    return hear(d.inbound.text(phone, text, d.clock.now()));
  };
  const state = () => d.gw.ctx.bookings.get('bk_1')!.state;
  const closed = () => d.tilly.bookingEvents.flatMap((e) => (e.type === 'venue_opted_out' ? e.closedBookings : []));
  /** Reminder, closing words, hard stop: every timer comes by. How many messages reach either number? */
  const later = async () => {
    const before = d.graph.to(OLD).length + d.graph.to(NEW).length;
    for (const wait of [25, 25, 60, 24 * 60]) {
      d.clock.advance(wait * MINUTE);
      await d.gw.tick();
    }
    return d.graph.to(OLD).length + d.graph.to(NEW).length - before;
  };

  beforeEach(async () => {
    d = createDemo({ venuePhoneNumberId: '100000000000009', venueDisplayNumber: '15550100099' });
    await hear(d.inbound.text(PEOPLE.wanjiru.phone, `JOIN ${PLAN.code}`, d.clock.now(), 'Wanjiru Demo'));
    d.huddle.lock(PLAN.planId);
    d.gw.registerVenueOptIn(record(ID, OLD));
    expect(await d.gw.requestBooking({
      bookingId: 'bk_1', planId: PLAN.planId, venueId: ID, placeName: 'Saffron Yard', partySize: 6, slot: PLAN.slot, windowStart: PLAN.windowStart, windowEnd: PLAN.windowEnd,
      guestFirstName: 'Wanjiru', organiserRef: d.ref(PEOPLE.wanjiru.phone), approvedAt: d.clock.now(),
    })).toMatchObject({ route: 'whatsapp' });
    d.gw.registerVenueOptIn(record(ID, NEW));
    expect(state()).toBe('sent');
  });

  it('no no: it goes on, and its messages come', async () => {
    expect(await later()).toBeGreaterThan(0);
  });

  const NOES: Record<string, () => Promise<unknown>> = {
    'STOP from the new number to our venue number': () => say(NEW, 'STOP'),
    'STOP from the new number to our people number': () => say(NEW, 'STOP', 'people'),
    'STOP from the new number, its words gone': () => d.gw.stopNumber(d.hash(NEW), d.clock.now()),
    'STOP from the old number to our venue number': () => say(OLD, 'STOP'),
    'STOP from the old number to our people number': () => say(OLD, 'STOP', 'people'),
    'STOP from the old number, its words gone': () => d.gw.stopNumber(d.hash(OLD), d.clock.now()),
    "the page's off": () => d.gw.setVenueStatus({ venueId: ID, optedOut: true }),
  };
  for (const [how, no] of Object.entries(NOES))
    it(`${how}: it ends at once, Tilly hears of it once, and nothing more goes`, async () => {
      await no();
      expect([state(), closed()]).toEqual(['closed', ['bk_1']]);
      if (how.includes('old number')) d.gw.ctx.optOut.lift(d.hash(OLD), d.clock.now()); // a START there does not wake it
      expect(await later()).toBe(0);
    });

  for (const [phone, how] of [[NEW, 'STOP from the new number to our venue number'], [OLD, 'STOP from the old number to our venue number']] as const)
    it(`closing words that were held back are not sent after it and a START: ${how}`, async () => {
      const msg = { type: 'template' as const, name: 'venue_booking_closed' as const, vars: ['6', 'Fri 4 Dec', '8pm'] };
      Object.assign(d.gw.ctx.bookings.get('bk_1')!, { state: 'no_reply', later: [{ msg, purpose: 'booking_closed_no_reply', closing: true }] });
      await NOES[how]!();
      d.clock.advance(MINUTE);
      await say(phone, 'START');
      expect([d.gw.ctx.venues.get(ID)!.optedIn, await later()]).toEqual([true, 0]);
    });

  it('the old number is not the venue\'s any more: its STOP does not turn the venue off at the new one', async () => {
    await say(OLD, 'STOP');
    expect(d.gw.ctx.venues.get(ID)).toMatchObject({ optedIn: true, phoneHash: d.hash(NEW) });
  });

  it('a STOP of the new number, where another venue speaks for it, ends it too', async () => {
    d.gw.registerVenueOptIn(record(NEXT_DOOR, NEW));
    await say(NEW, 'STOP');
    expect([state(), closed(), await later()]).toEqual(['closed', ['bk_1'], 0]);
  });

  it('the page\'s off of a venue next door, on either number, leaves it open', async () => {
    for (const phone of [OLD, NEW]) {
      d.gw.registerVenueOptIn(record(NEXT_DOOR, phone));
      await d.gw.setVenueStatus({ venueId: NEXT_DOOR, optedOut: true });
      expect(state()).toBe('sent');
    }
  });

  it('the venue moves on to a number that had sent STOP: it is off, and the request ends', async () => {
    const third = '15550107702';
    await say(third, 'STOP');
    await d.gw.registerStoppedVenue(record(ID, third));
    expect([state(), closed(), await later()]).toEqual(['closed', ['bk_1'], 0]);
  });

  it('a venue that is off already, with a request left open from before: a second no ends it', async () => {
    for (const no of [() => d.gw.setVenueStatus({ venueId: ID, optedOut: true }), () => d.gw.stopNumber(d.hash(NEW), d.clock.now())]) {
      d.gw.registerVenueOptIn(record(ID, NEW));
      await d.gw.setVenueStatus({ venueId: ID, optedOut: true });
      d.gw.ctx.bookings.get('bk_1')!.state = 'sent';
      await no();
      expect(state()).toBe('closed');
      d.gw.ctx.optOut.lift(d.hash(NEW), d.clock.now());
    }
  });
});

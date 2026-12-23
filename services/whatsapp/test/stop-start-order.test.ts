/**
 * STOP and START in the order the person sent them, not the order they were delivered.
 * A START lifts a STOP only if it was sent in the same second or later, wherever a START is read.
 */
import { describe, expect, it } from 'vitest';
import { Gateway } from '../src/gateway.js';
import { OptOutList } from '../src/privacy/optout.js';
import type { PhoneHash } from '../src/privacy/hash.js';
import { createDemo, type Demo, lastText, PEOPLE, VENUES } from '../src/sim/demo.js';

const A = PEOPLE.amani.phone;
const V = VENUES.saffron.phone;
const PLACE = VENUES.saffron.venueId;
const VENUE_NUMBER = '100000000000009';
const MIN = 60_000;

const optIn = (d: Demo) => d.gw.registerVenueOptIn({ venueId: PLACE, name: VENUES.saffron.name, phone: V, method: 'venue_claim_flow', recordedBy: 'claim_1', evidenceRef: 'claim_1' });
const twoNumbers = () => createDemo({ venuePhoneNumberId: VENUE_NUMBER, venueDisplayNumber: '15550100099' });

/** A message the person sent `minutes` from the demo's start; it is delivered now. */
function sender(d: Demo, phone: string) {
  const t0 = d.clock.now().getTime();
  d.clock.advance(60 * MIN);
  return (text: string, minutes: number) => d.deliver(d.inbound.text(phone, text, new Date(t0 + minutes * MIN)));
}

/** The four places a START is read, each with what "stopped" and "on" look like. */
const places: { name: string; make: () => Demo; phone: string; on: (d: Demo) => boolean }[] = [
  { name: 'a person on the people number', make: () => createDemo(), phone: A, on: (d) => d.gw.ctx.consent.has(d.hash(A), 'wa_plan_updates') },
  {
    name: 'a person on the venue number',
    make: () => {
      const d = twoNumbers();
      d.inbound.useNumber(VENUE_NUMBER);
      return d;
    },
    phone: A,
    on: (d) => d.gw.ctx.consent.has(d.hash(A), 'wa_plan_updates'),
  },
  {
    name: 'a venue with booking requests on',
    make: () => {
      const d = createDemo();
      optIn(d);
      return d;
    },
    phone: V,
    on: (d) => d.gw.ctx.venues.isOptedIn(PLACE),
  },
];

describe.each(places)('$name', ({ make, phone, on }) => {
  it('a START sent before the STOP and delivered after it changes nothing and gets no answer', async () => {
    const d = make();
    const send = sender(d, phone);
    await send('STOP', 20);
    const sent = d.graph.to(phone).length;
    await send('START', 10);
    expect(d.gw.ctx.optOut.has(d.hash(phone))).toBe(true);
    expect(on(d)).toBe(false);
    expect(d.graph.to(phone)).toHaveLength(sent);
  });

  it('a START sent after the STOP lifts it', async () => {
    const d = make();
    const send = sender(d, phone);
    await send('STOP', 10);
    await send('START', 20);
    expect(d.gw.ctx.optOut.has(d.hash(phone))).toBe(false);
    expect(on(d)).toBe(true);
  });

  it('sent in the same second, the order of arrival decides', async () => {
    const d = make();
    const send = sender(d, phone);
    await send('START', 10);
    await send('STOP', 10);
    expect(d.gw.ctx.optOut.has(d.hash(phone))).toBe(true);
    await send('START', 10);
    expect(d.gw.ctx.optOut.has(d.hash(phone))).toBe(false);
    expect(on(d)).toBe(true);
  });

  it('the latest of two STOPs counts, in either order of delivery', async () => {
    for (const stops of [[10, 30], [30, 10]]) {
      const d = make();
      const send = sender(d, phone);
      for (const at of stops) await send('STOP', at);
      await send('START', 20);
      expect(d.gw.ctx.optOut.has(d.hash(phone))).toBe(true);
      expect(on(d)).toBe(false);
      await send('START', 40);
      expect(on(d)).toBe(true);
    }
  });
});

describe('a venue whose booking requests are off on the venue page', () => {
  it.each([['before', 10, true], ['after', 30, false]] as const)('a START sent %s its STOP: requests stay off, and the STOP is lifted only by the later one', async (_when, at, stopped) => {
    const d = createDemo();
    optIn(d);
    await d.gw.setVenueStatus({ venueId: PLACE, optedOut: true });
    const send = sender(d, V);
    await send('STOP', 20);
    await send('START', at);
    expect(d.gw.ctx.optOut.has(d.hash(V))).toBe(stopped);
    expect(d.gw.ctx.venues.isOptedIn(PLACE)).toBe(false);
    if (!stopped) expect(lastText(d, V)).toContain('switched off on your Plansy venue page');
  });
});

describe('a venue that sends START to the people number first', () => {
  const stoppedOnBoth = async () => {
    const d = twoNumbers();
    optIn(d);
    const send = sender(d, V);
    await send('STOP', 20); // on the people number: stops plan messages and booking requests
    await send('START', 30);
    expect(d.gw.ctx.optOut.has(d.hash(V))).toBe(false);
    expect(d.gw.ctx.venues.isOptedIn(PLACE)).toBe(false);
    d.inbound.useNumber(VENUE_NUMBER);
    return { d, send };
  };

  it('START on the venue number then switches booking requests on', async () => {
    const { d, send } = await stoppedOnBoth();
    await send('START', 40);
    expect(d.gw.ctx.venues.isOptedIn(PLACE)).toBe(true);
    expect(lastText(d, V)).not.toContain('venue page');
  });

  it('but not one sent before the STOP', async () => {
    const { d, send } = await stoppedOnBoth();
    await send('START', 10);
    expect(d.gw.ctx.venues.isOptedIn(PLACE)).toBe(false);
  });
});

describe('the time of a STOP', () => {
  it('is kept over a restart', async () => {
    const d = createDemo();
    const send = sender(d, A);
    await send('STOP', 20);
    const gw = new Gateway(d.cfg, { clock: d.clock, transport: d.graph, huddle: d.huddle, tilly: d.tilly, random: () => 0 });
    gw.importState(d.gw.exportState());
    const late = d.inbound.text(A, 'START', new Date(d.clock.now().getTime() - 50 * MIN)); // sent at minute 10
    await gw.handleWebhook(late.raw, late.signature);
    expect(gw.ctx.optOut.has(d.hash(A))).toBe(true);
  });

  it('is compared in whole seconds, as WhatsApp gives them', () => {
    const l = new OptOutList();
    const h = 'ph_x' as PhoneHash;
    l.add(h, new Date('2026-12-04T09:00:00.700Z'));
    expect(l.lift(h, new Date('2026-12-04T08:59:59Z'))).toBe(false);
    expect(l.lift(h, new Date('2026-12-04T09:00:00Z'))).toBe(true);
    expect(l.lift(h, new Date('2026-12-04T08:00:00Z'))).toBe(true); // nothing to lift
  });

  it('an opt-in recorded without a START never lifts a STOP, whatever its method', async () => {
    const d = createDemo();
    await d.say(V, 'STOP');
    expect(() => d.gw.registerVenueOptIn({ venueId: PLACE, name: VENUES.saffron.name, phone: V, method: 'whatsapp_reply', recordedBy: 'venue' })).toThrow('sent STOP');
    expect(d.gw.ctx.optOut.has(d.hash(V))).toBe(true);
  });
});

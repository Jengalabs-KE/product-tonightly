/* eslint-disable @typescript-eslint/no-explicit-any -- loosely typed mocks and fixtures */
import { describe, expect, it } from 'vitest';
import { type ClaimCheck, MockClaimClient } from '../src/clients/claims.js';
import { classifyText } from '../src/flows/scope-guard.js';
import { Gateway, type GatewayDeps } from '../src/gateway.js';
import { MemorySendKeys } from '../src/send/sender.js';
import { createDemo, type Demo, lastText, PEOPLE, PLAN, VENUES } from '../src/sim/demo.js';
import { diffSnapshots, emptySnapshot } from '../src/store/snapshot.js';

const W = PEOPLE.wanjiru.phone;
const A = PEOPLE.amani.phone;
const B = PEOPLE.brian.phone;
const V = VENUES.saffron.phone;
const VENUE_NUMBER = '100000000000009';

function booking(d: Demo, over: Record<string, unknown> = {}) {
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

const optIn = (d: Demo) => d.gw.registerVenueOptIn({ venueId: VENUES.saffron.venueId, name: VENUES.saffron.name, phone: V, method: 'venue_claim_flow', recordedBy: 'claim_1', evidenceRef: 'claim_1' });

/** A second gateway on the same world (a restarted worker), loaded from the first one's rows. */
function restart(d: Demo, extra: Partial<GatewayDeps> = {}): Gateway {
  const gw = new Gateway(d.cfg, { clock: d.clock, transport: d.graph, huddle: d.huddle, tilly: d.tilly, discovery: d.discovery, logger: d.logger, random: () => 0, ...extra });
  gw.importState(d.gw.exportState());
  return gw;
}

describe('state survives a restart (snapshot export and import)', () => {
  it('a restarted gateway has the same rows, and carries on the same booking', async () => {
    const d = createDemo();
    await d.say(W, `JOIN ${PLAN.code}`, 'Wanjiru Demo');
    await d.say(A, `JOIN ${PLAN.code}`, 'Amani Demo');
    await d.say(B, `JOIN ${PLAN.code}`, 'Brian Demo');
    await d.say(B, 'STOP');
    d.huddle.lock(PLAN.planId);
    optIn(d);
    expect((await d.gw.requestBooking(booking(d))).route).toBe('whatsapp');

    const before = d.gw.exportState();
    const gw2 = restart(d);
    expect(diffSnapshots(before, gw2.exportState())).toEqual([]);

    // The venue taps Yes on the request; the restarted gateway confirms it.
    const yes = d.inbound.templateButton(V, 'v1:bk:bk_1:yes', 'Yes', d.clock.now(), undefined, d.graph.last(V)!.messageId);
    expect((await gw2.handleWebhook(yes.raw, yes.signature)).handled).toBe(1);
    expect(gw2.ctx.bookings.get('bk_1')!.state).toBe('confirmed');
    expect(lastText(d, A)).toContain('Your table at Saffron Yard is set');
    // Brian's STOP is remembered: nothing reaches him after the restart.
    expect(d.graph.to(B).some((m) => JSON.stringify(m.body).includes('Your table'))).toBe(false);
    expect(gw2.ctx.optOut.has(d.hash(B))).toBe(true);
    // The number is still sealed: the rows never hold it in the clear.
    expect(JSON.stringify([...before.contact.values()])).not.toContain(B);
  });

  it('the diff names only what changed, and removed rows come back as null', async () => {
    const d = createDemo();
    await d.say(W, `JOIN ${PLAN.code}`, 'Wanjiru Demo');
    const s1 = d.gw.exportState();
    await d.say(W, 'STOP');
    const s2 = d.gw.exportState();
    const kinds = new Set(diffSnapshots(s1, s2).map((c) => c.kind));
    expect(kinds.has('optout')).toBe(true);
    expect(kinds.has('consent')).toBe(true);
    expect(kinds.has('venue')).toBe(false);
    const back = diffSnapshots(s2, emptySnapshot());
    expect(back.length).toBeGreaterThan(0);
    expect(back.every((c) => c.value === null)).toBe(true);
  });

  it('a sealed number loaded with another key is refused', () => {
    const d = createDemo();
    d.gw.registerContact({ memberRef: 'user-1', phone: A, consent: ['wa_plan_updates'], noticeVersion: 'app-v1' });
    const other = new Gateway({ ...d.cfg, contactVaultKey: '11'.repeat(32) }, { clock: d.clock, transport: d.graph });
    expect(() => other.importState(d.gw.exportState())).toThrow();
  });
});

describe('send keys shared between workers', () => {
  it('a restarted worker with the same key store does not send "It\'s on" twice', async () => {
    const keys = new MemorySendKeys();
    const d = createDemo();
    const gw1 = new Gateway(d.cfg, { clock: d.clock, transport: d.graph, huddle: d.huddle, sendKeys: keys, random: () => 0 });
    const join = d.inbound.text(A, `JOIN ${PLAN.code}`, d.clock.now(), 'Amani Demo');
    await gw1.handleWebhook(join.raw, join.signature);
    d.huddle.lock(PLAN.planId);
    const [first] = await gw1.notifyItsOn(PLAN.planId, PLAN.slot);
    expect(first!.result.ok).toBe(true);
    const gw2 = new Gateway(d.cfg, { clock: d.clock, transport: d.graph, huddle: d.huddle, sendKeys: keys, random: () => 0 });
    gw2.importState(gw1.exportState());
    const [again] = await gw2.notifyItsOn(PLAN.planId, PLAN.slot);
    expect(again!.result).toMatchObject({ ok: false, reason: 'duplicate' });
  });
});

describe('two numbers: people and venue', () => {
  it('venue booking talk goes on the venue number; people messages on the people number', async () => {
    const d = createDemo({ venuePhoneNumberId: VENUE_NUMBER, venueDisplayNumber: '15550100099' });
    await d.say(W, `JOIN ${PLAN.code}`, 'Wanjiru Demo');
    await d.say(A, `JOIN ${PLAN.code}`, 'Amani Demo');
    d.huddle.lock(PLAN.planId);
    optIn(d);
    await d.gw.requestBooking(booking(d));
    expect(d.graph.last(V)!.from).toBe(VENUE_NUMBER);
    expect(d.graph.last(A)!.from).toBe(d.cfg.phoneNumberId);
    // The venue answers on the venue number.
    d.inbound.useNumber(VENUE_NUMBER);
    await d.tapTemplate(V, 'v1:bk:bk_1:yes', 'Yes');
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('confirmed');
    expect(d.graph.last(V)!.from).toBe(VENUE_NUMBER);
    expect(d.graph.last(A)!.from).toBe(d.cfg.phoneNumberId);
  });

  it('a person who writes to the venue number gets one line pointing to the people number', async () => {
    const d = createDemo({ venuePhoneNumberId: VENUE_NUMBER });
    d.inbound.useNumber(VENUE_NUMBER);
    await d.say(A, 'hi, table for 4 tonight?');
    expect(lastText(d, A)).toContain('only for venue bookings');
    expect(lastText(d, A)).toContain(`https://wa.me/${d.cfg.displayNumber}`);
    expect(d.graph.last(A)!.from).toBe(VENUE_NUMBER);
  });

  it('each number has its own 24-hour window', async () => {
    const d = createDemo({ venuePhoneNumberId: VENUE_NUMBER });
    await d.say(A, 'help');
    const h = d.hash(A);
    expect(d.gw.ctx.windows.isOpen(h, d.clock.now(), 'people')).toBe(true);
    expect(d.gw.ctx.windows.isOpen(h, d.clock.now(), 'venue')).toBe(false);
    const r = await d.gw.ctx.sender.send(h, { type: 'text', body: 'test' }, { purpose: 'test', line: 'venue' });
    expect(r).toMatchObject({ ok: false, reason: 'window_closed' });
  });

  it('refuses the same id for both numbers', () => {
    expect(() => createDemo({ venuePhoneNumberId: '100000000000001' })).toThrow();
  });
});

describe('venue claim by WhatsApp', () => {
  function claimWorld(bookingOptIn: boolean) {
    const claims = new MockClaimClient();
    const d = createDemo();
    const gw = new Gateway(d.cfg, { clock: d.clock, transport: d.graph, huddle: d.huddle, tilly: d.tilly, claims, random: () => 0 });
    claims.add({ code: 'QX7P2M', claimId: 'claim_9', placeId: VENUES.saffron.venueId, venueName: VENUES.saffron.name, listedPhoneHash: gw.ctx.hasher.hash(V), bookingOptIn, termsVersion: 'venue-terms-v1' });
    const send = async (phone: string, text: string) => {
      const m = d.inbound.text(phone, text, d.clock.now());
      return gw.handleWebhook(m.raw, m.signature);
    };
    return { d, gw, send };
  }

  it('from the listed number it confirms the claim and records the opt-in with its evidence', async () => {
    const { d, gw, send } = claimWorld(true);
    await send(V, 'CLAIM qx7p2m');
    expect(lastText(d, V)).toContain('Your claim of Saffron Yard on Plansy is confirmed');
    expect(lastText(d, V)).toContain('Reply STOP');
    expect(gw.ctx.venues.isOptedIn(VENUES.saffron.venueId)).toBe(true);
    expect(gw.ctx.consent.latest(gw.ctx.hasher.hash(V), 'venue_booking_requests')).toMatchObject({ granted: true, source: 'venue_claim_flow', evidenceRef: 'venue_claims:claim_9:terms:venue-terms-v1' });
  });

  it('without the booking opt-in it confirms the claim only', async () => {
    const { d, gw, send } = claimWorld(false);
    await send(V, 'claim QX7P2M');
    expect(lastText(d, V)).toContain('is confirmed');
    expect(lastText(d, V)).not.toContain('booking requests');
    expect(gw.ctx.venues.get(VENUES.saffron.venueId)).toBeUndefined();
  });

  it('an opt-in code confirms the booking number', async () => {
    const claims = new MockClaimClient();
    const d = createDemo();
    const gw = new Gateway(d.cfg, { clock: d.clock, transport: d.graph, claims, random: () => 0 });
    claims.add({ code: 'OPT123', claimId: 'claim_9', placeId: VENUES.saffron.venueId, venueName: VENUES.saffron.name, listedPhoneHash: gw.ctx.hasher.hash(V), bookingOptIn: true, termsVersion: 'venue-terms-v1', purpose: 'optin' });
    const m = d.inbound.text(V, 'CLAIM OPT123', d.clock.now());
    await gw.handleWebhook(m.raw, m.signature);
    expect(lastText(d, V)).toContain('will now send booking requests for Saffron Yard');
    expect(gw.ctx.venues.isOptedIn(VENUES.saffron.venueId)).toBe(true);
  });

  it('while the venue terms are a draft: a claim counts, booking requests stay off, and the line is said', async () => {
    const LINE = 'Our venue terms are not final yet; we will write to you';
    const d = createDemo();
    const answers: ClaimCheck[] = [
      { ok: true, purpose: 'claim', claimId: 'claim_9', placeId: VENUES.saffron.venueId, venueName: VENUES.saffron.name, bookingOptIn: false, termsVersion: 'venue-terms-v1', termsNotFinal: true },
      { ok: false, reason: 'terms_not_final', venueName: VENUES.saffron.name },
    ];
    const gw = new Gateway(d.cfg, { clock: d.clock, transport: d.graph, claims: { verifyByWhatsapp: async () => answers.shift()! }, random: () => 0 });
    const send = async () => {
      const m = d.inbound.text(V, 'CLAIM QX7P2M', d.clock.now());
      await gw.handleWebhook(m.raw, m.signature);
    };
    await send();
    expect(lastText(d, V)).toContain('is confirmed');
    expect(lastText(d, V)).toContain(LINE);
    expect(lastText(d, V)).not.toContain('will send booking requests');
    await send();
    expect(lastText(d, V)).toBe(LINE);
    expect(gw.ctx.venues.get(VENUES.saffron.venueId)).toBeUndefined();
  });

  it('from another number it says so and confirms nothing', async () => {
    const { d, gw, send } = claimWorld(true);
    await send(A, 'CLAIM QX7P2M');
    expect(lastText(d, A)).toContain("isn't the WhatsApp number on its listing");
    expect(gw.ctx.venues.get(VENUES.saffron.venueId)).toBeUndefined();
    await send(A, 'CLAIM ZZZZZZ');
    expect(lastText(d, A)).toContain("didn't work");
  });

  it('never lifts the STOP of the number it came from: the claim counts, booking requests wait for START', async () => {
    const { d, gw, send } = claimWorld(true);
    const h = gw.ctx.hasher.hash(V);
    await send(V, `JOIN ${PLAN.code}`); // the owner is also a person in a plan
    await send(V, 'STOP');
    await send(V, 'CLAIM QX7P2M');
    expect(lastText(d, V)).toContain('Your claim of Saffron Yard on Plansy is confirmed');
    expect(lastText(d, V)).toContain('This number sent STOP');
    expect(lastText(d, V)).not.toContain('will send booking requests');
    expect(gw.ctx.optOut.has(h)).toBe(true);
    expect(gw.ctx.consent.has(h, 'wa_plan_updates')).toBe(false);
    expect(gw.ctx.consent.has(h, 'venue_booking_requests')).toBe(false);
    expect(gw.ctx.venues.isOptedIn(VENUES.saffron.venueId)).toBe(false);
    // Neither a plan message nor a booking request reaches it.
    const before = d.graph.to(V).length;
    d.huddle.lock(PLAN.planId);
    await gw.notifyItsOn(PLAN.planId, PLAN.slot);
    expect((await gw.requestBooking(booking(d))).route).toBe('deeplink');
    expect(d.graph.to(V)).toHaveLength(before);
    // The person asks for messages again: only now do booking requests start.
    await send(V, 'START');
    expect(gw.ctx.optOut.has(h)).toBe(false);
    expect(gw.ctx.venues.isOptedIn(VENUES.saffron.venueId)).toBe(true);
    expect(gw.ctx.consent.has(h, 'venue_booking_requests')).toBe(true);
  });

  it('an opt-in code from a number that sent STOP does not lift it either, and says which number takes START', async () => {
    const claims = new MockClaimClient();
    const d = createDemo({ venuePhoneNumberId: VENUE_NUMBER, venueDisplayNumber: '15550100099' });
    const gw = new Gateway(d.cfg, { clock: d.clock, transport: d.graph, claims, random: () => 0 });
    const h = gw.ctx.hasher.hash(V);
    claims.add({ code: 'OPT123', claimId: 'claim_9', placeId: VENUES.saffron.venueId, venueName: VENUES.saffron.name, listedPhoneHash: h, bookingOptIn: true, termsVersion: 'venue-terms-v1', purpose: 'optin' });
    for (const text of ['STOP', 'CLAIM OPT123']) {
      const m = d.inbound.text(V, text, d.clock.now()); // on the people number
      await gw.handleWebhook(m.raw, m.signature);
    }
    expect(gw.ctx.optOut.has(h)).toBe(true);
    expect(gw.ctx.venues.isOptedIn(VENUES.saffron.venueId)).toBe(false);
    expect(lastText(d, V)).toContain('https://wa.me/15550100099?text=START');
  });

  it('only a START can record an opt-in for a number that sent STOP', async () => {
    const d = createDemo();
    optIn(d);
    await d.say(V, 'STOP');
    expect(() => optIn(d)).toThrow(/sent STOP/);
    expect(d.gw.ctx.optOut.has(d.hash(V))).toBe(true);
  });
});

describe('only templates Meta approved go out', () => {
  it('an unapproved template is refused before any call to Meta', async () => {
    const d = createDemo();
    const gw = new Gateway(d.cfg, { clock: d.clock, transport: d.graph, huddle: d.huddle, templateApproved: (n) => n !== 'its_on', random: () => 0 });
    const join = d.inbound.text(A, `JOIN ${PLAN.code}`, d.clock.now(), 'Amani Demo');
    await gw.handleWebhook(join.raw, join.signature);
    d.huddle.lock(PLAN.planId);
    d.clock.advance(25 * 60 * 60 * 1000); // the 24-hour window has closed
    const calls = d.graph.calls.length;
    const [r] = await gw.notifyItsOn(PLAN.planId, PLAN.slot);
    expect(r!.result).toMatchObject({ ok: false, reason: 'not_approved' });
    expect(d.graph.calls.length).toBe(calls);
  });
});

describe('venue paused or opted out on the venue page', () => {
  it('paused: requests use the do-it-yourself link; opted out: open requests close and Tilly is told', async () => {
    const d = createDemo();
    optIn(d);
    await d.gw.setVenueStatus({ venueId: VENUES.saffron.venueId, paused: true });
    expect((await d.gw.requestBooking(booking(d))).route).toBe('deeplink');
    await d.gw.setVenueStatus({ venueId: VENUES.saffron.venueId, paused: false });
    expect((await d.gw.requestBooking(booking(d, { bookingId: 'bk_2' }))).route).toBe('whatsapp');
    await d.gw.setVenueStatus({ venueId: VENUES.saffron.venueId, optedOut: true });
    expect(d.gw.ctx.bookings.get('bk_2')!.state).toBe('closed');
    expect(d.tilly.lastBooking()).toMatchObject({ type: 'venue_opted_out', closedBookings: ['bk_2'] });
    // Not a WhatsApp STOP: the number itself is not blocked, and the venue can opt in again from its claim.
    expect(d.gw.ctx.optOut.has(d.hash(V))).toBe(false);
    expect(() => optIn(d)).not.toThrow();
  });
});

describe('WhatsApp updates turned off in the app', () => {
  it('withdraws plan updates and marketing, and unlinks the app account', () => {
    const d = createDemo();
    d.gw.registerContact({ memberRef: 'user-1', phone: A, consent: ['wa_plan_updates', 'wa_marketing'], noticeVersion: 'app-v1' });
    expect(d.gw.unregisterContact('user-1', 'app-v1')).toBe(true);
    const h = d.hash(A);
    expect(d.gw.ctx.consent.has(h, 'wa_plan_updates')).toBe(false);
    expect(d.gw.ctx.consent.has(h, 'wa_marketing')).toBe(false);
    expect(d.gw.ctx.contacts.resolve('user-1')).toBeUndefined();
  });
});

describe('plan codes keep their case', () => {
  it('a 6-letter keycode is upper case; a share-link code keeps its case', () => {
    expect(classifyText('join k7q2xd')).toEqual({ kind: 'join', code: 'K7Q2XD' });
    expect(classifyText('JOIN AbCdEf2345')).toEqual({ kind: 'join', code: 'AbCdEf2345' });
    expect(classifyText('https://plansy.example/p/AbCdEf2345 see you there')).toEqual({ kind: 'join', code: 'AbCdEf2345' });
    expect(classifyText('CLAIM qx7p2m')).toEqual({ kind: 'claim', code: 'QX7P2M' });
    expect(classifyText('I claim this table')).not.toMatchObject({ kind: 'claim' });
  });
});

describe('a venue that never answered hears the table is no longer needed', () => {
  it('sends venue_booking_closed once when the request gives up, inside sending hours', async () => {
    const d = createDemo();
    optIn(d);
    await d.gw.requestBooking(booking(d));
    d.clock.advance(46 * 60 * 1000);
    await d.gw.tick();
    await d.gw.tick();
    const closed = d.graph.to(V).filter((m) => (m.body as any).template?.name === 'venue_booking_closed');
    expect(closed).toHaveLength(1);
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('no_reply');
    expect(lastText(d, V)).toContain('no longer needs the table for 6');
  });
});

describe('review round 2', () => {
  it('a venue that moved to a new number: the old number no longer speaks for it', async () => {
    const d = createDemo();
    optIn(d);
    await d.gw.requestBooking(booking(d));
    const newNumber = '15550100977';
    d.gw.registerVenueOptIn({ venueId: VENUES.saffron.venueId, name: VENUES.saffron.name, phone: newNumber, method: 'venue_claim_flow', recordedBy: 'claim_2', evidenceRef: 'claim_2' });
    expect(d.gw.ctx.venues.byPhone(d.hash(V))).toBeUndefined();
    expect(d.gw.ctx.venues.byPhone(d.hash(newNumber))?.venueId).toBe(VENUES.saffron.venueId);
    // A Yes from the old number no longer answers the booking.
    await d.tapTemplate(V, 'v1:bk:bk_1:yes', 'Yes');
    expect(d.gw.ctx.bookings.get('bk_1')!.state).not.toBe('confirmed');
  });

  it("START undoes the venue's STOP, not booking requests switched off on the venue page", async () => {
    const d = createDemo();
    optIn(d);
    await d.gw.setVenueStatus({ venueId: VENUES.saffron.venueId, optedOut: true });
    await d.say(V, 'START');
    expect(lastText(d, V)).toContain('switched off on your Plansy venue page');
    expect(d.gw.ctx.venues.isOptedIn(VENUES.saffron.venueId)).toBe(false);
    optIn(d);
    await d.say(V, 'STOP');
    await d.say(V, 'START');
    expect(d.gw.ctx.venues.isOptedIn(VENUES.saffron.venueId)).toBe(true);
  });

  it('STOP on the venue number from someone who is not a venue is recorded', async () => {
    const d = createDemo({ venuePhoneNumberId: VENUE_NUMBER });
    d.inbound.useNumber(VENUE_NUMBER);
    await d.say(A, 'stop');
    expect(d.gw.ctx.optOut.has(d.hash(A))).toBe(true);
    expect(lastText(d, A)).toContain('Reply START');
    const sent = d.graph.to(A).length;
    await d.say(A, 'hello?');
    expect(d.graph.to(A).length).toBe(sent);
  });

  it("a venue's STOP sent to the people number also closes its booking requests", async () => {
    const d = createDemo({ venuePhoneNumberId: VENUE_NUMBER });
    optIn(d);
    await d.gw.requestBooking(booking(d));
    await d.say(V, 'STOP'); // people number
    expect(d.gw.ctx.venues.isOptedIn(VENUES.saffron.venueId)).toBe(false);
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('closed');
    expect(d.tilly.lastBooking()).toMatchObject({ type: 'venue_opted_out' });
  });
});

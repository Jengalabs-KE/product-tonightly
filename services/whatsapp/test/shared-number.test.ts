/** Two venues on one WhatsApp number, and what stays of a number that was forgotten. All made up. */
import { beforeEach, describe, expect, it } from 'vitest';
import { Gateway } from '../src/gateway.js';
import { ConsentLog } from '../src/privacy/consent.js';
import type { PhoneHash } from '../src/privacy/hash.js';
import { createDemo, type Demo, lastText, PEOPLE, PLAN, VENUES } from '../src/sim/demo.js';
import { emptySnapshot } from '../src/store/snapshot.js';
import { DAY, MINUTE } from '../src/util/clock.js';

const V = VENUES.saffron.phone;
const ONE = VENUES.saffron.venueId;
const TWO = 'venue_next_door';
const W = PEOPLE.wanjiru.phone;

describe('two venues on one number', () => {
  let d: Demo;
  /** The first venue's off waits as a job: the host answers "later". */
  let held: boolean;
  const start = (from?: Gateway) => {
    const gw = new Gateway(d.cfg, { clock: d.clock, transport: d.graph, huddle: d.huddle, tilly: d.tilly, discovery: d.discovery, logger: d.logger, random: () => 0, noWaits: async (_to, line) => (held && line === 'venue' ? 'later' : false) });
    if (from) gw.importState(from.exportState());
    d.gw = gw;
  };
  const book = (bookingId = 'bk_1', venueId: string = TWO) =>
    d.gw.requestBooking({
      bookingId, planId: PLAN.planId, venueId, placeName: 'Next Door', partySize: 6, slot: PLAN.slot, windowStart: PLAN.windowStart, windowEnd: PLAN.windowEnd,
      guestFirstName: 'Wanjiru', organiserRef: d.ref(W), approvedAt: d.clock.now(),
    });
  const on = (venueId: string) => d.gw.registerVenueOptIn({ venueId, name: venueId === ONE ? 'Saffron Yard' : 'Next Door', phone: V, method: 'venue_claim_flow', recordedBy: 'demo', evidenceRef: 'demo' });
  const hear = (b: { raw: string; signature: string }) => d.gw.handleWebhook(b.raw, b.signature);
  const tap = (payload: string, replyTo = d.graph.to(V).at(-1)!.messageId) => hear(d.inbound.templateButton(V, payload, 'tap', d.clock.now(), undefined, replyTo));
  const toVenue = () => d.graph.to(V).length;

  beforeEach(async () => {
    d = createDemo();
    held = false;
    start();
    await hear(d.inbound.text(W, `JOIN ${PLAN.code}`, d.clock.now(), 'Wanjiru Demo'));
    d.huddle.lock(PLAN.planId);
    on(TWO);
    on(ONE);
  });

  it('a request waits for the other venue\'s off, also over a restart, and goes after it, once', async () => {
    held = true;
    expect(await book()).toMatchObject({ route: 'queued', bookingId: 'bk_1' });
    await d.gw.tick();
    expect(toVenue()).toBe(0);
    start(d.gw);
    await d.gw.tick();
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('queued');
    held = false;
    await d.gw.tick();
    await d.gw.tick();
    expect(toVenue()).toBe(1);
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('sent');
  });

  it('what is said about a booking waits too, in its order, and is not lost', async () => {
    await book();
    const sent = toVenue();
    const words = () => d.graph.to(V).slice(sent).map((m) => (m.body as { text?: { body: string } }).text?.body ?? '');
    held = true;
    await tap('v1:bk:bk_1:alt');
    await hear(d.inbound.text(V, 'we can do 9:30pm', d.clock.now()));
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('counter_offered');
    start(d.gw);
    await d.gw.tick();
    expect(words()).toEqual([]);
    held = false;
    await d.gw.tick();
    expect(words()).toEqual([expect.stringContaining('what time could you do instead?'), expect.stringContaining('9:30pm')]);
    await d.gw.tick();
    expect(words()).toHaveLength(2);
  });

  it('the thank-you with the code waits and arrives, though the booking is closed by then', async () => {
    await book();
    const sent = toVenue();
    held = true;
    await tap('v1:bk:bk_1:yes');
    expect([toVenue(), d.gw.ctx.bookings.get('bk_1')!.state]).toEqual([sent, 'confirmed']);
    held = false;
    await d.gw.tick();
    expect(toVenue()).toBe(sent + 1);
    expect(lastText(d, V)).toContain(`Booking code ${d.gw.ctx.bookings.get('bk_1')!.code}`);
  });

  it('nothing that waited goes to a venue that is off itself by then, or after the night', async () => {
    await book();
    const sent = toVenue();
    held = true;
    await tap('v1:bk:bk_1:yes');
    await d.gw.setVenueStatus({ venueId: TWO, optedOut: true });
    held = false;
    await d.gw.tick();
    expect(toVenue()).toBe(sent);
    expect(d.gw.ctx.bookings.get('bk_1')!.later).toBeUndefined();
  });

  it('the page\'s off of one ends its own bookings only: the other keeps its yes and its booking', async () => {
    await book();
    await d.gw.setVenueStatus({ venueId: ONE, optedOut: true });
    const { consent, bookings, venues } = d.gw.ctx;
    expect([venues.get(ONE)!.optedIn, venues.get(TWO)!.optedIn]).toEqual([false, true]);
    expect(consent.has(d.hash(V), 'venue_booking_requests')).toBe(true);
    expect(bookings.get('bk_1')!.state).toBe('sent');
    expect(venues.byPhone(d.hash(V))!.venueId).toBe(TWO);
    await tap('v1:bk:bk_1:yes');
    expect(bookings.get('bk_1')!.state).toBe('confirmed');
    // The last one takes the yes with it.
    await d.gw.setVenueStatus({ venueId: TWO, optedOut: true });
    expect(consent.has(d.hash(V), 'venue_booking_requests')).toBe(false);
  });

  it('a STOP is the number\'s: it ends the bookings of both, and nothing goes to either', async () => {
    await book();
    await hear(d.inbound.text(V, 'STOP', d.clock.now()));
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('closed');
    const sent = toVenue();
    for (const v of [ONE, TWO]) await book(`bk_${v}`, v);
    await d.gw.tick();
    expect(toVenue()).toBe(sent);
  });

  it('a STOP marks both venues, by whatever way it comes; one that is off on its page keeps the page\'s word', async () => {
    const said = (venueId: string) => d.gw.ctx.venues.get(venueId)!;
    for (const how of ['a word', 'no words left'] as const) {
      on(ONE);
      on(TWO);
      if (how === 'a word') await hear(d.inbound.text(V, 'STOP', d.clock.now()));
      else await d.gw.stopNumber(d.hash(V), d.clock.now());
      for (const v of [ONE, TWO]) expect([said(v).optedIn, said(v).revokedBy], how).toEqual([false, 'stop']);
      d.gw.ctx.optOut.lift(d.hash(V), d.clock.now());
    }
    on(ONE);
    on(TWO);
    await d.gw.setVenueStatus({ venueId: ONE, optedOut: true });
    await hear(d.inbound.text(V, 'STOP', d.clock.now()));
    expect([said(ONE).revokedBy, said(TWO).revokedBy]).toEqual(['page', 'stop']);
  });
});

describe('a number that is kept for a venue only', () => {
  it('the person behind it is gone: the 24 hours of our people number end, those of the venue number do not', async () => {
    for (const stays of [false, true]) {
      const base = createDemo();
      const cfg = { ...base.cfg, venuePhoneNumberId: '100000000000009', venueDisplayNumber: '15550100099' };
      const gw = new Gateway(cfg, { clock: base.clock, transport: base.graph, huddle: base.huddle, tilly: base.tilly, discovery: base.discovery, logger: base.logger, random: () => 0 });
      gw.registerVenueOptIn({ venueId: ONE, name: 'Saffron Yard', phone: V, method: 'venue_claim_flow', recordedBy: 'demo', evidenceRef: 'demo' });
      const h = base.hash(V);
      const now = base.clock.now();
      for (const line of ['people', 'venue'] as const) gw.ctx.windows.opened(h, now, line);
      await gw.forgetPerson(`wa:${h}`, { stays });
      expect([gw.ctx.windows.isOpen(h, now, 'people'), gw.ctx.windows.isOpen(h, now, 'venue')]).toEqual([stays, true]);
      expect(Object.keys((gw.exportState().contact.get(h) as { windows: object }).windows)).toEqual(stays ? ['people', 'venue'] : ['venue']);
    }
  });
  it('with one number for both there is one window, and it stays', async () => {
    const d = createDemo();
    d.gw.registerVenueOptIn({ venueId: ONE, name: 'Saffron Yard', phone: V, method: 'venue_claim_flow', recordedBy: 'demo', evidenceRef: 'demo' });
    d.gw.ctx.windows.opened(d.hash(V), d.clock.now(), 'venue');
    await d.gw.forgetPerson(`wa:${d.hash(V)}`);
    expect(d.gw.ctx.windows.isOpen(d.hash(V), d.clock.now(), 'venue')).toBe(true);
  });
});

describe('a number that was forgotten', () => {
  const s = 'ph_demo' as PhoneHash;
  const day = (n: number) => new Date(Date.UTC(2026, 0, 1) + n * DAY);
  const yes = (at: Date) => ({ subject: s, kind: 'wa_plan_updates' as const, granted: true, source: 'app_settings' as const, noticeVersion: 'v1', at });

  it('the time of it stays when the person is back, also over a restart; the last time counts', () => {
    const log = new ConsentLog();
    log.record(yes(day(0)));
    log.markGone(s, day(10));
    log.markBack(s);
    log.markGone(s, day(5));
    expect(log.forgottenAt(s)).toEqual(day(10));
    log.markBack(s);
    const snap = emptySnapshot();
    log.exportRows(snap);
    const next = new ConsentLog();
    next.importRows(snap);
    expect(next.forgottenAt(s)).toEqual(day(10));
    // Back: the proof is not dropped. Gone: it is.
    expect(next.purgeGone(day(1000), 30 * DAY)).toBe(0);
    expect(next.history(s)).toHaveLength(1);
    next.markGone(s, day(1000));
    expect(next.purgeGone(day(1100), 30 * DAY)).toBe(1);
  });

  it('its yes ends for the reason that is true, or stays with an account that stays', async () => {
    const A = PEOPLE.amani.phone;
    for (const [why, granted, notice] of [
      [{ reason: 'silent-12-months-v1' }, false, 'silent-12-months-v1'],
      [{}, false, 'account-deleted-v1'],
      [{ stays: true }, true, undefined],
    ] as const) {
      const d = createDemo();
      await d.say(A, `JOIN ${PLAN.code}`);
      await d.gw.forgetPerson(d.ref(A), why);
      const { consent, vault } = d.gw.ctx;
      expect(vault.get(d.hash(A))).toBeUndefined();
      expect(consent.has(d.hash(A), 'wa_plan_updates')).toBe(granted);
      if (notice) expect(consent.latest(d.hash(A), 'wa_plan_updates')!.noticeVersion).toBe(notice);
    }
  });

  it('a message sent before it is about what is gone; one sent after is not', async () => {
    const A = PEOPLE.amani.phone;
    const d = createDemo();
    await d.say(A, 'help');
    await d.gw.forgetPerson(d.ref(A));
    const at = (t: Date) => ({ kind: 'message', from: A, at: t, id: 'x', phoneNumberId: d.cfg.phoneNumberId, content: { type: 'text', text: 'START' } }) as never;
    expect(d.gw.sentBeforeForgotten(at(new Date(d.clock.now().getTime() - MINUTE)))).toBe(true);
    expect(d.gw.sentBeforeForgotten(at(new Date(d.clock.now().getTime() + MINUTE)))).toBe(false);
  });
});

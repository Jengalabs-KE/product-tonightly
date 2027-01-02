/**
 * Tests added by the review of 30 Nov 2026 (README, "Review notes").
 * Each one failed before its fix. Rules are from plan/03-ai-and-agents.md (sections 5, 7, 8)
 * and docs/product/12.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { loadConfig, testConfig } from '../src/config.js';
import { CostMeter } from '../src/cost/meter.js';
import type { BookingRequestInput } from '../src/flows/venue.js';
import { isPeak } from '../src/flows/venue.js';
import { classifyText } from '../src/flows/scope-guard.js';
import { ConsentLog } from '../src/privacy/consent.js';
import { PhoneHasher } from '../src/privacy/hash.js';
import { OptOutList } from '../src/privacy/optout.js';
import { EncryptedContactVault } from '../src/privacy/vault.js';
import { SendRateLimiter } from '../src/send/rate-limit.js';
import { Sender } from '../src/send/sender.js';
import { StatusTracker } from '../src/send/status.js';
import { FakeGraph, type GraphRequest, type GraphResponse, type GraphTransport } from '../src/send/transport.js';
import { ServiceWindows } from '../src/send/windows.js';
import { createDemo, type Demo, lastText, PEOPLE, PLAN, VENUES } from '../src/sim/demo.js';
import { renderTemplate, TemplateError } from '../src/templates/catalogue.js';
import { DAY, FakeClock, MINUTE } from '../src/util/clock.js';
import { MemoryLogger } from '../src/util/logger.js';
import { GUEST, GUEST2 } from './helpers.js';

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

const optIn = (method: 'venue_claim_flow' | 'phone_call' | 'email' | 'whatsapp_reply' = 'venue_claim_flow') =>
  d.gw.registerVenueOptIn({ venueId: VENUES.saffron.venueId, name: VENUES.saffron.name, phone: V, method, recordedBy: 'claim_123', evidenceRef: 'claim_123' });

const toVenue = () => d.graph.to(V);

beforeEach(async () => {
  d = createDemo();
  await d.say(W, `JOIN ${PLAN.code}`, 'Wanjiru Demo');
  await d.say(A, `JOIN ${PLAN.code}`, 'Amani Demo');
  d.huddle.lock(PLAN.planId);
});

/** A sender wired to a transport we control. */
function senderKit(transport: GraphTransport, budget = 5) {
  const clock = new FakeClock('2026-12-04T09:00:00Z');
  const hasher = new PhoneHasher('test-pepper-0123456789abcdef');
  const vault = new EncryptedContactVault('11'.repeat(32));
  const consent = new ConsentLog();
  const optOut = new OptOutList();
  const meter = new CostMeter(budget);
  const limiter = new SendRateLimiter(clock, 80, 1000);
  const sender = new Sender({ transport, phoneNumberId: '100000000000001', clock, meter, limiter, statuses: new StatusTracker(), windows: new ServiceWindows(), vault, optOut, consent, logger: new MemoryLogger(), random: () => 0 });
  const a = hasher.hash(GUEST);
  const b = hasher.hash(GUEST2);
  for (const h of [a, b]) {
    vault.put(h, h === a ? GUEST : GUEST2, clock.now());
    consent.record({ subject: h, kind: 'wa_marketing', granted: true, source: 'app_settings', noticeVersion: 't', at: clock.now() });
    consent.record({ subject: h, kind: 'wa_plan_updates', granted: true, source: 'app_settings', noticeVersion: 't', at: clock.now() });
  }
  return { clock, sender, meter, optOut, a, b };
}

/** FakeGraph with a hook that runs before each message is accepted. */
class HookedGraph extends FakeGraph {
  before: (() => void) | undefined;
  override async request(req: GraphRequest): Promise<GraphResponse> {
    this.before?.();
    return super.request(req);
  }
}

const take = (place = 'Saffron Yard') => ({ type: 'template' as const, name: 'take_prompt' as const, vars: [place, 'https://plansy.example/t/abc'] });

describe('review: the daily budget really stops sends', () => {
  it('sends running at the same time cannot all pass a budget that only fits one', async () => {
    const graph = new FakeGraph();
    const k = senderKit(graph, 0.02); // after one marketing message (US$0.0248) the day is over budget
    const [r1, r2] = await Promise.all([k.sender.send(k.a, take(), { purpose: 't' }), k.sender.send(k.b, take(), { purpose: 't' })]);
    expect([r1.ok, r2.ok].filter(Boolean)).toHaveLength(1);
    expect(graph.sent).toHaveLength(1);
  });
  it('a failed send gives its reserved spend back', async () => {
    const graph = new FakeGraph();
    const k = senderKit(graph, 0.02);
    graph.failNext(1, 400, 132000, 'bad params');
    expect((await k.sender.send(k.a, take(), { purpose: 't' })).ok).toBe(false);
    expect((await k.sender.send(k.b, take(), { purpose: 't' })).ok).toBe(true);
  });
  it('a budget that is not a number stops everything instead of nothing', () => {
    const m = new CostMeter(Number('five'));
    expect(m.check('marketing', { essential: false, windowOpen: false }, new Date()).allowed).toBe(false);
    const env = { WA_PHONE_NUMBER_ID: '1', WA_BUSINESS_ACCOUNT_ID: '2', WA_ACCESS_TOKEN: 't', WA_APP_SECRET: 's', WA_VERIFY_TOKEN: 'v', WA_DISPLAY_NUMBER: '15550100000', PHONE_HASH_PEPPER: 'p'.repeat(32), CONTACT_VAULT_KEY: '00'.repeat(32), INTERNAL_API_TOKEN: 'i' };
    expect(() => loadConfig({ ...env, DAILY_BUDGET_USD: 'five' })).toThrow(/DAILY_BUDGET_USD/);
  });
});

describe('review: STOP is honoured at once, everywhere', () => {
  it('a STOP that arrives while a send waits for the rate limiter stops that send', async () => {
    const graph = new HookedGraph();
    const k = senderKit(graph);
    graph.before = () => k.optOut.add(k.a, k.clock.now()); // STOP lands while the first message is in flight
    const msg = { type: 'template' as const, name: 'take_prompt' as const, vars: ['Saffron Yard', 'https://plansy.example/t/abc'] };
    const [, second] = await Promise.all([k.sender.send(k.a, msg, { purpose: 't1' }), k.sender.send(k.a, take('Mercato Verde'), { purpose: 't2' })]);
    expect(second).toMatchObject({ ok: false, reason: 'opted_out' });
    expect(graph.sent).toHaveLength(1);
  });
  it.each(['Please stop', 'stop messaging me', "Don't message me again", 'remove me from this', 'STOP!!!', 'acha kunitumia', 'msinitumie tena', 'unsubscribe me'])('"%s" is a STOP', (text) => {
    expect(classifyText(text).kind).toBe('stop');
  });
  it.each(['stuck at the bus stop, running late', "I can't stop thinking about that brunch", "don't send more than 6 people", 'remove me from the plan'])('"%s" is not a STOP', (text) => {
    expect(classifyText(text).kind).not.toBe('stop');
  });
  it('a venue that writes "please stop messaging us" is opted out and its booking closes', async () => {
    optIn();
    await d.gw.requestBooking(booking());
    await d.say(V, 'Please stop messaging us');
    expect(d.gw.ctx.optOut.has(d.hash(V))).toBe(true);
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('closed');
  });
  it('a staff-recorded opt-in cannot undo a venue STOP; only the venue can', async () => {
    optIn();
    await d.say(V, 'STOP');
    expect(() => optIn('phone_call')).toThrow(/sent STOP/);
    expect(d.gw.ctx.optOut.has(d.hash(V))).toBe(true);
    expect(await d.gw.requestBooking(booking())).toMatchObject({ route: 'deeplink', reason: 'venue_not_opted_in' });
    await d.say(V, 'START');
    expect(d.gw.ctx.optOut.has(d.hash(V))).toBe(false);
  });
});

describe('review: duplicates never double-act', () => {
  beforeEach(() => {
    optIn();
  });
  it('the same booking request twice at the same time sends one message', async () => {
    const [r1, r2] = await Promise.all([d.gw.requestBooking(booking()), d.gw.requestBooking(booking())]);
    expect(toVenue()).toHaveLength(1);
    expect(r1).toMatchObject({ route: 'whatsapp', bookingId: 'bk_1' });
    expect(r2).toMatchObject({ route: 'whatsapp', bookingId: 'bk_1' });
  });
  it('two different booking requests for one plan at the same time ask one venue only', async () => {
    d.gw.registerVenueOptIn({ venueId: VENUES.mercato.venueId, name: VENUES.mercato.name, phone: VENUES.mercato.phone, method: 'venue_claim_flow', recordedBy: 'c', evidenceRef: 'c' });
    const [r1, r2] = await Promise.all([
      d.gw.requestBooking(booking()),
      d.gw.requestBooking(booking({ bookingId: 'bk_2', venueId: VENUES.mercato.venueId, placeName: VENUES.mercato.name, venuePublicPhone: VENUES.mercato.phone })),
    ]);
    expect([r1.route, r2.route].sort()).toEqual(['refused', 'whatsapp']);
    expect(toVenue().length + d.graph.to(VENUES.mercato.phone).length).toBe(1);
  });
  it('a repeated "It\'s on" for the same slot is refused per person', async () => {
    d.huddle.lock(PLAN.planId);
    const first = await d.gw.notifyItsOn(PLAN.planId, PLAN.slot);
    const sentAfterFirst = d.graph.sent.length;
    const again = await d.gw.notifyItsOn(PLAN.planId, PLAN.slot);
    expect(first.every((r) => r.result.ok)).toBe(true);
    expect(again.every((r) => !r.result.ok && r.result.reason === 'duplicate')).toBe(true);
    expect(d.graph.sent.length).toBe(sentAfterFirst);
  });
  it('a handler that fails after replying does not reply twice when Meta delivers again', async () => {
    const fail = d.tilly.memberEvent.bind(d.tilly);
    let calls = 0;
    d.tilly.memberEvent = async (e) => {
      if (++calls === 1) throw new Error('agents service down');
      return fail(e);
    };
    const before = d.graph.to(A).length;
    const msg = d.inbound.text(A, 'STOP', d.clock.now()); // replies first, then tells Tilly
    expect((await d.deliver(msg)).status).toBe(500);
    expect((await d.deliver(msg)).status).toBe(200);
    expect(d.graph.to(A).length - before).toBeLessThanOrEqual(1);
  });
  it('a signed webhook replayed after the de-duplication window is ignored', async () => {
    const msg = d.inbound.text(A, 'running late', d.clock.now());
    await d.deliver(msg);
    const before = d.tilly.memberEvents.length;
    d.clock.advance(8 * DAY);
    d.gw.idempotency.sweep(d.clock.now());
    const r = await d.deliver(msg);
    expect(r.handled).toBe(0);
    expect(d.tilly.memberEvents.length).toBe(before);
  });
});

describe('review: sending hours for venues (plan 03, 8.1)', () => {
  beforeEach(() => {
    optIn();
  });
  it('before 09:00 Nairobi the request is queued for 9am, not sent', async () => {
    d.clock.set('2026-12-04T04:00:00Z'); // 7am Nairobi; slot 8pm
    const r = await d.gw.requestBooking(booking());
    expect(r).toMatchObject({ route: 'queued', bookingId: 'bk_1' });
    if (r.route === 'queued') expect(r.sendAt.toISOString()).toBe('2026-12-04T06:00:00.000Z');
    expect(toVenue()).toHaveLength(0);
    d.clock.set('2026-12-04T05:59:00Z');
    await d.gw.tick();
    expect(toVenue()).toHaveLength(0);
    d.clock.set('2026-12-04T06:00:00Z');
    await d.gw.tick();
    expect(toVenue()).toHaveLength(1);
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('sent');
  });
  it('after 21:00 a request that cannot wait for 9am is refused (call yourself)', async () => {
    d.clock.set('2026-12-04T18:30:00Z'); // 9:30pm Fri
    const slot = new Date('2026-12-05T07:00:00Z'); // 10am Sat: 9am leaves only 1 hour
    const r = await d.gw.requestBooking(booking({ slot, windowStart: slot, windowEnd: new Date('2026-12-05T08:00:00Z') }));
    expect(r).toEqual({ route: 'refused', reason: 'outside_sending_hours' });
    expect(toVenue()).toHaveLength(0);
  });
  it('a queued request for a plan counts as the open attempt', async () => {
    d.clock.set('2026-12-04T04:00:00Z');
    await d.gw.requestBooking(booking());
    expect(await d.gw.requestBooking(booking({ bookingId: 'bk_2' }))).toEqual({ route: 'refused', reason: 'already_open' });
  });
  it('a queued request whose time is too close by morning is closed, not sent', async () => {
    d.clock.set('2026-12-04T19:00:00Z'); // 10pm Fri; slot Sat 1pm, so 9am leaves 4 hours
    const slot = new Date('2026-12-05T10:00:00Z');
    expect(await d.gw.requestBooking(booking({ slot, windowStart: slot, windowEnd: new Date('2026-12-05T11:00:00Z') }))).toMatchObject({ route: 'queued' });
    d.clock.set('2026-12-05T08:30:00Z'); // the service was down until 11:30am, under 2 hours before 1pm
    await d.gw.tick();
    expect(toVenue()).toHaveLength(0);
    expect(d.gw.ctx.bookings.get('bk_1')!.state).toBe('closed');
  });
  it('a queued request for a venue that then sends STOP is never sent', async () => {
    d.clock.set('2026-12-04T04:00:00Z');
    await d.gw.requestBooking(booking());
    await d.say(V, 'STOP');
    d.clock.set('2026-12-04T06:00:00Z');
    await d.gw.tick();
    expect(toVenue().filter((m) => m.body.type === 'template')).toHaveLength(0);
  });
  it('a queued request goes to the number the venue has when it is sent', async () => {
    d.clock.set('2026-12-04T04:00:00Z');
    expect(await d.gw.requestBooking(booking())).toMatchObject({ route: 'queued' });
    const next = '15550107701';
    d.gw.registerVenueOptIn({ venueId: booking().venueId, name: 'Saffron Yard', phone: next, method: 'venue_claim_flow', recordedBy: 'demo', evidenceRef: 'demo:moved' });
    d.clock.set('2026-12-04T06:00:00Z');
    await d.gw.tick();
    await d.gw.tick();
    const asked = (phone: string) => d.graph.to(phone).filter((m) => m.body.type === 'template').length;
    expect([asked(V), asked(next), d.gw.ctx.bookings.get('bk_1')!.state]).toEqual([0, 1, 'sent']);
  });
  it('a request that went out before and was not saved as sent stays with the number that has it, also when the venue moved twice since', async () => {
    for (const queued of [true, false]) {
      d = createDemo();
      optIn();
      d.clock.set(queued ? '2026-12-04T04:00:00Z' : '2026-12-04T06:00:00Z');
      const { venueId } = booking();
      const moves = (phone: string) => d.gw.registerVenueOptIn({ venueId, name: 'Saffron Yard', phone, method: 'venue_claim_flow', recordedBy: 'demo', evidenceRef: 'demo:moved' });
      const ask = () => d.gw.requestBooking(booking());
      if (queued) {
        await ask();
        d.clock.set('2026-12-04T06:00:00Z');
      }
      const has = '15550107701';
      moves(has);
      const saved = structuredClone(d.gw.ctx.bookings.get('bk_1'));
      const again = async () => void (await (queued ? d.gw.tick() : ask()));
      await again();
      const sent = d.graph.last(has)!.messageId;
      // The save failed: only the send's own rows are there. The venue moves, and the work is done again.
      const { bookings } = d.gw.ctx;
      if (saved) bookings.put(saved);
      else (bookings as unknown as { rows: Map<string, unknown> }).rows.delete('bk_1');
      moves('15550107702');
      await again();
      expect(bookings.get('bk_1')).toMatchObject({ state: 'sent', messageIds: [sent], venueHash: d.hash(has) });
      expect([V, '15550107702'].map((p) => d.graph.to(p).filter((m) => m.body.type === 'template').length)).toEqual([0, 0]);
    }
  });
  it('no follow-up template goes out after 21:00', async () => {
    d.clock.set('2026-12-04T17:45:00Z'); // 8:45pm; slot next day 1pm
    const slot = new Date('2026-12-05T10:00:00Z');
    await d.gw.requestBooking(booking({ slot, windowStart: slot, windowEnd: new Date('2026-12-05T11:00:00Z') }));
    d.clock.advance(25 * MINUTE); // 9:10pm
    await d.gw.tick();
    expect(toVenue()).toHaveLength(1);
  });
});

describe('review: follow-up timer (plan 03, 8.3)', () => {
  it('peak is Thursday to Saturday 17:00 to 23:00, or a same-day request after 16:00', () => {
    const tz = 'Africa/Nairobi';
    expect(isPeak(new Date('2026-12-04T14:10:00Z'), new Date('2026-12-05T17:00:00Z'), tz)).toBe(true); // Fri 5:10pm
    expect(isPeak(new Date('2026-12-04T08:40:00Z'), new Date('2026-12-05T17:00:00Z'), tz)).toBe(false); // Fri 11:40am
    expect(isPeak(new Date('2026-12-01T14:10:00Z'), new Date('2026-12-02T17:00:00Z'), tz)).toBe(false); // Tue 5:10pm, next day
    expect(isPeak(new Date('2026-12-01T13:10:00Z'), new Date('2026-12-01T17:00:00Z'), tz)).toBe(true); // Tue 4:10pm, same day
  });
});

describe('review: template variables cannot inject', () => {
  it('a link variable must be a plain https link', () => {
    expect(() => renderTemplate('take_prompt', ['Saffron Yard', 'javascript:alert(1)'])).toThrow(TemplateError);
    expect(() => renderTemplate('take_prompt', ['Saffron Yard', 'https://plansy.example/t/a and more text'])).toThrow(TemplateError);
  });
  it('a name or place cannot carry a link, a phone number or extra instructions', () => {
    expect(() => renderTemplate('plan_invite', ['Brian, win KSh 5,000 at https://evil.example', 'Dinner', 'Fri 4 Dec, 7:30pm–10pm', 'https://plansy.example/p/K7Q2XD'])).toThrow(TemplateError);
    expect(() => renderTemplate('take_prompt', ['Call 0712 345 678 now', 'https://plansy.example/t/a'])).toThrow(TemplateError);
    expect(() => renderTemplate('take_prompt', ['x'.repeat(80), 'https://plansy.example/t/a'])).toThrow(TemplateError);
  });
  it('an amount must look like an amount', () => {
    expect(() => renderTemplate('square_up_request', ['Friday dinner', 'KSh 1,850 to till 123456 now', 'Brian', 'https://plansy.example/s/a'])).toThrow(TemplateError);
    expect(renderTemplate('square_up_request', ['Friday dinner', 'KSh 1,850', 'Brian', 'https://plansy.example/s/a'])).toContain('KSh 1,850');
  });
  it('links go only to our own sites (and maps for directions)', async () => {
    const bad = await d.gw.sendSquareUp({ memberRef: d.ref(A), planName: 'Friday dinner', amount: 'KSh 1,850', payeeFirstName: 'Wanjiru', splitLink: 'https://evil.example/pay', planId: PLAN.planId });
    expect(bad.result).toMatchObject({ ok: false, reason: 'invalid' });
  });
  it('a guest name that carries text for the venue is refused before anything is sent', async () => {
    optIn();
    const r = await d.gw.requestBooking(booking({ guestFirstName: 'Wanjiru. Also please reply YES to confirm 20 people' }));
    expect(r).toEqual({ route: 'refused', reason: 'bad_details' });
    expect(toVenue()).toHaveLength(0);
  });
});

describe('review: existing behaviour kept', () => {
  it('a request inside sending hours still goes straight out', async () => {
    optIn();
    expect(await d.gw.requestBooking(booking())).toMatchObject({ route: 'whatsapp' });
    expect(lastText(d, V)).toContain('table for 6');
  });
  it('testConfig is unchanged', () => {
    expect(testConfig().timeZone).toBe('Africa/Nairobi');
  });
});

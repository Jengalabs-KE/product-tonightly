import { MockDiscoveryQueue } from '../clients/discovery.js';
import { MockHuddleClient } from '../clients/huddle.js';
import { MockTillyClient } from '../clients/tilly.js';
import type { GatewayConfig } from '../config.js';
import { memberRefFor } from '../privacy/hash.js';
import { FakeGraph } from '../send/transport.js';
import { classify } from '../flows/scope-guard.js';
import { simConfig } from '../sim/config.js';
import { describe } from '../sim/demo.js';
import { InboundBuilder } from '../sim/inbound.js';
import { FakeClock, HOUR, MINUTE } from '../util/clock.js';
import { parseWebhook } from '../webhook/parse.js';
import { MemoryLogger } from '../util/logger.js';
import { MemoryBookingPort } from './booking.js';
import { PeopleGateway } from './gateway.js';
import { encodePeopleTap, type PeopleTap } from './payload.js';
import { FixtureSuggestions } from './suggest.js';
import type { PeopleConfig, Session } from './types.js';

/**
 * A made-up Nairobi crew for the 1:1 flow on the simulator. Names and numbers are invented (numbers in the
 * +1 555 01xx test range); nothing goes to Meta (the transport is the fake one).
 */
export const CREW = {
  wanjiru: { phone: '15550100003', name: 'Wanjiru Demo' },
  amani: { phone: '15550100001', name: 'Amani Demo' },
  brian: { phone: '15550100002', name: 'Brian Demo' },
  achieng: { phone: '15550100004', name: 'Achieng Demo' },
  kevin: { phone: '15550100005', name: 'Kevin Demo' },
  otieno: { phone: '15550100006', name: 'Otieno Demo' },
} as const;

/** Thursday 3 Dec 2026, 9:00 in Nairobi: "dinner Friday at 8" is tomorrow evening. */
export const START = '2026-12-03T06:00:00Z';

export function createPeopleDemo(opts: { cfg?: Partial<GatewayConfig>; start?: string; people?: Partial<PeopleConfig>; plansPerMonth?: number; paused?: () => boolean } = {}) {
  const cfg = simConfig(opts.cfg);
  const clock = new FakeClock(opts.start ?? START);
  const graph = new FakeGraph(cfg.venuePhoneNumberId ? [cfg.phoneNumberId, cfg.venuePhoneNumberId] : cfg.phoneNumberId);
  const tilly = new MockTillyClient();
  const logger = new MemoryLogger();
  const booking = new MemoryBookingPort();
  const suggestions = new FixtureSuggestions();
  let n = 0;
  // A fixed sequence of "random" numbers, so ids and codes are the same on every run.
  const random = () => {
    n = (n * 9301 + 49297 + 1) % 233280;
    return n / 233280;
  };
  const gw = new PeopleGateway(cfg, {
    clock,
    transport: graph,
    huddle: new MockHuddleClient(),
    tilly,
    discovery: new MockDiscoveryQueue(),
    logger,
    random: () => 0,
    people: { booking, suggestions, random, ...(opts.people ? { config: opts.people } : {}), ...(opts.plansPerMonth ? { plansPerMonth: opts.plansPerMonth } : {}), ...(opts.paused ? { paused: opts.paused } : {}) },
  });
  const inbound = new InboundBuilder({ appSecret: cfg.appSecret, phoneNumberId: cfg.phoneNumberId, displayNumber: cfg.displayNumber, businessAccountId: cfg.businessAccountId });
  const hash = (phone: string) => gw.ctx.hasher.hash(phone);
  const ref = (phone: string) => memberRefFor(hash(phone));
  /** Numbers that have written to us, and where in the sent list each STOP came (for the "nothing after STOP" check). */
  const inboundFrom = new Set<string>();
  const stopAt = new Map<string, number>();
  const deliver = (b: { raw: string; signature: string }) => {
    try {
      for (const ev of parseWebhook(JSON.parse(b.raw))) {
        if (ev.kind !== 'message') continue;
        inboundFrom.add(ev.from);
        if (classify(ev.content).kind === 'stop' && !stopAt.has(ev.from)) stopAt.set(ev.from, graph.sent.length);
      }
    } catch {
      /* a bad body is the gateway's to refuse */
    }
    return gw.handleWebhook(b.raw, b.signature);
  };
  /** Messages sent to this number since its STOP (the confirmation is one of them). */
  const afterStop = (phone: string) => (stopAt.has(phone) ? graph.sent.slice(stopAt.get(phone)!).filter((m) => m.to === normalise(phone)).length : 0);
  const say = (phone: string, text: string, name?: string) => deliver(inbound.text(phone, text, clock.now(), name));
  const lastId = (phone: string) => graph.last(phone)?.messageId;
  /** Tap a button or list row we sent. */
  const tapId = (phone: string, id: string, title = 'tap') => deliver(inbound.button(phone, id, title, clock.now(), undefined, lastId(phone)));
  const pickId = (phone: string, id: string, title = 'pick') => deliver(inbound.listPick(phone, id, title, clock.now()));
  const sessions = () => gw.people.store.all();
  const session = (i = 0): Session => sessions()[i]!;
  const tap = (phone: string, t: PeopleTap) => (t.action === 'vote' || t.action === 'pick' ? pickId(phone, encodePeopleTap(t)) : tapId(phone, encodePeopleTap(t)));
  /** Messages we sent to a number, in order, as people read them. */
  const sentTo = (phone: string) => graph.sent.filter((m) => m.to === normalise(phone));
  const texts = (phone: string) => sentTo(phone).map((m) => describe(m.body));
  const normalise = (p: string) => p.replace(/\D/g, '');
  const advance = async (ms: number) => {
    clock.advance(ms);
    await gw.tick();
  };
  const advanceTo = async (iso: string) => {
    clock.set(iso);
    await gw.tick();
  };
  return { cfg, clock, graph, tilly, logger, booking, suggestions, gw, people: gw.people, inbound, hash, ref, deliver, say, tap, tapId, pickId, sessions, session, sentTo, texts, advance, advanceTo, normalise, inboundFrom, afterStop, MINUTE, HOUR };
}

export type PeopleDemo = ReturnType<typeof createPeopleDemo>;

/* eslint-disable @typescript-eslint/no-explicit-any -- loosely typed mocks and fixtures */
import { MockDiscoveryQueue } from '../clients/discovery.js';
import { MockHuddleClient } from '../clients/huddle.js';
import { MockTillyClient } from '../clients/tilly.js';
import type { GatewayConfig } from '../config.js';
import { Gateway } from '../gateway.js';
import { memberRefFor } from '../privacy/hash.js';
import { FakeGraph } from '../send/transport.js';
import { renderTemplate, TEMPLATES, type TemplateName } from '../templates/catalogue.js';
import { FakeClock } from '../util/clock.js';
import { MemoryLogger } from '../util/logger.js';
import { simConfig } from './config.js';
import { InboundBuilder } from './inbound.js';

/**
 * A made-up Nairobi Friday: Wanjiru's crew picks dinner. All names, places and numbers are
 * invented (numbers in the +1 555 01xx test range). Shared by the simulator and the tests.
 */
export const PEOPLE = {
  wanjiru: { phone: '15550100003', name: 'Wanjiru Demo' },
  amani: { phone: '15550100001', name: 'Amani Demo' },
  brian: { phone: '15550100002', name: 'Brian Demo' },
} as const;

export const VENUES = {
  saffron: { venueId: 'venue_saffron', name: 'Saffron Yard', phone: '15550100900' },
  mercato: { venueId: 'venue_mercato', name: 'Mercato Verde', phone: '15550100901' },
} as const;

export const PLAN = {
  planId: 'plan_demo',
  code: 'K7Q2XD',
  occasion: 'dinner',
  // Fri 4 Dec 2026, 7:30pm–10pm in Nairobi (UTC+3)
  windowStart: new Date('2026-12-04T16:30:00Z'),
  windowEnd: new Date('2026-12-04T19:00:00Z'),
  deadline: new Date('2026-12-04T15:00:00Z'),
  slot: new Date('2026-12-04T17:00:00Z'),
} as const;

export function createDemo(overrides: Partial<GatewayConfig> = {}, start = '2026-12-04T09:00:00Z') {
  const cfg = simConfig(overrides);
  const clock = new FakeClock(start);
  const graph = new FakeGraph(cfg.venuePhoneNumberId ? [cfg.phoneNumberId, cfg.venuePhoneNumberId] : cfg.phoneNumberId);
  const huddle = new MockHuddleClient();
  const tilly = new MockTillyClient();
  const discovery = new MockDiscoveryQueue();
  const logger = new MemoryLogger();
  const gw = new Gateway(cfg, { clock, transport: graph, huddle, tilly, discovery, logger, random: () => 0 });
  const inbound = new InboundBuilder({ appSecret: cfg.appSecret, phoneNumberId: cfg.phoneNumberId, displayNumber: cfg.displayNumber, businessAccountId: cfg.businessAccountId });
  const hash = (phone: string) => gw.ctx.hasher.hash(phone);
  const ref = (phone: string) => memberRefFor(hash(phone));

  huddle.addPlan({
    planId: PLAN.planId,
    code: PLAN.code,
    occasion: PLAN.occasion,
    organiserFirstName: 'Wanjiru',
    organiserRef: ref(PEOPLE.wanjiru.phone),
    windowStart: PLAN.windowStart,
    windowEnd: PLAN.windowEnd,
    deadline: PLAN.deadline,
    maxMembers: 40,
    pitches: [
      { pitchId: 'pitch_a', placeName: 'Saffron Yard', area: 'Westlands', pricePerHead: 'KSh 1,800' },
      { pitchId: 'pitch_b', placeName: 'Mercato Verde', area: 'Kilimani', pricePerHead: 'KSh 2,200' },
      { pitchId: 'pitch_c', placeName: "Kiko's Kitchen", area: 'Kileleshwa', pricePerHead: 'KSh 1,500' },
    ],
  });

  /** Deliver a signed webhook body through the real receiver. */
  const deliver = async (b: { raw: string; signature: string }) => gw.handleWebhook(b.raw, b.signature);
  const say = async (phone: string, text: string, name?: string) => deliver(inbound.text(phone, text, clock.now(), name));
  /** A tap answers a message we sent; by default the last one sent to that number (as WhatsApp reports in context.id). */
  const lastId = (phone: string) => graph.last(phone)?.messageId;
  const tap = async (phone: string, id: string, title = 'tap', replyTo = lastId(phone)) => deliver(inbound.button(phone, id, title, clock.now(), undefined, replyTo));
  const tapTemplate = async (phone: string, payload: string, text = 'tap', replyTo = lastId(phone)) => deliver(inbound.templateButton(phone, payload, text, clock.now(), undefined, replyTo));
  const pick = async (phone: string, id: string, title = 'pick') => deliver(inbound.listPick(phone, id, title, clock.now()));

  return { cfg, clock, graph, huddle, tilly, discovery, logger, gw, inbound, hash, ref, deliver, say, tap, tapTemplate, pick };
}

export type Demo = ReturnType<typeof createDemo>;

/** Text of the last message sent to a number, as a person would read it. */
export function lastText(d: Demo, phone: string): string {
  const m = d.graph.last(phone);
  return m ? describe(m.body) : '';
}

/** Human-readable form of an outbound API body (used by the simulator transcript). */
export function describe(body: Record<string, unknown>): string {
  const b = body as { type: string; text?: { body: string }; interactive?: Record<string, any>; template?: { name: string; components: any[] } };
  if (b.type === 'text') return b.text!.body;
  if (b.type === 'interactive') {
    const i = b.interactive!;
    const head = i.header?.text ? `${i.header.text}\n` : '';
    if (i.type === 'button') return `${head}${i.body.text}\n  [${i.action.buttons.map((x: any) => x.reply.title).join('] [')}]`;
    const rows = i.action.sections.flatMap((s: any) => s.rows).map((r: any) => `  • ${r.title}${r.description ? ` (${r.description})` : ''}`);
    return `${head}${i.body.text}\n  [${i.action.button}]\n${rows.join('\n')}`;
  }
  if (b.type === 'template') {
    const t = b.template!;
    const vars = (t.components.find((c: any) => c.type === 'body')?.parameters ?? []).map((p: any) => p.text);
    const def = TEMPLATES[t.name as TemplateName];
    const buttons = def.buttons?.length ? `\n  [${def.buttons.map((x) => x.text).join('] [')}]` : '';
    return `${renderTemplate(t.name as TemplateName, vars)}${buttons}\n  (template ${t.name}, ${def.category})`;
  }
  return JSON.stringify(body);
}

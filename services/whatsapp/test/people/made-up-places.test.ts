// pf20-fix1 M1: an invented place never goes to a real phone, whatever the settings or the caller say.
import { describe, expect, it } from 'vitest';
import { testConfig } from '../../src/config.js';
import { simConfig } from '../../src/sim/config.js';
import { PeopleGateway, type PeopleGatewayDeps } from '../../src/people/gateway.js';
import { FixtureSuggestions } from '../../src/people/suggest.js';
import { FakeGraph, type GraphRequest, type GraphResponse, type GraphTransport } from '../../src/send/transport.js';
import { InboundBuilder } from '../../src/sim/inbound.js';
import { FakeClock } from '../../src/util/clock.js';
import { CREW, START, createPeopleDemo } from '../../src/people/sim.js';

const INVENTED = /Saffron Yard|Kiko|Mercato Verde|Acacia Deli|Sunbird|Lantern Rooftop|Orbit Hall|Baobab Social|Jacaranda Taps|Mango Table/;

/** Stands where Meta's API would: it does not say it is a fake, as the real transport does not. */
class PhoneLine implements GraphTransport {
  private readonly graph = new FakeGraph(testConfig().phoneNumberId);
  get sent() { return this.graph.sent; }
  request(r: GraphRequest): Promise<GraphResponse> { return this.graph.request(r); }
  download(url: string) { return this.graph.download(url); }
}

function live(people: PeopleGatewayDeps['people']) {
  const cfg = simConfig();
  const clock = new FakeClock(START);
  const line = new PhoneLine();
  const gw = new PeopleGateway(cfg, { clock, transport: line, random: () => 0, people });
  const inbound = new InboundBuilder({ appSecret: cfg.appSecret, phoneNumberId: cfg.phoneNumberId, displayNumber: cfg.displayNumber, businessAccountId: cfg.businessAccountId });
  const deliver = (b: { raw: string; signature: string }) => gw.handleWebhook(b.raw, b.signature);
  return { gw, line, clock, inbound, deliver, text: () => JSON.stringify(line.sent.map((m) => m.body)) };
}

describe('a transport that can reach a real phone', () => {
  for (const [name, people] of [
    ['the flow switched on, no list given', { enabled: true }],
    ['the made-up list handed over on purpose', { enabled: true, suggestions: new FixtureSuggestions() }],
  ] as const) {
    it(`${name}: a plan is made with no invented place, from the first message to the vote`, async () => {
      const d = live(people);
      const org = CREW.wanjiru;
      await d.deliver(d.inbound.text(org.phone, 'start planning dinner Friday at 8', d.clock.now(), org.name));
      const s = d.gw.people.store.all()[0]!;
      await d.deliver(d.inbound.button(org.phone, `v1:pp:cy:${s.id}`, 'Yes', d.clock.now(), org.name));
      const now = d.gw.people.store.get(s.id)!;
      expect(now.status).toBe('collecting');
      expect(now.options).toEqual([]);
      const brian = CREW.brian;
      await d.deliver(d.inbound.text(brian.phone, `JOIN ${now.code}`, d.clock.now(), brian.name));
      await d.deliver(d.inbound.button(brian.phone, `v1:pp:cy:${s.id}`, 'Yes', d.clock.now(), brian.name));
      d.clock.set(new Date(now.cutoffAt!));
      await d.gw.tick();
      expect(d.line.sent.length).toBeGreaterThan(3);
      expect(d.text()).not.toMatch(INVENTED);
      expect(d.text()).not.toContain('Let Tilly pick'); // nothing to pick from
    });
  }

  it('a plan saved by a test run loses its invented places before any message, and its reminder never goes', async () => {
    const demo = createPeopleDemo();
    const org = CREW.wanjiru;
    await demo.say(org.phone, 'start planning dinner Friday at 8', org.name);
    const id = demo.gw.people.store.all()[0]!.id;
    await demo.tapId(org.phone, `v1:pp:cy:${id}`);
    const saved = demo.gw.people.store.get(id)!;
    expect(saved.options.length).toBeGreaterThan(0); // the simulator still has its list
    const decided = { ...structuredClone(saved), id: 'pdecided01', code: 'ZZZZZZ', status: 'on' as const, winnerId: saved.options[0]!.id };
    const d = live({ enabled: true });
    d.gw.people.store.put(structuredClone(saved));
    d.gw.people.store.put(decided);
    d.clock.set(new Date(new Date(saved.startsAt!).getTime() - 3_600_000));
    await d.gw.tick();
    expect(d.gw.people.store.get(id)!.options).toEqual([]);
    expect(d.gw.people.store.get('pdecided01')!).toMatchObject({ status: 'cancelled', options: [] });
    expect(d.text()).not.toMatch(INVENTED);
  });
});

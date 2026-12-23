/**
 * pt38: a person's saved limits (diet, allergies, max spend) in Tilly.
 * - An allergy in the profile removes a place from a Finder answer (plan/21 finding 30).
 * - A max spend is a hard cap.
 * - No name or other identity goes with a need into any prompt (plan/19 FA5). A recording model host
 *   stands in; everything is made up.
 */
import { describe, expect, it } from 'vitest';
import { buildRecordings } from '../eval/run.js';
import { EVAL_NOW } from '../eval/cases.js';
import { AuditLog } from '../src/audit/log.js';
import { checkEvent, checkPlace } from '../src/guardrails/hard-limits.js';
import { mergeGroupLimits } from '../src/guardrails/pii.js';
import { Finder } from '../src/finder/router.js';
import { FixtureProvider } from '../src/model/fixture-provider.js';
import type { ModelProvider, ModelRequest, ModelResponse } from '../src/model/provider.js';
import { createMockTools } from '../src/tools/mocks/index.js';
import { NO_LIMITS, type Place, type TonightEvent, type UserContext } from '../src/types.js';
import { ManualClock } from '../src/util/clock.js';
import { CounterIds } from '../src/util/ids.js';

const user = (id: string, limits = NO_LIMITS): UserContext => ({ userId: id, city: 'Nairobi', channel: 'app', limits, signedIn: true, phoneVerified: false });

/** Wraps the fixture host and records every request as it arrives. */
class Recorder implements ModelProvider {
  readonly name = 'recorder';
  readonly seen: ModelRequest[] = [];
  constructor(private readonly inner: ModelProvider) {}
  async complete(req: ModelRequest): Promise<ModelResponse> {
    this.seen.push(req);
    return this.inner.complete(req);
  }
}

function setup() {
  const clock = new ManualClock(EVAL_NOW);
  const ids = new CounterIds();
  const tools = createMockTools(clock, ids);
  const audit = new AuditLog(clock);
  const model = new Recorder(new FixtureProvider({ ...buildRecordings() }));
  const finder = new Finder({ model, tools, clock, ids, audit });
  return { finder, model, audit };
}

const names = (a: Awaited<ReturnType<Finder['ask']>>): string[] => (a.kind === 'options' ? a.options.map((o) => o.refId) : []);

describe('pt38: limits from the profile in a Finder answer', () => {
  it('a nut allergy removes a place whose menu is flagged for nuts', async () => {
    const { finder } = setup();
    const open = await finder.ask(user('u_open'), 'biryani in Parklands tonight');
    expect(names(open)).toContain('pl_002');
    const limited = await finder.ask(user('u_limited', { ...NO_LIMITS, allergies: ['nuts'] }), 'biryani in Parklands tonight');
    expect(names(limited)).not.toContain('pl_002');
  });

  it('a place that does not say it is safe is never shown as safe: it carries a caution', async () => {
    const { finder } = setup();
    const a = await finder.ask(user('u_limited', { ...NO_LIMITS, allergies: ['sesame'] }), 'biryani in Parklands tonight');
    expect(JSON.stringify(a)).not.toMatch(/nut[- ]free|allergy[- ]safe|safe for/i);
  });

  it('a max spend is a hard cap', async () => {
    const { finder } = setup();
    const a = await finder.ask(user('u_cap', { ...NO_LIMITS, budgetMaxKes: 500 }), 'biryani in Parklands tonight');
    expect(names(a)).not.toContain('pl_002'); // averages KSh 900
  });
});

describe('a saved answer is never shared across different no-go areas', () => {
  it('someone with a no-go area does not get the answer made for someone without one', async () => {
    const { finder } = setup();
    const ask = (id: string, cantTravelAreaIds?: string[]) =>
      finder.ask(user(id, { ...NO_LIMITS, ...(cantTravelAreaIds ? { cantTravelAreaIds } : {}) }), 'biryani in Parklands tonight');
    expect((await ask('u_open')).cached).toBeFalsy();
    expect((await ask('u_open_2')).cached).toBe(true);
    const limited = await ask('u_area', ['area-no', 'area-b']);
    expect(limited.cached).toBeFalsy();
    expect(JSON.stringify(limited)).toMatch(/area not confirmed/i);
    expect((await ask('u_area_2', ['area-b', 'area-no'])).cached).toBe(true); // the order does not matter
  });
});

describe('pt38: no-go areas hold for one person', () => {
  const place = (areaId?: string): Place => ({
    id: 'pl_x', name: 'Test Place', city: 'Nairobi', area: 'Somewhere', ...(areaId ? { areaId } : {}), category: 'food', tags: [], diet: [],
    alcoholFocus: false, hours: [], booking: { kind: 'walk_in' }, trust: 'found', confidence: 0.5, checkedAt: new Date(EVAL_NOW).toISOString(), sources: [],
  });
  const limits = { ...NO_LIMITS, cantTravelAreaIds: ['area-no'] };
  it('a place in a no-go area is out', () => {
    const c = checkPlace(place('area-no'), limits);
    expect(c.ok).toBe(false);
  });
  it('a place in another area stays', () => {
    expect(checkPlace(place('area-ok'), limits)).toMatchObject({ ok: true, cautions: [] });
  });
  it('a place with no known area is never shown as clear: it stays with a caution', () => {
    const c = checkPlace(place(), limits);
    expect(c.ok).toBe(true);
    expect(c.cautions.join(' ')).toMatch(/area not confirmed/i);
  });
  it('a merged group set keeps every no-go area', () => {
    expect(mergeGroupLimits([limits, { ...NO_LIMITS, cantTravelAreaIds: ['area-b'] }]).cantTravelAreaIds).toEqual(['area-no', 'area-b']);
  });
});

describe('pt38: no-go areas hold for events, live finds and thing cards too', () => {
  const venue = (areaId?: string): Place => ({
    id: 'pl_v', name: 'Venue', city: 'Nairobi', area: 'Somewhere', ...(areaId ? { areaId } : {}), category: 'food', tags: [], diet: [],
    alcoholFocus: false, hours: [], booking: { kind: 'walk_in' }, trust: 'found', confidence: 0.5, checkedAt: new Date(EVAL_NOW).toISOString(), sources: [],
  });
  const event: TonightEvent = {
    id: 'ev_x', title: 'Show', city: 'Nairobi', category: 'music' as TonightEvent['category'], tags: [], venueName: 'Venue', area: 'Somewhere',
    start: new Date(Date.parse(EVAL_NOW) + 3_600_000).toISOString(), status: 'scheduled', trust: 'found', confidence: 0.6,
    checkedAt: new Date(EVAL_NOW).toISOString(), sources: [],
  };
  const limits = { ...NO_LIMITS, cantTravelAreaIds: ['area-no'] };

  it('an event at a venue in a no-go area is out', () => {
    expect(checkEvent(event, limits, venue('area-no')).ok).toBe(false);
  });
  it('an event in another area stays, with no caution', () => {
    expect(checkEvent(event, limits, venue('area-ok'))).toMatchObject({ ok: true, cautions: [] });
  });
  it('an event whose area is not known is never shown as clear: it stays with a caution', () => {
    for (const v of [undefined, venue()]) {
      const c = checkEvent(event, limits, v);
      expect(c.ok).toBe(true);
      expect(c.cautions.join(' ')).toMatch(/area not confirmed/i);
    }
  });
  it('with no no-go area there is no area caution', () => {
    expect(checkEvent(event, NO_LIMITS, undefined).cautions).toEqual([]);
  });

  type Priv = {
    thingCandidate(card: unknown, q: unknown, l: unknown, areas: string[]): { option: { cautions: string[] } } | undefined;
    liveCandidate(f: unknown, v: Place | undefined, conf: number, q: unknown, l: unknown, w: unknown, areas: string[]): { option: { cautions: string[] } } | undefined;
  };
  const card = {
    kind: 'activity', id: 'ex_1', title: 'A walk', category: 'outdoors', area: 'Karura', dayParts: ['afternoon'], trust: 'Found',
    sources: [{ name: 'Site', link: 'https://example.test/a', checkedAt: new Date(EVAL_NOW).toISOString() }], flags: [], reasons: [], actions: [],
  };
  it('a thing card is never shown as clear of a no-go area: it carries the caution', () => {
    const { finder } = setup();
    const f = finder as unknown as Priv;
    const q = { tags: [], thingKinds: [] };
    expect(f.thingCandidate(card, q, limits, [])?.option.cautions.join(' ')).toMatch(/area not confirmed/i);
    expect(f.thingCandidate(card, q, NO_LIMITS, [])?.option.cautions.join(' ') ?? '').not.toMatch(/area not confirmed/i);
  });
  it('a live find in a no-go area is out; one with no known area carries the caution', () => {
    const { finder } = setup();
    const f = finder as unknown as Priv;
    const find = {
      key: 'k1', level: 2,
      item: { kind: 'place', name: 'Some Cafe', tags: [], avgSpendKes: 500, evidence: 'a cafe' },
      sources: [{ url: 'https://example.test/c', sourceType: 'venue_site', seenAt: new Date(EVAL_NOW).toISOString() }],
    };
    const w = { from: new Date(EVAL_NOW), to: new Date(Date.parse(EVAL_NOW) + 6 * 3_600_000) };
    const q = { tags: [] };
    expect(f.liveCandidate(find, venue('area-no'), 0.6, q, limits, w, [])).toBeUndefined();
    expect(f.liveCandidate(find, venue('area-ok'), 0.6, q, limits, w, [])?.option.cautions.join(' ') ?? '').not.toMatch(/area not confirmed/i);
    expect(f.liveCandidate(find, undefined, 0.6, q, limits, w, [])?.option.cautions.join(' ')).toMatch(/area not confirmed/i);
  });
});

describe('pt38: no identity goes with a need into a prompt', () => {
  it('the user id and a name do not reach the host, and the answer log names no need', async () => {
    const { finder, model, audit } = setup();
    const id = 'u_priya_wanjiru_7'; // the id carries a made-up name on purpose
    await finder.ask(user(id, { ...NO_LIMITS, allergies: ['nuts'], diet: ['vegetarian'] }), 'we want somewhere special for a birthday dinner and then maybe dancing later');
    expect(model.seen.length).toBeGreaterThan(0);
    for (const r of model.seen) {
      const all = `${r.system}\n${r.prompt}`;
      expect(all).not.toContain(id);
      expect(all.toLowerCase()).not.toContain('priya');
      expect(all.toLowerCase()).not.toContain('wanjiru');
    }
    const all0 = model.seen.map((r) => r.prompt).join('\n');
    expect(all0).not.toMatch(/nuts|vegetarian/i);
    const logged = JSON.stringify(audit.all());
    expect(logged).not.toMatch(/allerg|nuts|vegetarian/i);
  });
});

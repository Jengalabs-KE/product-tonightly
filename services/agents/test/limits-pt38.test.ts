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
import { checkPlace } from '../src/guardrails/hard-limits.js';
import { mergeGroupLimits } from '../src/guardrails/pii.js';
import { Finder } from '../src/finder/router.js';
import { FixtureProvider } from '../src/model/fixture-provider.js';
import type { ModelProvider, ModelRequest, ModelResponse } from '../src/model/provider.js';
import { createMockTools } from '../src/tools/mocks/index.js';
import { NO_LIMITS, type Place, type UserContext } from '../src/types.js';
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

describe('pt38: no-go areas hold for one person', () => {
  const place = (areaId?: string): Place => ({
    id: 'pl_x', name: 'Test Place', city: 'Nairobi', area: 'Somewhere', ...(areaId ? { areaId } : {}), category: 'food', tags: [], diet: [],
    alcoholFocus: false, hours: [], booking: { kind: 'walk_in' }, trust: 'found', confidence: 0.5, checkedAt: EVAL_NOW.toISOString(), sources: [],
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
    const all0 = model.seen.map((r) => `${r.system}\n${r.prompt}`).join('\n');
    expect(all0).not.toMatch(/nuts|vegetarian/i);
    const logged = JSON.stringify(audit.all());
    expect(logged).not.toMatch(/allerg|nuts|vegetarian/i);
  });
});

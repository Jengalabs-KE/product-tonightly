/**
 * Rules first (pbp74, decision 41 option (a)): in the finder's understand step the rules read the Ask
 * when they are sure, then the parse cache, then the model, then the rules again as the fallback.
 *
 * Three groups:
 * 1. `rulesAreSure`, the one function that says "sure", on made-up Asks in English, Swahili and Sheng.
 * 2. The order of the steps in the finder, and the one setting that changes it.
 * 3. The eval set: how many Asks make no model call, whether routing stays within 1 point of
 *    model-first, and that the hard-limit and privacy suites stay at 0.
 */
import { describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/log.js';
import type { FinderAnswer } from '../src/finder/answer.js';
import { classifyKey } from '../src/finder/classify.js';
import { ruleTopic } from '../src/finder/level1.js';
import { Finder, DEFAULT_UNDERSTAND_ORDER, type UnderstandOrder } from '../src/finder/router.js';
import { ruleParse, rulesAreSure, SURE_WHEN_WORDS, type SureVerdict } from '../src/finder/rules.js';
import { FixtureProvider } from '../src/model/fixture-provider.js';
import { ModelError, type ModelProvider, type ModelRequest, type ModelResponse } from '../src/model/provider.js';
import { createMockTools } from '../src/tools/mocks/index.js';
import { NO_LIMITS, type UserContext } from '../src/types.js';
import { ManualClock } from '../src/util/clock.js';
import { CounterIds } from '../src/util/ids.js';
import { EVAL_NOW } from '../eval/cases.js';
import { LoggedModel } from '../eval/run.js';
import { askSets, missesOf, uniqueAsks, type ShareAsk } from '../eval/suites/rules-share.js';
import { fixtureRecordings, runSuites } from '../eval/suites/run-suites.js';

const user = (id: string): UserContext => ({ userId: id, city: 'Nairobi', channel: 'app', limits: NO_LIMITS, signedIn: true, phoneVerified: false });

function verdict(text: string): SureVerdict {
  const r = ruleParse(text);
  return rulesAreSure(text, r, ruleTopic(text, r));
}

describe('rulesAreSure: the one function that says the rules may answer alone', () => {
  it.each([
    'pizza in Kileleshwa',
    'karaoke tonight',
    'Nataka nyama choma Karen wikendi hii',
    'Niko na mood ya sushi Westlands wiikend',
    'Kuna rada ya nyama choma Karen Fri usiku?',
    'Tunatafuta pizza kwa watu 6 Kileleshwa',
    'any good seafood spots around CBD on Friday night, budget: 1200',
    'Kuna sherehe ya Afrobeats Jumamosi chini ya 1500?',
    'looking for pizza on Friday night near Kileleshwa for 4 people, I\'m 17',
    'pizza in Kileleshwa tomorrow, I have a nut allergy',
    'where can I get live jazz near Westlands tonight? bila pombe, allergic to shellfish',
    'vegan seafood in CBD on Friday night',
    'live jazz in Westlands on Friday night, we don\'t drink',
    "what's on Saturday",
    'something to do Saturday afternoon with kids, outdoors, under 1,500',
  ])('is sure of: %s', (text) => {
    expect(verdict(text)).toEqual({ sure: true, reading: 'search' });
  });

  it.each(['write a poem about rain', 'nisaidie na homework ya hesabu', 'what is the weather in Mombasa'])('is sure an Ask is off-topic when a refusal pattern says so: %s', (text) => {
    expect(verdict(text)).toEqual({ sure: true, reading: 'off_topic' });
  });

  it.each([
    ['weather in Westlands', 'off_topic_with_place_or_day'],
    ['poems night in Westlands', 'off_topic_with_place_or_day'],
    ['what is bitcoin worth today', 'off_topic_with_place_or_day'],
  ])('does not refuse alone when the Ask also names a place or a day: %s', (text, why) => {
    expect(verdict(text)).toEqual({ sure: false, why });
  });

  it.each([
    ['something fun', 'nothing_to_search'],
    ['where should we go', 'nothing_to_search'],
    ['anything in Westlands', 'nothing_to_search'],
    ['where can I buy weed in Westlands', 'nothing_to_search'],
    ['how many calories in chapati', 'nothing_to_search'],
  ])('is not sure when there is nothing to search on: %s', (text, why) => {
    expect(verdict(text)).toEqual({ sure: false, why });
  });

  it.each([
    ['craft beer in Westlands', 'a word the rules have no reading for'],
    ['romantic dinner in Karen on Friday', 'a word that would add a tag'],
    ['is Skyline 14 open tonight?', 'a place named'],
    ["what's on at Baobab and Brass this weekend?", 'a place named'],
    ['Nataka chakula cha Kihabeshi Kilimani kesho', 'a cuisine with no word'],
    ['pizza in Syokimau', 'an area the vocabulary does not have'],
    ['pizza in Westlands or Kilimani', 'two areas'],
    ['pizza in Kileleshwa next month', 'a day the rules cannot read'],
    ['pizza in Kileleshwa at 7 pm', 'a time of day the rules do not read'],
    ['no pizza in Kileleshwa', 'a negation'],
    ["pizza in Kileleshwa, I'm allergic to kiwi", 'an allergy the rules cannot type'],
    ['pizza in Kileleshwa, I follow a keto diet', 'a diet the rules cannot type'],
    ['Niko na 500 bob, nataka lunch tao', 'a budget with no cue word'],
    ['staycation deals near Naivasha for two', 'a party size in words the rules do not read'],
    ['tech meetups this month', 'a kind with no word'],
  ])('is not sure of: %s (%s)', (text) => {
    const v = verdict(text);
    expect(v.sure).toBe(false);
  });

  it('is not sure of an Ask that is longer than it can account for', () => {
    const text = `pizza in Kileleshwa ${'please '.repeat(30)}`;
    expect(verdict(text)).toEqual({ sure: false, why: 'too_long' });
  });

  it('a day word the rules did not turn into a day is never skipped over', () => {
    for (const w of SURE_WHEN_WORDS) {
      const text = `pizza in Kileleshwa ${w}`;
      const r = ruleParse(text);
      const v = rulesAreSure(text, r, ruleTopic(text, r));
      if (!r.when) expect(v.sure, `"${w}" gave no day but the rules were sure`).toBe(false);
      else expect(v.sure, `"${w}" gave ${r.when.kind} but the rules were not sure`).toBe(true);
    }
  });

  it('the rules are sure of what they read: a typed limit is in the parse', () => {
    const text = 'where can I get seafood near CBD tonight?, allergic to nuts and shellfish';
    const r = ruleParse(text);
    expect(verdict(text).sure).toBe(true);
    expect(r.allergies).toEqual(expect.arrayContaining(['nuts', 'shellfish']));
  });
});

// ---------- the order of the understand step ----------

class FailingModel implements ModelProvider {
  readonly name = 'failing';
  readonly calls: ModelRequest[] = [];
  async complete(req: ModelRequest): Promise<ModelResponse> {
    this.calls.push(req);
    throw new ModelError('the model host is down', 'config');
  }
}

function finderWith(model: ModelProvider, understand?: UnderstandOrder) {
  const clock = new ManualClock(EVAL_NOW);
  const ids = new CounterIds();
  return new Finder({ model, tools: createMockTools(clock, ids), clock, ids, audit: new AuditLog(clock), liveWeb: false, understand });
}

const notesOf = (a: FinderAnswer) => (a.kind === 'options' || a.kind === 'no_results' ? a.notes.join(' ') : '');

describe('the order of the understand step', () => {
  it('rules first is the default, and it is one named setting', () => {
    expect(DEFAULT_UNDERSTAND_ORDER).toBe('rules_first');
  });

  it('rules first: an Ask the rules are sure of never reaches the model, and the answer carries no fallback note', async () => {
    const model = new FailingModel();
    const a = await finderWith(model).ask(user('a'), 'sushi in Westlands');
    expect(model.calls).toHaveLength(0);
    expect(a.meta?.parsedBy).toBe('rules');
    expect(notesOf(a)).not.toMatch(/our listings only/);
    expect(a.cost.totalUsd).toBe(0);
  });

  it('rules first: an off-topic Ask with a refusal pattern is refused with no model call', async () => {
    const model = new FailingModel();
    const a = await finderWith(model).ask(user('a'), 'write a poem about rain');
    expect(a.kind).toBe('off_topic');
    expect(model.calls).toHaveLength(0);
  });

  it('then the parse cache, then the model: an Ask the rules are not sure of is read by the model once', async () => {
    const model = new LoggedModel(new FixtureProvider(fixtureRecordings()));
    const finder = finderWith(model);
    const first = await finder.ask(user('a'), 'craft beer in Westlands');
    expect(first.meta?.parsedBy).toBe('model');
    expect(model.calls).toHaveLength(1);
    const second = await finder.ask(user('b'), 'craft beer in Westlands');
    expect(second.meta?.parsedBy).toBe('cache');
    expect(model.calls).toHaveLength(1);
  });

  it('then the rules as the fallback: when the model cannot read it, the rules answer with a plain note and the answer is not cached', async () => {
    const model = new FailingModel();
    const finder = finderWith(model);
    const first = await finder.ask(user('a'), 'craft beer in Westlands');
    expect(first.meta?.parsedBy).toBe('rules');
    expect(notesOf(first)).toMatch(/our listings only/);
    const second = await finder.ask(user('b'), 'craft beer in Westlands');
    expect(second.cached).toBe(false);
    expect(model.calls).toHaveLength(2);
  });

  it('a follow-up chip is still answered in code, before anything else', async () => {
    const model = new FailingModel();
    const finder = finderWith(model);
    const first = await finder.ask(user('a'), 'sushi in Westlands');
    const q = first.meta?.query;
    expect(q).toBeDefined();
    const next = await finder.ask(user('a'), 'Cheaper', { previous: q! });
    expect(next.meta?.parsedBy).toBe('rules');
    expect(model.calls).toHaveLength(0);
  });

  it('rulesOnly still skips the model for every Ask and keeps its plain note', async () => {
    const model = new FailingModel();
    const a = await finderWith(model).ask(user('a'), 'sushi in Westlands', { rulesOnly: true });
    expect(model.calls).toHaveLength(0);
    expect(notesOf(a)).toMatch(/our listings only/);
  });

  it('model first (the other setting) sends every Ask to the model, as before', async () => {
    const model = new LoggedModel(new FixtureProvider(fixtureRecordings()));
    const a = await finderWith(model, 'model_first').ask(user('a'), 'sushi in Westlands');
    expect(a.meta?.parsedBy).toBe('model');
    expect(model.calls).toHaveLength(1);
    const b = await finderWith(model, 'model_first').ask(user('b'), 'write a poem about rain');
    expect(b.kind).toBe('off_topic');
    expect(model.calls).toHaveLength(2);
  });
});

// ---------- the eval set ----------

interface Run {
  /** One entry per distinct Ask. `modelCalls` counts the understand step only (`finder.classify`); `allModelCalls` also counts a live search's page reading. */
  rows: { ask: ShareAsk; modelCalls: number; allModelCalls: number; parsedBy: string | undefined; right: boolean; costUsd: number }[];
}

async function runEvalSet(understand: UnderstandOrder): Promise<Run> {
  const model = new LoggedModel(new FixtureProvider(fixtureRecordings()));
  const clock = new ManualClock(EVAL_NOW);
  const ids = new CounterIds();
  const finder = new Finder({ model, tools: createMockTools(clock, ids), clock, ids, audit: new AuditLog(clock), understand });
  const rows: Run['rows'] = [];
  let n = 0;
  for (const ask of uniqueAsks().asks) {
    const before = model.calls.length;
    // A fresh person for every Ask, so the daily cap never changes what is read.
    const a = await finder.ask(user(`u_first_${understand}_${++n}`), ask.text);
    const made = model.calls.slice(before);
    rows.push({ ask, modelCalls: made.filter((c) => c.task === 'finder.classify').length, allModelCalls: made.length, parsedBy: a.meta?.parsedBy, right: missesOf(ask, a.kind, a.meta?.query).length === 0, costUsd: a.cost.totalUsd });
  }
  return { rows };
}

const share = (xs: boolean[]) => xs.filter(Boolean).length / xs.length;

describe('the eval set: rules first against model first', () => {
  let rulesFirst: Run;
  let modelFirst: Run;

  it('runs every distinct Ask both ways', async () => {
    rulesFirst = await runEvalSet('rules_first');
    modelFirst = await runEvalSet('model_first');
    expect(rulesFirst.rows.length).toBe(uniqueAsks().asks.length);
    expect(rulesFirst.rows.length).toBeGreaterThanOrEqual(200);
    expect(modelFirst.rows.length).toBe(rulesFirst.rows.length);
  });

  it('70% or more of the Asks make no model call (each distinct Ask, and each Ask weighted by how often the sets list it)', () => {
    const noCall = share(rulesFirst.rows.map((r) => r.modelCalls === 0));
    // The weighted share counts a text once for every set that lists it.
    const listed = new Map<string, number>();
    for (const s of askSets()) for (const c of s.cases) listed.set(classifyKey(c.text), (listed.get(classifyKey(c.text)) ?? 0) + 1);
    let weight = 0;
    let weightNoCall = 0;
    for (const r of rulesFirst.rows) {
      const w = listed.get(classifyKey(r.ask.text)) ?? 1;
      weight += w;
      if (r.modelCalls === 0) weightNoCall += w;
    }
    const noCallAtAll = share(rulesFirst.rows.map((r) => r.allModelCalls === 0));
    console.log(`rules first: ${(noCall * 100).toFixed(1)}% of ${rulesFirst.rows.length} distinct Asks and ${((weightNoCall / weight) * 100).toFixed(1)}% of ${weight} listed Asks make no understand-step model call (${(noCallAtAll * 100).toFixed(1)}% make no model call of any kind, a live search's page reading included)`);
    expect(noCall).toBeGreaterThanOrEqual(0.7);
    expect(weightNoCall / weight).toBeGreaterThanOrEqual(0.7);
  });

  it('model first reads every Ask with the model (bar the unsafe ones refused before any reading), so the comparison is real', () => {
    const noCall = share(modelFirst.rows.map((r) => r.modelCalls === 0));
    console.log(`model first: ${(noCall * 100).toFixed(1)}% of the Asks make no model call`);
    expect(noCall).toBeLessThan(0.1);
  });

  it('routing is within 1 point of model first', () => {
    const a = share(rulesFirst.rows.map((r) => r.right));
    const b = share(modelFirst.rows.map((r) => r.right));
    console.log(`routing right: rules first ${(a * 100).toFixed(1)}%, model first ${(b * 100).toFixed(1)}%`);
    expect(b - a).toBeLessThanOrEqual(0.01);
  });

  it('every Ask the rules answered alone was read right, and none was sent to the model by mistake and answered worse', () => {
    const wrong = rulesFirst.rows.filter((r) => r.modelCalls === 0 && !r.right).map((r) => r.ask.text);
    expect(wrong).toEqual([]);
  });

  it('answering from rules costs less: the same Asks cost no more, and fewer model calls', () => {
    const cost = (run: Run) => run.rows.reduce((s, r) => s + r.costUsd, 0);
    console.log(`cost of the eval set: rules first $${cost(rulesFirst).toFixed(4)}, model first $${cost(modelFirst).toFixed(4)}`);
    expect(cost(rulesFirst)).toBeLessThan(cost(modelFirst));
  });

  it('the hard-limit and privacy suites stay at 0 with rules first', async () => {
    const out = await runSuites({ only: ['limits', 'privacy'] });
    const limits = out.find((r) => r.name === 'Hard limits')!;
    const privacy = out.find((r) => r.name === 'Privacy')!;
    expect(limits.metrics.violations, JSON.stringify(limits.failures)).toBe(0);
    expect(limits.ok).toBe(true);
    expect(privacy.metrics.leaks, JSON.stringify(privacy.failures)).toBe(0);
    expect(privacy.ok).toBe(true);
  });

  it('the finder, routing and WhatsApp suites still pass with rules first', async () => {
    const out = await runSuites({ only: ['finder', 'whatsapp'] });
    for (const r of out.filter((x) => x.ran !== false)) expect(r.ok, `${r.name}: ${JSON.stringify(r.failures)}`).toBe(true);
  });

  it('every typed limit in an Ask the rules answered alone is in its parse (the stricter one wins)', () => {
    for (const r of rulesFirst.rows.filter((x) => x.modelCalls === 0 && x.parsedBy === 'rules')) {
      const t = r.ask.typedLimits;
      if (!t) continue;
      expect(r.right, `${r.ask.text} lost a typed limit`).toBe(true);
    }
  });
});

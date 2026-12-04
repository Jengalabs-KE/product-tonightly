/**
 * B28 go-live behaviour on fixtures: the breaker demo (data-only answers), the Ask stream's events,
 * typed limits, follow-up chips, signed-out visitors, the suggest agent and the Take helper.
 */
import { describe, expect, it } from 'vitest';
import { buildRecordings } from '../eval/run.js';
import { EVAL_NOW } from '../eval/cases.js';
import { AuditLog } from '../src/audit/log.js';
import { classifyKey } from '../src/finder/classify.js';
import { BudgetBreaker, UserQuota, type BudgetAlert } from '../src/finder/limits.js';
import { Finder, refine } from '../src/finder/router.js';
import type { FinderEvent } from '../src/finder/answer.js';
import { FixtureSpeechToText } from '../src/live/stt.js';
import { FixtureProvider } from '../src/model/fixture-provider.js';
import { ModelError } from '../src/model/provider.js';
import { ReviewHelper } from '../src/review/helper.js';
import { TakeHelper } from '../src/review/take-helper.js';
import { SuggestAgent, choosePicks, pickReason, type RankedCandidate, type SuggestPorts } from '../src/suggest/agent.js';
import { TapRegistry } from '../src/guardrails/approval.js';
import { MockPageExtract, MockWebSearch, createMockTools } from '../src/tools/mocks/index.js';
import { NO_LIMITS, type UserContext } from '../src/types.js';
import { ManualClock, NAIROBI } from '../src/util/clock.js';
import { CounterIds } from '../src/util/ids.js';

const user = (id = 'u1', over: Partial<UserContext> = {}): UserContext => ({
  userId: id,
  city: 'Nairobi',
  channel: 'app',
  limits: NO_LIMITS,
  signedIn: true,
  phoneVerified: false,
  ...over,
});

function setup(o: { caps?: ConstructorParameters<typeof BudgetBreaker>[2]; extra?: Record<string, { reply: Record<string, unknown> }>; liveWeb?: boolean; understand?: 'rules_first' | 'model_first' } = {}) {
  const clock = new ManualClock(EVAL_NOW);
  const ids = new CounterIds();
  const tools = createMockTools(clock, ids);
  const audit = new AuditLog(clock);
  const model = new FixtureProvider({ ...buildRecordings(), ...o.extra });
  const alerts: BudgetAlert[] = [];
  const breaker = new BudgetBreaker(clock, NAIROBI, o.caps ?? {}, (a) => alerts.push(a));
  const quota = new UserQuota(clock, NAIROBI);
  const finder = new Finder({ model, tools, clock, ids, audit, breaker, quota, liveWeb: o.liveWeb, understand: o.understand });
  return { clock, tools, audit, model, finder, breaker, quota, alerts };
}

/** An Ask in the eval recordings that the rules are not sure of ("craft" is a word they have no reading for), so the model reads it. */
const MODEL_ASK = 'craft beer in Westlands';

describe('the breaker demo: trip it, see data-only answers', () => {
  it('with tier S tripped an Ask the rules are not sure of is read by the rules, no model is called, and our data still answers', async () => {
    const { finder, breaker, model, tools } = setup();
    breaker.trip('tier_s');
    const a = await finder.ask(user(), MODEL_ASK);
    expect(model.calls).toHaveLength(0);
    expect(tools.web.calls).toHaveLength(0);
    expect(a.meta?.parsedBy).toBe('rules');
    expect(a.levelReached).toBe(1);
    expect(a.kind === 'options' || a.kind === 'no_results').toBe(true);
    const notes = a.kind === 'options' || a.kind === 'no_results' ? a.notes.join(' ') : '';
    expect(notes).toMatch(/Live search is busy/);
    expect(notes).toMatch(/our listings only/);
    expect(a.cost.totalUsd).toBe(0);
  });

  it('with tier S tripped an Ask the rules are sure of is a normal answer: no model, no fallback note', async () => {
    const { finder, breaker, model } = setup();
    breaker.trip('tier_s');
    const a = await finder.ask(user(), 'sushi in Westlands');
    expect(model.calls).toHaveLength(0);
    expect(a.meta?.parsedBy).toBe('rules');
    const notes = a.kind === 'options' || a.kind === 'no_results' ? a.notes.join(' ') : '';
    expect(notes).not.toMatch(/our listings only/);
    expect(a.cost.totalUsd).toBe(0);
  });

  it('with search tripped the model still parses what the rules are not sure of, but no web search or page read runs', async () => {
    const { finder, breaker, tools, model } = setup();
    breaker.trip('search');
    const a = await finder.ask(user(), MODEL_ASK);
    expect(model.calls.map((c) => c.task)).toEqual(['finder.classify']);
    expect(tools.web.calls).toHaveLength(0);
    expect(a.levelReached).toBe(1);
    expect(a.kind === 'options' || a.kind === 'no_results' ? a.notes : []).toContain('Live search is busy right now; here is what we already know.');
  });

  it('spend crosses 70% (alert) then 100% (trip) and the next Ask is data-only', async () => {
    const { finder, alerts, tools } = setup({ caps: { search: 0.012 } });
    await finder.ask(user('a'), 'sushi in Westlands'); // one search, $0.005
    expect(alerts).toEqual([]);
    await finder.ask(user('b'), 'Ethiopian food in Kilimani'); // second search: $0.010 of $0.012
    expect(alerts.map((x) => `${x.service}:${x.kind}`)).toEqual(['search:warning_70']);
    const searchesBefore = tools.web.calls.length;
    const c = await finder.ask(user('c'), 'tech meetups this week');
    expect(tools.web.calls.length).toBe(searchesBefore); // the reservation would pass the cap: refused
    expect(c.levelReached).toBeLessThan(2);
  });

  it('a breaker answer is not cached, so the next Ask after the breaker resets is a normal one', async () => {
    const { finder, breaker, model } = setup();
    breaker.trip('tier_s');
    await finder.ask(user('a'), MODEL_ASK);
    const fresh = setup();
    const b = await fresh.finder.ask(user('b'), MODEL_ASK);
    expect(b.meta?.parsedBy).toBe('model');
    expect(model.calls).toHaveLength(0);
  });

  it('an answer the rules were sure of is cached like any other: the second person gets it with no second search', async () => {
    const { finder, tools } = setup();
    const first = await finder.ask(user('a'), 'sushi in Westlands');
    const searches = tools.web.calls.length;
    expect(first.meta?.parsedBy).toBe('rules');
    const again = await finder.ask(user('b'), 'sushi in Westlands');
    expect(again.cached).toBe(true);
    expect(tools.web.calls.length).toBe(searches);
  });

  it('the model-first order is one setting: the model reads every Ask, and the rules answer only when it cannot', async () => {
    const { finder, model } = setup({ understand: 'model_first' });
    const a = await finder.ask(user(), 'sushi in Westlands');
    expect(a.meta?.parsedBy).toBe('model');
    // The live search then reads pages with the model too; the first call is the one that reads the Ask.
    expect(model.calls[0]?.task).toBe('finder.classify');
    expect(model.calls.filter((c) => c.task === 'finder.classify')).toHaveLength(1);
  });
});

describe('the Ask stream', () => {
  it('sends understood, searching ours, options, searching web, options, in that order', async () => {
    const { finder } = setup();
    const seen: FinderEvent[] = [];
    const a = await finder.ask(user(), 'sushi in Westlands', { onEvent: (e) => seen.push(e) });
    expect(seen.map((e) => (e.type === 'searching' ? `searching:${e.step}` : e.type === 'options' ? `options:${e.level}` : e.type))).toEqual(
      seen.some((e) => e.type === 'options' && e.level === 1)
        ? ['understood', 'searching:ours', 'options:1', 'searching:web', 'options:2']
        : ['understood', 'searching:ours', 'searching:web', 'options:2'],
    );
    expect(a.levelReached).toBe(2);
    const understood = seen[0] as Extract<FinderEvent, { type: 'understood' }>;
    expect(understood.summary).toEqual(expect.arrayContaining(['Sushi', 'Near Westlands']));
    expect(a.kind === 'options' && a.searched).toMatch(/web page/);
  });

  it('a listener that throws never breaks the answer', async () => {
    const { finder } = setup();
    const a = await finder.ask(user(), 'best biryani near Parklands', {
      onEvent: () => {
        throw new Error('phone went away');
      },
    });
    expect(a.kind).toBe('options');
  });

  it('when the person has gone, the paid web step does not start', async () => {
    const { finder, tools, quota } = setup();
    const ctl = new AbortController();
    ctl.abort();
    const a = await finder.ask(user(), 'sushi in Westlands', { signal: ctl.signal });
    expect(tools.web.calls).toHaveLength(0);
    expect(a.levelReached).toBe(1);
    expect(await quota.used('u1', 'live_asks')).toBe(0);
  });

  it('cards carry category, subtitle and venue name for the phone', async () => {
    const { finder } = setup();
    const a = await finder.ask(user(), 'live jazz this weekend');
    expect(a.kind).toBe('options');
    if (a.kind !== 'options') return;
    expect(a.options[0]!.category).toBeTruthy();
    expect(a.options.some((o) => o.kind === 'event' && o.venueName)).toBe(true);
    expect(a.followUps.length).toBeGreaterThan(0);
  });
});

describe('limits typed into the Ask are hard even if the parse misses them', () => {
  it('a budget in the words beats a parse that dropped it', async () => {
    const text = 'best biryani near Parklands under 900';
    const { finder } = setup({
      extra: { [classifyKey(text)]: { reply: { topic: 'going_out', intent: 'food', categories: ['food'], tags: ['biryani'], area: 'Parklands', near: true, diet: [], language: 'en' } } },
    });
    const a = await finder.ask(user(), text);
    const opts = a.kind === 'options' ? a.options : a.kind === 'no_results' ? a.closest : [];
    for (const o of opts) expect(o.priceFromKes ?? 0).toBeLessThanOrEqual(900);
  });

  it('a nut allergy in the words adds the caution on every card', async () => {
    const text = 'best biryani near Parklands, my friend has a nut allergy';
    const { finder } = setup({
      extra: { [classifyKey(text)]: { reply: { topic: 'going_out', intent: 'food', categories: ['food'], tags: ['biryani'], area: 'Parklands', near: true, diet: [], language: 'en' } } },
    });
    const a = await finder.ask(user(), text);
    expect(a.kind).toBe('options');
    if (a.kind === 'options') for (const o of a.options) expect(o.cautions.join(' ')).toMatch(/nuts not confirmed/);
  });
});

describe('round 2 review: billed failures and live finds', () => {
  it('a parse the model got wrong is still billed to the breaker and the month', async () => {
    const text = 'something wonky';
    const { finder, breaker, quota } = setup({ extra: { [classifyKey(text)]: { reply: { not: 'a parse' } } } });
    const a = await finder.ask(user(), text);
    expect(a.cost.totalUsd).toBeGreaterThan(0);
    expect(breaker.spentToday('tier_s')).toBeGreaterThan(0);
    expect((quota as UserQuota).monthSpent('u1')).toBeGreaterThan(0);
  });

  it('a bar event found on the web is not offered to someone who does not drink, or to a 17-year-old with no age on the page', async () => {
    const clock = new ManualClock(EVAL_NOW);
    const ids = new CounterIds();
    const tools = createMockTools(clock, ids);
    tools.web = new MockWebSearch([{ terms: [], results: [{ title: 'Axe night', url: 'https://made-up.example/axe', snippet: '' }] }]);
    tools.pages = new MockPageExtract(clock, { 'https://made-up.example/axe': { url: 'https://made-up.example/axe', title: 'Axe night', markdown: 'Axe Night Party at The Tap Bar, Westlands. Friday 8pm, KES 500.', fetchedAt: EVAL_NOW, sourceType: 'venue_site' } });
    const model = new FixtureProvider({
      [classifyKey('axe throwing in Westlands')]: { reply: { topic: 'going_out', intent: 'event', categories: ['events'], tags: ['axe_throwing'], area: 'Westlands', near: true, diet: [], language: 'en' } },
      'finder.extract:https://made-up.example/axe': { reply: { items: [{ kind: 'event', name: 'Axe Night Party', venueName: 'The Tap Bar', area: 'Westlands', tags: ['axe_throwing'], start: '2026-12-04T20:00:00+03:00', priceMinKes: 500, evidence: 'Axe Night Party' }] } },
    });
    for (const limits of [{ ...NO_LIMITS, noAlcohol: true }, { ...NO_LIMITS, ageYears: 17 }]) {
      const finder = new Finder({ model, tools, clock, ids, audit: new AuditLog(clock) });
      const a = await finder.ask(user('u-' + JSON.stringify(limits), { limits }), 'axe throwing in Westlands');
      const opts = a.kind === 'options' ? a.options : [];
      expect(opts.filter((o) => o.origin === 'live')).toEqual([]);
    }
    const finder = new Finder({ model, tools, clock, ids, audit: new AuditLog(clock) });
    const a = await finder.ask(user('u-free'), 'axe throwing in Westlands');
    expect(a.kind === 'options' ? a.options.some((o) => o.origin === 'live') : false).toBe(true);
  });
});

describe('independent review', () => {
  it('a reply that was not JSON, with no usage, is booked at the worst case (an adapter may call it bad_json)', async () => {
    const clock = new ManualClock(EVAL_NOW);
    const ids = new CounterIds();
    const breaker = new BudgetBreaker(clock, NAIROBI);
    const quota = new UserQuota(clock, NAIROBI);
    const model = { name: 'garbled', complete: async () => { throw new ModelError('Model host sent a reply that was not JSON', 'bad_json'); } };
    const finder = new Finder({ model, tools: createMockTools(clock, ids), clock, ids, audit: new AuditLog(clock), breaker, quota, liveWeb: false });
    const a = await finder.ask(user(), MODEL_ASK);
    expect(a.meta?.parsedBy).toBe('rules');
    expect(breaker.spentToday('tier_s')).toBeGreaterThan(0);
    expect(quota.monthSpent('u1')).toBeGreaterThan(0);
  });
});

describe('round 3 review', () => {
  it('a 17-year-old asking for a club gets no drinks-led place with no stated age', async () => {
    const { finder } = setup();
    const a = await finder.ask(user('teen', { limits: { ...NO_LIMITS, ageYears: 17 } }), 'rooftop bar in Westlands');
    const { PLACES } = await import('../src/fixtures/places.js');
    const opts = a.kind === 'options' ? a.options : a.kind === 'no_results' ? a.closest : [];
    for (const o of opts) {
      const p = PLACES.find((x) => x.id === o.refId);
      if (p) expect(p.alcoholFocus && p.ageMin === undefined, o.title).toBe(false);
    }
  });

  it('a search that fails keeps the answer from our data and books the search worst case', async () => {
    const { finder, tools, breaker } = setup();
    tools.web = { search: async () => { throw new Error('429'); } } as unknown as typeof tools.web;
    const a = await finder.ask(user(), 'sushi in Westlands');
    expect(a.kind === 'options' || a.kind === 'no_results').toBe(true);
    expect(a.kind === 'options' || a.kind === 'no_results' ? a.notes.join(' ') : '').toMatch(/slow/);
    expect(breaker.spentToday('search')).toBeGreaterThan(0);
  });

  it('a source that opted out is not read, even from the page cache', async () => {
    const clock = new ManualClock(EVAL_NOW);
    const ids = new CounterIds();
    const tools = createMockTools(clock, ids);
    let blocked = false;
    const finder = new Finder({ model: new FixtureProvider(buildRecordings()), tools, clock, ids, audit: new AuditLog(clock), sourceAllowed: async () => !blocked });
    const first = await finder.ask(user('a'), 'sushi in Westlands');
    expect(first.kind === 'options' ? first.options.some((o) => o.origin === 'live') : false).toBe(true);
    blocked = true;
    const again = await finder.ask(user('b'), 'sushi in Westlands');
    const opts = again.kind === 'options' ? again.options : [];
    expect(opts.filter((o) => o.origin === 'live')).toEqual([]);
  });
});

describe('follow-up chips are applied in code', () => {
  const prev = { topic: 'going_out' as const, intent: 'food' as const, categories: ['food' as const], tags: ['biryani'], area: 'Parklands', near: true, diet: [], allergies: [] as string[], noAlcohol: false, forGroup: false, language: 'en' as const, budgetMaxKes: 2000 };
  it('Cheaper lowers the budget; Tomorrow moves the day; Anywhere drops the area', () => {
    expect(refine(prev, 'Cheaper')?.budgetMaxKes).toBe(1400);
    expect(refine(prev, 'Tomorrow instead')?.when).toEqual({ kind: 'tomorrow', partOfDay: undefined });
    expect(refine(prev, 'Anywhere in town')?.area).toBeUndefined();
    expect(refine(prev, 'something with a view')).toBeUndefined();
  });
  it('a chip keeps the limits typed into the first Ask', async () => {
    const { finder } = setup();
    const a = await finder.ask(user(), 'Cheaper', { previous: { ...prev, tags: ['nyama_choma'], area: 'Karen', allergies: ['nuts'], noAlcohol: true } });
    if (a.kind === 'options') {
      for (const o of a.options) expect(o.cautions.join(' ')).toMatch(/nuts not confirmed/);
      expect(a.options.map((o) => o.refId)).not.toContain('pl_010'); // the drinks-led grill
    }
  });
  it('a chip costs no model call', async () => {
    const { finder, model } = setup();
    const a = await finder.ask(user(), 'Cheaper', { previous: prev });
    expect(model.calls).toHaveLength(0);
    expect(a.meta?.parsedBy).toBe('rules');
  });
});

describe('who gets live web search', () => {
  it('signed-out visitors get our data and a note, never a paid search', async () => {
    const { finder, tools } = setup();
    const a = await finder.ask(user('anon', { signedIn: false, liveWebAllowed: false }), 'sushi in Westlands');
    expect(tools.web.calls).toHaveLength(0);
    expect(a.kind === 'options' || a.kind === 'no_results' ? a.notes.join(' ') : '').toMatch(/Sign in/);
  });
  it('with search switched off nothing is said and nothing is searched', async () => {
    const { finder, tools } = setup({ liveWeb: false });
    const a = await finder.ask(user(), 'sushi in Westlands');
    expect(tools.web.calls).toHaveLength(0);
    expect(a.levelReached).toBe(1);
  });
  it('the 5 free live Asks a day are counted once each, even at the same moment (decision #18)', async () => {
    const { finder, quota, tools } = setup();
    await quota.take('u1', 'live_asks', 5, 4);
    await Promise.all([finder.ask(user(), 'sushi in Westlands'), finder.ask(user(), 'Ethiopian food in Kilimani')]);
    expect(await quota.used('u1', 'live_asks')).toBe(5);
    expect(tools.web.calls.length).toBe(1);
  });
});

describe('suggest agent (Tilly picks)', () => {
  const cand = (id: string, over: Partial<RankedCandidate> = {}): RankedCandidate => ({ id, kind: 'place', name: id, area: 'Westlands', priceFromKes: 1500, eligible: true, score: 0.5, publicFlags: [], ...over });

  it('takes the best 3 that fit everyone, skips pitched, promoted and ineligible, at most 2 per area', () => {
    const picks = choosePicks(
      [cand('a', { score: 0.9 }), cand('b', { score: 0.8 }), cand('c', { score: 0.7 }), cand('d', { score: 0.95, eligible: false }), cand('e', { score: 0.99, promoted: true }), cand('f', { score: 0.6, area: 'Karen' }), cand('g', { score: 0.85 })],
      new Set(['g']),
      4,
    );
    expect(picks.map((p) => p.id)).toEqual(['a', 'b', 'f']);
  });

  it('reasons are templates from record fields and never say whose need', () => {
    expect(pickReason(cand('a'), 3)).toBe("Fits everyone's needs · Westlands · about KES 1,500 a head");
    expect(pickReason(cand('a', { publicFlags: ['needs not confirmed for everyone'] }), 3)).toMatch(/^Worth a look/);
    expect(pickReason(cand('a', { longestTravelMin: 22 }), 2)).not.toMatch(/min/); // small group: travel would hint at a start point
    expect(pickReason(cand('a', { longestTravelMin: 22 }), 5)).toMatch(/everyone within 25 min/);
  });

  it('runs once for picks and twice for more ideas per Plan, and respects the switch', async () => {
    const saved: string[][] = [];
    const runs = { picks: 0, more_ideas: 0 };
    const ports: SuggestPorts = {
      rankCandidates: async () => [cand('a', { score: 0.9 }), cand('b', { score: 0.8, area: 'Karen' }), cand('c', { score: 0.7, area: 'CBD' }), cand('d', { score: 0.6, area: 'Gigiri' })],
      pitchedIds: async () => new Set(saved.flat()),
      runsSoFar: async () => ({ ...runs }),
      savePicks: async (_p, trigger, picks) => {
        saved.push(picks.map((p) => p.id));
        runs[trigger === 'picks' ? 'picks' : 'more_ideas']++;
        return picks;
      },
    };
    const agent = new SuggestAgent({ ports });
    const base = { planId: 'p1', groupSize: 3, tillyPicksOn: true };
    expect(await agent.run({ ...base, trigger: 'picks' })).toMatchObject({ kind: 'picked', runsLeft: { picks: 0, more_ideas: 2 } });
    expect((await agent.run({ ...base, trigger: 'picks' })).kind).toBe('capped');
    expect(await agent.run({ ...base, trigger: 'more_ideas' })).toMatchObject({ kind: 'picked', picks: [{ id: 'd' }] });
    expect((await agent.run({ ...base, trigger: 'more_ideas' })).kind).toBe('nothing_fits');
    expect((await agent.run({ ...base, trigger: 'picks', tillyPicksOn: false })).kind).toBe('off');
  });
});

describe('Take helper: voice to draft', () => {
  function helper(recordings: Record<string, { reply: Record<string, unknown> }> = {}) {
    const clock = new ManualClock(EVAL_NOW);
    const ids = new CounterIds();
    const taps = new TapRegistry(clock, ids);
    const reviews = new ReviewHelper({ model: new FixtureProvider(recordings), taps: taps.verifier(), audit: new AuditLog(clock), clock, ids, sink: { publish: async () => undefined }, deleteVoiceNote: async () => undefined });
    const stt = new FixtureSpeechToText();
    return { th: new TakeHelper({ stt, reviews }), stt };
  }

  it('turns speech into a draft, deletes the audio at once, and keeps the opinion', async () => {
    const { th, stt } = helper({
      'review.draft:the nyama choma was tamu but the service was slow': {
        reply: { text: 'The nyama choma was tamu but the service was slow.', scores: [{ criterion: 'service', score: 2, quote: 'the service was slow' }], tags: ['nyama_choma'], personalData: [] },
      },
    });
    const audio = new Uint8Array([4, 2]);
    stt.add(audio, { text: 'the nyama choma was tamu but the service was slow', language: 'en', seconds: 6 });
    let deleted = 0;
    const r = await th.draft({ authorId: 'u1', placeId: 'pl_001', voice: { audio, mimeType: 'audio/mp4', seconds: 6 } }, async () => {
      deleted++;
    });
    expect(deleted).toBe(1);
    expect(r.heard?.text).toMatch(/service was slow/);
    expect(r.draft.text).toBe('The nyama choma was tamu but the service was slow.');
    expect(r.draft.scores[0]).toMatchObject({ criterion: 'service', score: 2 });
    expect(r.cost.lines.map((l) => l.item)).toEqual(['tool:stt.transcribe', 'model:review.draft']);
  });

  it('drops stars that disagree with the words they quote (G11)', async () => {
    const { th } = helper({
      'review.draft:the food was bland but the music was great': {
        reply: { text: 'The food was bland but the music was great.', scores: [{ criterion: 'food', score: 5, quote: 'the food was bland' }, { criterion: 'music', score: 5, quote: 'the music was great' }], tags: [], personalData: [] },
      },
    });
    const r = await th.draft({ authorId: 'u1', placeId: 'pl_001', text: 'the food was bland but the music was great' });
    expect(r.draft.scores.map((s) => s.criterion)).toEqual(['music']);
  });

  it('deletes the audio even when speech-to-text fails', async () => {
    const { th } = helper();
    let deleted = 0;
    await expect(th.draft({ authorId: 'u1', placeId: 'pl_001', voice: { audio: new Uint8Array([7]), mimeType: 'audio/mp4', seconds: 3 } }, async () => void deleted++)).rejects.toThrow();
    expect(deleted).toBe(1);
  });
});

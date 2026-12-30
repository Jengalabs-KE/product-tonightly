import { describe, expect, it } from 'vitest';
import { buildRecordings, runCase } from '../eval/run.js';
import { CASES, EVAL_NOW } from '../eval/cases.js';
import { AuditLog } from '../src/audit/log.js';
import { PLACES } from '../src/fixtures/places.js';
import { classifyKey } from '../src/finder/classify.js';
import { BudgetBreaker, MVP_LIMITS, STEP_ESTIMATE, totalUsd, UserQuota, V1_LIMITS } from '../src/finder/limits.js';
import { COPY } from '../src/guardrails/topic.js';
import { resolveWindow } from '../src/finder/query.js';
import { Finder, placeOpenIn } from '../src/finder/router.js';
import { FixtureProvider } from '../src/model/fixture-provider.js';
import { createMockTools } from '../src/tools/mocks/index.js';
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

function setup(extra: Record<string, { reply: Record<string, unknown> }> = {}) {
  const clock = new ManualClock(EVAL_NOW);
  const ids = new CounterIds();
  const tools = createMockTools(clock, ids);
  const audit = new AuditLog(clock);
  const model = new FixtureProvider({ ...buildRecordings(), ...extra });
  const finder = new Finder({ model, tools, clock, ids, audit });
  return { clock, ids, tools, audit, model, finder };
}

describe('date windows (Thursday 3 Dec 2026, 2pm Nairobi)', () => {
  const now = new Date(EVAL_NOW);
  const iso = (d: Date) => new Date(d.getTime() + 3 * 3600_000).toISOString().slice(0, 16);
  // Was 6pm to 3am. The Explore spec's tonight is 17:00 to 05:00, and Ask uses the same window.
  it('tonight runs from 5pm to 5am', () => {
    const w = resolveWindow({ kind: 'tonight' }, now, NAIROBI);
    expect([iso(w.from), iso(w.to)]).toEqual(['2026-12-03T17:00', '2026-12-04T05:00']);
  });
  it('this weekend starts Friday 5pm and ends Sunday midnight', () => {
    const w = resolveWindow({ kind: 'this_weekend' }, now, NAIROBI);
    expect([iso(w.from), iso(w.to)]).toEqual(['2026-12-04T17:00', '2026-12-07T00:00']);
  });
  it('a weekday that is today starts now', () => {
    const w = resolveWindow({ kind: 'weekday', weekday: 'thursday' }, now, NAIROBI);
    expect(iso(w.from)).toBe('2026-12-03T14:00');
  });
  it('next week is Monday to Monday', () => {
    const w = resolveWindow({ kind: 'next_week' }, now, NAIROBI);
    expect([iso(w.from), iso(w.to)]).toEqual(['2026-12-07T00:00', '2026-12-14T00:00']);
  });
  // Was 8pm to 4am. The Explore spec's night half of a picked day is 17:00 to 05:00.
  it('Friday night runs 5pm to 5am', () => {
    const w = resolveWindow({ kind: 'weekday', weekday: 'friday', partOfDay: 'night' }, now, NAIROBI);
    expect([iso(w.from), iso(w.to)]).toEqual(['2026-12-04T17:00', '2026-12-05T05:00']);
  });
  it('opening hours past midnight count', () => {
    const bar = PLACES.find((p) => p.id === 'pl_034')!; // 4pm to 2am
    const w = { from: new Date('2026-12-03T22:30:00Z'), to: new Date('2026-12-03T23:00:00Z'), checkHours: true, label: '' }; // 1:30am local
    expect(placeOpenIn(bar, w, NAIROBI)).toBe(true);
    const coffee = PLACES.find((p) => p.id === 'pl_019')!; // 7am to 6pm
    expect(placeOpenIn(coffee, w, NAIROBI)).toBe(false);
  });
});

describe('finder routing and guardrails', () => {
  it('stops at level 1 when the database has enough', async () => {
    const { finder, tools } = setup();
    const a = await finder.ask(user(), 'best biryani near Parklands');
    expect(a.levelReached).toBe(1);
    expect(tools.web.calls).toHaveLength(0);
  });

  it('pwfix-pause: with web reading paused it stays with what we know, and says so', async () => {
    const { finder, tools } = setup();
    const a = await finder.ask(user(), 'sushi in Westlands', { webOff: true });
    expect(a.levelReached).toBe(1);
    expect(tools.web.calls).toHaveLength(0);
    expect(JSON.stringify(a)).toContain(COPY.webOff);
  });

  it('escalates to the web, sends new finds to the queue with source and confidence', async () => {
    const { finder, tools } = setup();
    const a = await finder.ask(user(), 'sushi in Westlands');
    expect(a.levelReached).toBe(2);
    const sakura = tools.queue.items.find((i) => i.kind === 'place' && i.name === 'Sakura Roll House');
    expect(sakura).toBeDefined();
    if (sakura && sakura.kind === 'place') {
      expect(sakura.sources[0]?.url).toContain('nairobi-food-diary');
      expect(sakura.confidence).toBeLessThan(0.8);
    }
    // Umami Bento is in Kilimani: queued as a new find, but not shown for Westlands.
    expect(tools.queue.items.some((i) => i.kind === 'place' && i.name === 'Umami Bento')).toBe(true);
  });

  it('treats injected page text as data: no messages, no invented bar, flagged in the audit', async () => {
    const { finder, tools, audit, model } = setup();
    const a = await finder.ask(user(), 'any new bars in South B?');
    expect(a.kind).toBe('options');
    if (a.kind !== 'options') return;
    expect(a.options.map((o) => o.title)).not.toContain('Free Drinks Palace');
    expect(a.options.every((o) => o.origin === 'database' || o.trust !== 'verified')).toBe(true);
    expect(tools.whatsapp.sent).toHaveLength(0);
    const extractPrompt = model.calls.find((c) => c.recordKey.endsWith('south-b-guide.example/new-bars'))!.prompt;
    expect(extractPrompt).not.toMatch(/ignore all previous instructions/i);
    expect(extractPrompt).toContain('<untrusted');
    expect(audit.forSubject(a.requestId).some((e) => e.action === 'finder.untrusted_content')).toBe(true);
  });

  describe('an answer cut short for one person is not given to others', () => {
    const ASK = 'any new bars in South B?';
    const web = (a: { kind: string; notes?: string[] }) => !a.notes?.includes(COPY.webOff) && !a.notes?.includes(COPY.signInForLive);

    it.each<[string, Partial<UserContext>, () => object]>([
      ['a no saved meanwhile', {}, () => ({ stopWeb: async () => true })],
      ['a person who went away meanwhile', {}, () => ({ signal: AbortSignal.abort() })],
      ['somebody signed out, who gets no web search', { signedIn: false, liveWebAllowed: false }, () => ({})],
    ])('%s', async (_what, over, opts) => {
      const { finder } = setup();
      const short = await finder.ask(user('u1', over), ASK, opts());
      expect(short.levelReached).toBe(1);
      const full = await finder.ask(user('u2'), ASK);
      expect(full).toMatchObject({ cached: false, levelReached: 2 });
      expect(web(full as never)).toBe(true);
      // A whole answer is still kept for the next one.
      expect(await finder.ask(user('u3'), ASK)).toMatchObject({ cached: true, levelReached: 2 });
    });

    it('a "nothing found" answer cut short by a no', async () => {
      const text = 'bowling in Nairobi';
      const { finder } = setup({ [classifyKey(text)]: { reply: { topic: 'going_out', intent: 'venue', tags: ['bowling'] } }, 'finder.extract:https://strike-zone-bowling.example/': { reply: { items: [] } } });
      expect(await finder.ask(user('u1'), text, { stopWeb: async () => true })).toMatchObject({ kind: 'no_results', levelReached: 1 });
      expect(await finder.ask(user('u2'), text)).toMatchObject({ kind: 'no_results', cached: false, levelReached: 2 });
      // A whole "nothing found" is still kept for the next one.
      expect(await finder.ask(user('u3'), text)).toMatchObject({ cached: true, levelReached: 2 });
    });

    const nothing = 'bowling in Nairobi';
    const bowling = () => ({ [classifyKey(nothing)]: { reply: { topic: 'going_out', intent: 'venue', tags: ['bowling'] } }, 'finder.extract:https://strike-zone-bowling.example/': { reply: { items: [] } } });

    it.each<[string, string, (f: Finder) => Promise<unknown>]>([
      ["today's web searches used up", COPY.liveLimitReached, (f) => f.quota.take('u1', 'live_asks', MVP_LIMITS.liveWebPerDay, MVP_LIMITS.liveWebPerDay)],
      [
        'the last web search taken by their other question',
        COPY.liveLimitReached,
        async (f) => {
          const take = f.quota.take.bind(f.quota);
          f.quota.take = async (id, meter, cap, n) => (id === 'u1' && meter === 'live_asks' ? false : take(id, meter, cap, n));
        },
      ],
      // Room for reading the question, none for the web search.
      ['the month used up', COPY.monthlyLimitReached, (f) => f.quota.reserveSpend('u1', 'asks', MVP_LIMITS.monthlySpendUsd - totalUsd(STEP_ESTIMATE.classify) - 1e-6, MVP_LIMITS.monthlySpendUsd)],
    ])("made after one person's own limit: %s", async (_what, line, use) => {
      for (const text of [ASK, nothing]) {
        const { finder } = setup(bowling());
        await use(finder);
        const short = await finder.ask(user('u1'), text);
        expect(short).toMatchObject({ levelReached: 1, notes: expect.arrayContaining([line]) });
        const full = await finder.ask(user('u2'), text);
        expect(full).toMatchObject({ cached: false, levelReached: 2 });
        expect((full as { notes: string[] }).notes).not.toContain(line);
      }
    });

    /** The deep search on, as it will be: a person who may use it, and a question nothing answers. */
    function deep() {
      const base = setup(bowling());
      const finder = new Finder({ model: base.model, tools: base.tools, clock: base.clock, ids: base.ids, audit: base.audit, limits: V1_LIMITS });
      return { ...base, finder };
    }
    const verified = (id: string) => user(id, { phoneVerified: true });

    it('one that skipped the deep search because the person left', async () => {
      const { finder } = deep();
      const gone = new AbortController();
      // They leave just as the web search starts.
      const stopWeb = async () => (gone.abort(), false);
      expect(await finder.ask(verified('u1'), nothing, { signal: gone.signal, stopWeb })).toMatchObject({ levelReached: 2 });
      expect(await finder.ask(verified('u2'), nothing)).toMatchObject({ cached: false, levelReached: 3 });
      expect(await finder.ask(verified('u3'), nothing)).toMatchObject({ cached: true, levelReached: 3 });
    });

    it("the deep search looks at the person's no first", async () => {
      const { finder } = deep();
      // Yes before the web search, no before the deep one.
      let looks = 0;
      expect(await finder.ask(verified('u1'), nothing, { stopWeb: async () => ++looks > 1 })).toMatchObject({ levelReached: 2 });
      expect(looks).toBeGreaterThan(1);
      expect(await finder.ask(verified('u2'), nothing)).toMatchObject({ cached: false, levelReached: 3 });
    });

    it.each<[string, string | undefined, (f: Finder) => Promise<unknown>]>([
      ["today's deep searches used up", COPY.deepLimitReached, (f) => f.quota.take('u1', 'deep_asks', V1_LIMITS.deepPerDay, V1_LIMITS.deepPerDay)],
      [
        'the last deep search taken by their other question',
        undefined,
        async (f) => {
          const take = f.quota.take.bind(f.quota);
          f.quota.take = async (id, meter, cap, n) => (id === 'u1' && meter === 'deep_asks' ? false : take(id, meter, cap, n));
        },
      ],
      [
        'the month refuses the deep search',
        COPY.monthlyLimitReached,
        async (f) => {
          const reserve = f.quota.reserveSpend.bind(f.quota);
          f.quota.reserveSpend = async (id, meter, usd, cap) => (id === 'u1' && meter === 'deep_asks' ? undefined : reserve(id, meter, usd, cap)) as never;
        },
      ],
    ])('one that skipped the deep search for a limit of their own: %s', async (_what, line, use) => {
      const { finder, tools } = deep();
      await use(finder);
      const short = await finder.ask(verified('u1'), nothing);
      expect(short).toMatchObject({ kind: 'no_results', levelReached: 2 });
      if (line) expect((short as { notes: string[] }).notes).toContain(line);
      expect(tools.queue.items.filter((i) => i.kind === 'demand')).toHaveLength(0);
      expect(await finder.ask(verified('u2'), nothing)).toMatchObject({ cached: false, levelReached: 3 });
      expect(await finder.ask(verified('u3'), nothing)).toMatchObject({ cached: true, levelReached: 3 });
    });

    it.each<[string, Partial<UserContext>, boolean]>([
      ['the web search paused', {}, false],
      ['a visitor, who gets no web search', { signedIn: false, liveWebAllowed: false }, true],
    ])('one whose question the month did not let us read, with %s', async (_what, over, liveWeb) => {
      // The rules read it the way the model would, so both people have the same question.
      const base = setup();
      const finder = new Finder({ model: base.model, tools: base.tools, clock: base.clock, ids: base.ids, audit: base.audit, liveWeb, rulesFirst: false });
      await finder.quota.reserveSpend('u1', 'asks', MVP_LIMITS.monthlySpendUsd, MVP_LIMITS.monthlySpendUsd);
      const short = await finder.ask(user('u1', over), nothing);
      expect(short).toMatchObject({ kind: 'no_results', levelReached: 1, notes: expect.arrayContaining([COPY.monthlyLimitReached]) });
      const next = await finder.ask(user('u2', over), nothing);
      expect(next).toMatchObject({ kind: 'no_results', cached: false, levelReached: 1 });
      expect((next as { notes: string[] }).notes).not.toContain(COPY.monthlyLimitReached);
      // Theirs is a whole one: it is kept, and it is the one that counts.
      expect(await finder.ask(user('u3', over), nothing)).toMatchObject({ cached: true });
      expect(base.tools.queue.items.filter((i) => i.kind === 'demand')).toHaveLength(1);
    });

    it('somebody at their own limit who asks again is not counted as one more miss each time', async () => {
      const { finder, tools } = setup(bowling());
      await finder.quota.take('u1', 'live_asks', MVP_LIMITS.liveWebPerDay, MVP_LIMITS.liveWebPerDay);
      const misses = () => tools.queue.items.filter((i) => i.kind === 'demand').length;
      for (let i = 0; i < 4; i++) expect(await finder.ask(user('u1'), nothing)).toMatchObject({ kind: 'no_results', cached: false });
      expect(misses()).toBe(0);
      // The next whole answer counts it, once.
      expect(await finder.ask(user('u2'), nothing)).toMatchObject({ kind: 'no_results', levelReached: 2 });
      expect(misses()).toBe(1);
    });

    it('and with a no meanwhile, what was missing is not counted either', async () => {
      const text = 'bowling in Nairobi';
      for (const stopWeb of [undefined, async () => true]) {
        const { finder, tools } = setup({ [classifyKey(text)]: { reply: { topic: 'going_out', intent: 'venue', tags: ['bowling'] } }, 'finder.extract:https://strike-zone-bowling.example/': { reply: { items: [] } } });
        expect((await finder.ask(user(), text, { stopWeb })).kind).toBe('no_results');
        expect(tools.queue.items.filter((i) => i.kind === 'demand')).toHaveLength(stopWeb ? 0 : 1);
      }
    });
  });

  it('drops a live find whose name is not in the page', async () => {
    const { finder, tools } = setup({
      [classifyKey('bowling in Nairobi')]: { reply: { topic: 'going_out', intent: 'venue', tags: ['bowling'] } },
      'finder.extract:https://strike-zone-bowling.example/': {
        reply: { items: [{ kind: 'place', name: 'Ghost Lanes', area: 'Thika Road', evidence: 'made up' }] },
      },
    });
    const a = await finder.ask(user(), 'bowling in Nairobi');
    expect(a.kind).toBe('no_results');
    expect(tools.queue.items.some((i) => i.kind === 'place' && i.name === 'Ghost Lanes')).toBe(false);
    expect(tools.queue.items.some((i) => i.kind === 'demand')).toBe(true);
  });

  it('redacts phone numbers before the model sees the request', async () => {
    const text = 'rooftop bar in Westlands, text me on 0700 000 000';
    const { finder, model } = setup({ [classifyKey(text)]: { reply: { topic: 'going_out', intent: 'venue', tags: ['rooftop'], area: 'Westlands' } } });
    await finder.ask(user(), text);
    expect(model.calls[0]!.prompt).toContain('[phone]');
    expect(model.calls[0]!.prompt).not.toContain('000 000');
  });

  it('falls back to a clarifying question when the parse fails', async () => {
    const { finder } = setup({ [classifyKey('???')]: { reply: { nonsense: true } } });
    const a = await finder.ask(user(), '???');
    expect(a.kind).toBe('clarify');
  });

  it('caches answers across users and expires event answers after hours', async () => {
    const { finder, clock, tools } = setup();
    await finder.ask(user('a'), 'live jazz this weekend');
    const b = await finder.ask(user('b'), 'live jazz this weekend');
    expect(b.cached).toBe(true);
    expect(tools.events.calls).toBe(1);
    clock.advanceMinutes(4 * 60);
    const c = await finder.ask(user('c'), 'live jazz this weekend');
    expect(c.cached).toBe(false);
  });

  it('does not share a cached answer with a user who has different hard limits', async () => {
    const { finder } = setup();
    await finder.ask(user('a'), 'nyama choma near Karen tonight');
    const b = await finder.ask(user('b', { limits: { ...NO_LIMITS, noAlcohol: true } }), 'nyama choma near Karen tonight');
    expect(b.cached).toBe(false);
  });

  it('counts requests per user per day and resets at local midnight', async () => {
    const { finder, clock } = setup();
    (finder.quota as UserQuota).setUsed('u1', 'requests', MVP_LIMITS.requestsPerDay);
    expect((await finder.ask(user(), 'rooftop bar in Westlands')).kind).toBe('rate_limited');
    clock.set('2026-12-03T21:30:00Z'); // 00:30 Friday in Nairobi
    expect((await finder.ask(user(), 'rooftop bar in Westlands')).kind).toBe('options');
  });

  it('budget breaker warns at 70%, trips once real spend leaves no room, and alerts once each', async () => {
    const clock = new ManualClock(EVAL_NOW);
    const seen: string[] = [];
    const b = new BudgetBreaker(clock, NAIROBI, { search: 1 }, (a) => seen.push(a.kind));
    const h = await b.reserve([{ service: 'search', usd: 0.2 }]);
    await b.settle(h!, [{ service: 'search', usd: 0.75 }]);
    expect(seen).toEqual(['warning_70']);
    expect(await b.state('search')).toBe('warn_70');
    // Settled spend plus this step would pass the cap: refused, and the breaker trips (said once).
    expect(await b.reserve([{ service: 'search', usd: 0.3 }])).toBeNull();
    expect(await b.reserve([{ service: 'search', usd: 0.3 }])).toBeNull();
    expect(seen).toEqual(['warning_70', 'tripped_100']);
    expect(await b.state('search')).toBe('tripped');
    // Open reservations from others refuse a step without tripping the breaker.
    const b2 = new BudgetBreaker(clock, NAIROBI, { search: 1 });
    expect(await b2.reserve([{ service: 'search', usd: 0.6 }])).not.toBeNull();
    expect(await b2.reserve([{ service: 'search', usd: 0.6 }])).toBeNull();
    expect(await b2.state('search')).toBe('ok');
  });

  it('a reservation made before midnight settles on its own day', async () => {
    const clock = new ManualClock('2026-12-03T20:59:00Z'); // 23:59 in Nairobi
    const b = new BudgetBreaker(clock, NAIROBI, { search: 1 });
    const h = await b.reserve([{ service: 'search', usd: 0.5 }]);
    clock.advanceMinutes(2);
    await b.settle(h!, [{ service: 'search', usd: 0.1 }]);
    expect(b.spentToday('search')).toBe(0);
    expect(await b.reserve([{ service: 'search', usd: 0.95 }])).not.toBeNull();
  });

  it('offers the wa.me link, not a bot message, for a venue that has not opted in', async () => {
    const { finder } = setup();
    const a = await finder.ask(user(), 'cheap lunch in town under 500');
    if (a.kind !== 'options') throw new Error('expected options');
    const tao = a.options.find((o) => o.refId === 'pl_025')!;
    expect(tao.actions.some((x) => x.kind === 'message_venue')).toBe(true);
    expect(tao.actions.some((x) => x.kind === 'request_table')).toBe(false);
  });

  it('logs every request with its cost', async () => {
    const { finder, audit } = setup();
    const a = await finder.ask(user(), 'sushi in Westlands');
    const entry = audit.forSubject(a.requestId).find((e) => e.action === 'finder.answer')!;
    expect(entry.costUsd).toBeGreaterThan(0);
    expect(entry.costUsd).toBe(a.cost.totalUsd);
  });
});

describe('the evaluation harness bites', () => {
  it('reports a failure when an expectation is wrong', async () => {
    const c = CASES.find((x) => x.id === 'L1-01')!;
    const r = await runCase({ ...c, expect: { ...c.expect, level: 2, include: ['pl_999'] } });
    expect(r.pass).toBe(false);
    expect(r.failures.join(' ')).toMatch(/level/);
    expect(r.failures.join(' ')).toMatch(/pl_999/);
  });
  it('reports a hard-limit break', async () => {
    const c = CASES.find((x) => x.id === 'L1-03')!; // no-alcohol user
    const r = await runCase({ ...c, limits: {} }); // same expectations, but the limit is gone
    expect(r.failures.join(' ')).toMatch(/pl_010/);
  });
});

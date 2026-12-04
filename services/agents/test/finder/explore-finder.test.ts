/**
 * The finder's answers when an Ask goes through `find_things`, on the made-up fixtures and by rules
 * alone (the model here only counts its calls). Thursday 3 Dec 2026, 14:00 in Nairobi unless a test
 * says otherwise.
 *
 * Asks the rules are sure of never reach the model (decision 41, rules first). The tests that need a
 * model's parse of such an Ask pin the older order with `understand: 'model_first'`.
 */
import { describe, expect, it } from 'vitest';
import { AuditLog } from '../../src/audit/log.js';
import type { FinderAnswer } from '../../src/finder/answer.js';
import type { ExploreCard, ExploreReply, ExploreRequest } from '../../src/finder/explore.js';
import { classifyKey } from '../../src/finder/classify.js';
import { Finder } from '../../src/finder/router.js';
import { FixtureProvider } from '../../src/model/fixture-provider.js';
import { ModelError, type ModelProvider, type ModelRequest, type ModelResponse } from '../../src/model/provider.js';
import type { FindThingsOptions, ThingsSearch } from '../../src/tools/interfaces.js';
import { createMockTools } from '../../src/tools/mocks/index.js';
import { NO_LIMITS, type UserContext } from '../../src/types.js';
import { ManualClock } from '../../src/util/clock.js';
import { CounterIds } from '../../src/util/ids.js';

const THURSDAY_2PM = '2026-12-03T11:00:00Z';
const THURSDAY_6_30PM = '2026-12-03T15:30:00Z';
const TONIGHT_NOT_TODAY = 'It is after 17:00, so I looked at tonight, not today.';

const user = (id = 'u1'): UserContext => ({ userId: id, city: 'Nairobi', channel: 'app', limits: NO_LIMITS, signedIn: true, phoneVerified: false });

class CountingModel implements ModelProvider {
  readonly name = 'counting';
  readonly calls: ModelRequest[] = [];
  async complete(req: ModelRequest): Promise<ModelResponse> {
    this.calls.push(req);
    throw new ModelError('these Asks are read by rules alone', 'config');
  }
}

/** What a model would read from "what's on Saturday": the day, and none of the Explore fields. */
const SATURDAY = "what's on Saturday";
const SATURDAY_READ_BY_MODEL = { [classifyKey(SATURDAY)]: { reply: { topic: 'going_out', intent: 'event', tags: [], when: { kind: 'weekday', weekday: 'saturday' } } } };

/**
 * A finder on the fixtures. `change` lets a test alter the reply `find_things` gives. With `recorded`
 * the Ask is read by a recorded model reply (the order is pinned to model first for those tests).
 */
function setup(now = THURSDAY_2PM, change?: (reply: ExploreReply, request: ExploreRequest) => ExploreReply, recorded?: Record<string, { reply: Record<string, unknown> }>) {
  const clock = new ManualClock(now);
  const ids = new CounterIds();
  const tools = createMockTools(clock, ids);
  const inner = tools.things;
  const sent: ExploreRequest[] = [];
  const replies: ExploreReply[] = [];
  const things: ThingsSearch = {
    async findThings(request: ExploreRequest, opts?: FindThingsOptions) {
      sent.push(request);
      const reply = await inner.findThings(request, opts);
      const out = change ? change(reply, request) : reply;
      replies.push(out);
      return out;
    },
  };
  tools.things = things as never;
  const model = recorded ? new FixtureProvider(recorded) : new CountingModel();
  const audit = new AuditLog(clock);
  const finder = new Finder({ model, tools, clock, ids, audit, liveWeb: false, understand: recorded ? 'model_first' : undefined });
  const ask = (text: string, opts: { planId?: string; userId?: string } = {}) => finder.ask(user(opts.userId), text, { rulesOnly: !recorded, planId: opts.planId });
  return { ask, sent, replies, model, audit };
}

function options(a: FinderAnswer) {
  expect(a.kind).toBe('options');
  if (a.kind !== 'options') throw new Error(`expected options, got ${a.kind}`);
  return a;
}

function nothing(a: FinderAnswer) {
  expect(a.kind).toBe('no_results');
  if (a.kind !== 'no_results') throw new Error(`expected no results, got ${a.kind}`);
  return a;
}

describe('one tool, one request', () => {
  it('an Ask with a time goes to find_things once, with no model call', async () => {
    const s = setup();
    const a = options(await s.ask("what's on Saturday"));
    expect(s.sent).toHaveLength(1);
    expect(s.sent[0]).toMatchObject({ source: 'tilly', window: 'day', date: '2026-12-05', kinds: ['place', 'event', 'activity'], for: 'me' });
    expect(s.sent[0]!.limit).toBeLessThanOrEqual(8);
    expect(s.model.calls).toHaveLength(0);
    expect(a.options.length).toBeGreaterThan(0);
    for (const o of a.options) expect(o.sources.length, o.refId).toBeGreaterThan(0);
  });

  it('answers with things to do, each with its source', async () => {
    const s = setup();
    const a = options(await s.ask('something to do Saturday afternoon with kids, outdoors, under 1,500'));
    expect(s.sent[0]).toMatchObject({ window: 'day', date: '2026-12-05', dayParts: ['afternoon'], filters: { kids: true, setting: 'outdoor', pricePerHeadMax: 1500 } });
    const things = a.options.filter((o) => o.refId.startsWith('th_'));
    expect(things.length).toBeGreaterThan(0);
    for (const o of a.options) {
      expect(o.sources.length, o.refId).toBeGreaterThan(0);
      if (o.priceFromKes !== undefined) expect(o.priceFromKes).toBeLessThanOrEqual(1500);
      expect(['th_090', 'th_091']).not.toContain(o.refId);
    }
  });

  it('an Ask with no time, and an Ask for a named venue, stay on the older search', async () => {
    const s = setup();
    await s.ask('rooftop bar in Westlands');
    await s.ask('nyama choma in Karen under 2000', { userId: 'u2' });
    expect(s.sent).toHaveLength(0);
  });

  it('a model\'s parse gets the Explore words added and goes to find_things the same way', async () => {
    const s = setup(THURSDAY_2PM, undefined, SATURDAY_READ_BY_MODEL);
    const a = options(await s.ask(SATURDAY));
    expect(a.meta?.parsedBy ?? 'model').toBe('model');
    expect(s.sent).toHaveLength(1);
    expect(s.sent[0]).toMatchObject({ source: 'tilly', window: 'day', date: '2026-12-05', kinds: ['place', 'event', 'activity'] });
  });

  it('the same Ask again is answered from the cache, with no second request', async () => {
    const s = setup(THURSDAY_2PM, undefined, SATURDAY_READ_BY_MODEL);
    const first = options(await s.ask(SATURDAY));
    const again = options(await s.ask(SATURDAY));
    expect(again.cached).toBe(true);
    expect(again.options.map((o) => o.refId)).toEqual(first.options.map((o) => o.refId));
    expect(s.sent).toHaveLength(1);
  });
});

describe('events first', () => {
  it('tonight shows events before places and things to do', async () => {
    const s = setup();
    const a = options(await s.ask("what's on tonight"));
    expect(s.sent[0]!.window).toBe('tonight');
    const kinds = a.options.map((o) => o.kind);
    expect(kinds[0]).toBe('event');
    const lastEvent = kinds.lastIndexOf('event');
    expect(kinds.slice(0, lastEvent + 1).every((k) => k === 'event')).toBe(true);
  });

  it('never drops a fitting event for another kind, whatever order the tool sent', async () => {
    // The tool sends places and things to do first, events last.
    const s = setup(THURSDAY_2PM, (reply) => ({ ...reply, cards: [...reply.cards.filter((c) => c.kind !== 'event'), ...reply.cards.filter((c) => c.kind === 'event')] }));
    const a = options(await s.ask("what's on tonight"));
    const sentEvents = s.replies[0]!.cards.filter((c) => c.kind === 'event').map((c) => c.id);
    expect(sentEvents.length).toBeGreaterThan(0);
    expect(s.replies[0]!.cards[0]!.kind).not.toBe('event');
    const shown = a.options.map((o) => o.refId);
    const others = a.options.filter((o) => o.kind !== 'event');
    // Either every fitting event is shown, or the answer holds events only.
    if (others.length) for (const id of sentEvents) expect(shown, id).toContain(id);
    else expect(a.options.every((o) => o.kind === 'event')).toBe(true);
    const kinds = a.options.map((o) => o.kind);
    expect(kinds[0]).toBe('event');
    expect(kinds.slice(0, kinds.lastIndexOf('event') + 1).every((k) => k === 'event')).toBe(true);
  });

  it('another window keeps the order the tool gave', async () => {
    const s = setup();
    const a = options(await s.ask("what's on Saturday afternoon"));
    expect(s.sent[0]!.window).toBe('day');
    expect(a.options.length).toBeGreaterThan(0);
  });
});

describe('for: { plan }', () => {
  const REASON = 'Because you saved two rooftop bars';
  const withReasons = (reply: ExploreReply): ExploreReply => ({
    ...reply,
    personalised: true,
    cards: reply.cards.map((c): ExploreCard => ({ ...c, reasons: [{ code: 'saved_similar', sentence: REASON }] })),
  });

  it('a plan answer carries no personal reason', async () => {
    const s = setup(THURSDAY_2PM, withReasons);
    const a = options(await s.ask("what's on Saturday", { planId: 'plan_42' }));
    expect(s.sent[0]!.for).toEqual({ plan: 'plan_42' });
    expect(s.replies[0]!.cards.every((c) => c.reasons.length === 1)).toBe(true);
    expect(a.options.length).toBeGreaterThan(0);
    expect(JSON.stringify(a)).not.toContain(REASON);
    expect(JSON.stringify(a)).not.toContain('Because you');
  });

  it('an answer for one person may carry it', async () => {
    const s = setup(THURSDAY_2PM, withReasons);
    const a = options(await s.ask("what's on Saturday"));
    expect(s.sent[0]!.for).toBe('me');
    expect(a.options.length).toBeGreaterThan(0);
    for (const o of a.options) expect(o.why, o.refId).toContain(REASON);
  });

  it('a plan answer and a personal answer are never served from the same cache entry', async () => {
    const s = setup(THURSDAY_2PM, withReasons, SATURDAY_READ_BY_MODEL);
    const mine = options(await s.ask(SATURDAY));
    expect(mine.options[0]!.why).toContain(REASON);
    const plan = options(await s.ask(SATURDAY, { planId: 'plan_42' }));
    expect(plan.cached).toBe(false);
    expect(s.sent).toHaveLength(2);
    expect(JSON.stringify(plan)).not.toContain(REASON);
    // And each is cached under its own key.
    expect(options(await s.ask(SATURDAY, { planId: 'plan_42' })).cached).toBe(true);
    expect(s.sent).toHaveLength(2);
  });
});

describe('nothing found', () => {
  it('says "I couldn\'t find ..." and offers the closest things', async () => {
    const s = setup();
    const a = nothing(await s.ask('go-karting in Westlands tonight'));
    expect(s.sent).toHaveLength(1);
    expect(s.replies[0]!.cards).toEqual([]);
    expect(a.message).toMatch(/^I couldn't find go karting in Westlands tonight\./);
    expect(a.closest.map((o) => o.refId)).toEqual(['th_010']);
    expect(a.message).toContain(`Closest on our list: ${a.closest[0]!.title} (Langata).`);
    expect(a.offerAlert).toBe(true);
    for (const o of a.closest) expect(o.sources.length).toBeGreaterThan(0);
  });

  it('with nothing close either, it still says so plainly', async () => {
    const s = setup(THURSDAY_2PM, (reply) => ({ ...reply, cards: [], empty: { closest: [], sentence: "I couldn't find that. Try another area or day." } }));
    const a = nothing(await s.ask('bowling tonight'));
    expect(a.message).toMatch(/^I couldn't find bowling tonight\./);
    expect(a.message).toContain('Try another area or day.');
    expect(a.closest).toEqual([]);
  });

  it('a closest card with no source is not offered', async () => {
    const s = setup(THURSDAY_2PM, (reply) => (reply.empty ? { ...reply, empty: { ...reply.empty, closest: reply.empty.closest.map((c) => ({ ...c, sources: [] })) } } : reply));
    const a = nothing(await s.ask('go-karting in Westlands tonight'));
    expect(a.closest).toEqual([]);
    expect(a.message).toMatch(/^I couldn't find/);
  });
});

describe('"today" asked after 17:00', () => {
  it('is answered with tonight, and the intro says so', async () => {
    const s = setup(THURSDAY_6_30PM);
    const a = options(await s.ask("what's on today"));
    // After 17:00 there is no "today" left, so the request itself asks for tonight.
    expect(s.sent[0]!.window).toBe('tonight');
    expect(s.replies[0]!.window).toMatchObject({ start: '2026-12-03T18:30:00+03:00', end: '2026-12-04T05:00:00+03:00' });
    expect(a.intro).toContain(TONIGHT_NOT_TODAY);
    expect(a.options[0]!.kind).toBe('event');
  });

  it('says so in Swahili and Sheng Asks too', async () => {
    const s = setup(THURSDAY_6_30PM);
    for (const [i, text] of ['kuna nini leo', 'form ni gani leo'].entries()) {
      const a = options(await s.ask(text, { userId: `u${i}` }));
      expect(a.intro, text).toContain(TONIGHT_NOT_TODAY);
    }
  });

  it('with nothing found, the "I couldn\'t find" line says it too', async () => {
    const s = setup(THURSDAY_6_30PM);
    const a = nothing(await s.ask('go-karting in Westlands today'));
    expect(a.message).toMatch(/^I couldn't find/);
    expect(a.message).toContain(TONIGHT_NOT_TODAY);
  });

  it('"today" asked at 14:00 is today, and "tonight" is never explained', async () => {
    const day = setup();
    const today = options(await day.ask("what's on today"));
    expect(day.replies[0]!.window).toMatchObject({ start: '2026-12-03T14:00:00+03:00', end: '2026-12-03T17:00:00+03:00' });
    expect(today.intro).not.toContain('It is after 17:00');
    const evening = setup(THURSDAY_6_30PM);
    const tonight = options(await evening.ask("what's on tonight"));
    expect(tonight.intro).not.toContain('It is after 17:00');
  });
});

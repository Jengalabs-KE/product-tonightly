/**
 * `find_things`: the one Explore request in, cards for places, events and things to do out, on the
 * made-up fixtures. A card with no source never reaches the answer, whichever kind it is.
 * The clock is Thursday 3 Dec 2026, 14:00 in Nairobi.
 */
import { describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/log.js';
import { EVENTS } from '../src/fixtures/events.js';
import { PLACES } from '../src/fixtures/places.js';
import { EXPLORE_TIME, ExploreReplySchema, ExploreRequestSchema, type ExploreReply, type ExploreRequest, type ExploreRequestInput } from '../src/finder/explore.js';
import { toExploreRequest } from '../src/finder/query.js';
import { Finder } from '../src/finder/router.js';
import { ruleParse } from '../src/finder/rules.js';
import { FixtureProvider } from '../src/model/fixture-provider.js';
import type { FindThingsOptions, ThingsSearch } from '../src/tools/interfaces.js';
import { MockEvents, MockPlaces, MockThings, THINGS_TO_DO, createMockTools } from '../src/tools/mocks/index.js';
import { NO_LIMITS, THING_KINDS, type UserContext } from '../src/types.js';
import { ManualClock, NAIROBI } from '../src/util/clock.js';
import { CounterIds } from '../src/util/ids.js';

const NOW = '2026-12-03T11:00:00Z';
const SAT = '2026-12-05';
const req = (r: ExploreRequestInput = {}): ExploreRequest => ExploreRequestSchema.parse({ source: 'tilly', ...r });
const things = (d: ConstructorParameters<typeof MockThings>[1] = {}) => new MockThings(new ManualClock(NOW), d);
const ids = (r: ExploreReply) => r.cards.map((c) => c.id);
const user: UserContext = { userId: 'u1', city: 'Nairobi', channel: 'app', limits: NO_LIMITS, signedIn: true, phoneVerified: false };

describe('the fixtures', () => {
  it('hold at least 20 made-up things to do with a source, across all ten kinds, and two with none', () => {
    const sourced = THINGS_TO_DO.filter((t) => t.sources.length > 0);
    expect(sourced.length).toBeGreaterThanOrEqual(20);
    expect(new Set(sourced.map((t) => t.kind))).toEqual(new Set(THING_KINDS));
    expect(THINGS_TO_DO.filter((t) => t.sources.length === 0).map((t) => t.id)).toEqual(['th_090', 'th_091']);
    expect(new Set(THINGS_TO_DO.map((t) => t.id)).size).toBe(THINGS_TO_DO.length);
  });
});

describe('find_things on the fixtures', () => {
  it('returns places, events and things to do in one reply', async () => {
    const reply = await things().findThings(req({ window: 'day', date: SAT }));
    expect(ExploreReplySchema.safeParse(reply).success).toBe(true);
    expect(new Set(reply.cards.map((c) => c.kind))).toEqual(new Set(['place', 'event', 'activity']));
    expect(reply.window).toEqual({ start: '2026-12-05T06:00:00+03:00', end: '2026-12-06T05:00:00+03:00', timeZone: 'Africa/Nairobi', label: 'Saturday, Sat 5 Dec, 06:00 to 05:00' });
    expect(reply.personalised).toBe(false);
    for (const c of reply.cards) {
      expect(c.sources.length, c.id).toBeGreaterThan(0);
      expect(['Verified', 'Found', 'Unconfirmed']).toContain(c.trust);
      expect(c.reasons).toEqual([]);
    }
  });

  it('gives Tilly at most 8 cards, and refuses a Tilly request for more', async () => {
    const reply = await things().findThings(req({ window: 'weekend' }));
    expect(reply.cards).toHaveLength(8);
    expect(EXPLORE_TIME.limits.tilly).toBe(8);
    expect(ExploreRequestSchema.safeParse({ source: 'tilly', limit: 9 }).success).toBe(false);
    expect(ExploreRequestSchema.safeParse({ source: 'explore', limit: 20 }).success).toBe(true);
    expect(ExploreRequestSchema.safeParse({ source: 'explore', limit: 41 }).success).toBe(false);
    expect((await things().findThings(req({ window: 'weekend', limit: 3 }))).cards).toHaveLength(3);
  });

  it('the request Tilly builds is always `source: tilly` with a limit of 8 or less', () => {
    const q = ruleParse('things to do this weekend');
    for (const limit of [undefined, 3, 8, 20, 40]) {
      const r = toExploreRequest(q, new Date(NOW), NAIROBI, { limit });
      expect(r.source).toBe('tilly');
      expect(r.limit).toBeLessThanOrEqual(8);
      expect(r.for).toBe('me');
    }
    expect(toExploreRequest(q, new Date(NOW), NAIROBI, { planId: 'plan_7' }).for).toEqual({ plan: 'plan_7' });
  });

  it('refuses a request that carries free text or an unknown field', async () => {
    await expect(things().findThings({ ...req(), q: 'rooftop bar' } as never)).rejects.toThrow();
    expect(ExploreRequestSchema.safeParse({ text: 'anything' }).success).toBe(false);
    expect(ExploreRequestSchema.safeParse({ categories: ['Rooftop Bar!'] }).success).toBe(false);
    expect(ExploreRequestSchema.safeParse({ window: 'day' }).success).toBe(false);
    expect(ExploreRequestSchema.safeParse({ window: 'tonight', date: SAT }).success).toBe(false);
  });

  it('the reply has no score, weight, cost or typed words', async () => {
    const reply = await things().findThings(req({ window: 'day', date: SAT, categories: ['museum'] }));
    const keys = new Set<string>();
    const walk = (v: unknown): void => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { keys.add(k); walk(x); }
    };
    walk(reply);
    for (const k of ['score', 'rank', 'weight', 'cost', 'costUsd', 'q', 'query', 'text']) expect(keys.has(k), k).toBe(false);
  });

  it('answers "kids, outdoors, Saturday afternoon, under 1,500" with things that fit', async () => {
    const reply = await things().findThings(req({ window: 'day', date: SAT, dayParts: ['afternoon'], kinds: ['activity', 'place'], filters: { kids: true, setting: 'outdoor', pricePerHeadMax: 1500 } }));
    const got = ids(reply);
    expect(got).toEqual(expect.arrayContaining(['th_001', 'th_003', 'th_006']));
    // Indoors, over the price, not for kids, or shut on Saturday afternoon.
    for (const id of ['th_007', 'th_005', 'th_002', 'th_022', 'th_016']) expect(got).not.toContain(id);
    for (const c of reply.cards) {
      expect(c.dayParts).toContain('afternoon');
      if (c.price) expect(c.price.amount).toBeLessThanOrEqual(1500);
    }
  });

  it('keeps to the kinds, the area and the price asked for', async () => {
    const only = await things().findThings(req({ window: 'day', date: SAT, kinds: ['activity'], where: { areas: ['karen'] } }));
    expect(only.cards.length).toBeGreaterThan(0);
    for (const c of only.cards) expect([c.kind, c.area]).toEqual(['activity', 'Karen']);
    const free = await things().findThings(req({ window: 'day', date: SAT, kinds: ['activity'], filters: { free: true } }));
    expect(free.cards.length).toBeGreaterThan(0);
    for (const c of free.cards) expect(c.price).toEqual({ amount: 0, currency: 'KES', free: true });
    const museum = await things().findThings(req({ window: 'tomorrow', dayParts: ['morning'], kinds: ['activity', 'place'], categories: ['sights_and_culture', 'museum'] }));
    expect(ids(museum)).toEqual(expect.arrayContaining(['th_007', 'th_008']));
    for (const c of museum.cards.filter((x) => x.kind === 'activity')) expect(c.category).toBe('sights_and_culture');
  });

  it('tonight puts events first', async () => {
    const reply = await things().findThings(req({ window: 'tonight' }));
    const kinds = reply.cards.map((c) => c.kind);
    expect(kinds[0]).toBe('event');
    expect(ids(reply)).toEqual(expect.arrayContaining(['ev_016', 'ev_017', 'ev_018']));
    const lastEvent = kinds.lastIndexOf('event');
    expect(kinds.slice(0, lastEvent + 1).every((k) => k === 'event')).toBe(true);
  });

  it('with nothing found it says so and gives the closest things', async () => {
    const reply = await things().findThings(req({ window: 'tonight', kinds: ['activity', 'place'], categories: ['active_and_sport', 'go_karting'], where: { areas: ['westlands'] } }));
    expect(reply.cards).toEqual([]);
    expect(reply.empty?.sentence).toMatch(/^I couldn't find/);
    expect(reply.empty?.closest.map((c) => c.id)).toEqual(['th_010']);
    const none = await things().findThings(req({ window: 'tonight', kinds: ['activity'], categories: ['games_and_fun', 'bowling'] }));
    expect(none.cards).toEqual([]);
    expect(none.empty).toEqual({ closest: [], sentence: "I couldn't find that. Try another area or day." });
  });

  it('counts what the hard limits left out, and never returns it', async () => {
    const opts: FindThingsOptions = { limits: { ...NO_LIMITS, noAlcohol: true } };
    const r = req({ window: 'day', date: SAT, dayParts: ['evening'], kinds: ['activity'], categories: ['classes_and_making'] });
    expect(ids(await things().findThings(r))).toContain('th_016');
    const dry = await things().findThings(r, opts);
    expect(ids(dry)).not.toContain('th_016');
    expect(dry.leftOut.hard_limit).toBe(1);
  });
});

describe('a card with no source never reaches the answer', () => {
  it('a thing to do with no source is not returned, and is counted', async () => {
    const arcade = await things().findThings(req({ window: 'day', date: SAT, kinds: ['activity'], categories: ['arcade'], where: { areas: ['westlands'] } }));
    expect(ids(arcade)).toEqual(['th_012']); // not th_091, the arcade with no source
    expect(arcade.leftOut.no_source).toBe(1);
    const walk = await things().findThings(req({ window: 'day', date: SAT, kinds: ['activity'], categories: ['walk'], where: { areas: ['karen'] } }));
    expect(ids(walk)).not.toContain('th_090');
    expect(walk.leftOut.no_source).toBe(1);
  });

  it('a place stripped of its sources is not returned', async () => {
    const r = req({ window: 'tonight', kinds: ['place'], categories: ['rooftop'], where: { areas: ['westlands'] } });
    expect(ids(await things().findThings(r))).toContain('pl_034');
    const stripped = things({ places: new MockPlaces(PLACES.map((p) => (p.id === 'pl_034' ? { ...p, sources: [] } : p))) });
    const reply = await stripped.findThings(r);
    expect(ids(reply)).not.toContain('pl_034');
    expect(ids(reply)).toContain('pl_035');
    expect(reply.leftOut.no_source).toBe(1);
  });

  it('an event stripped of its sources is not returned', async () => {
    const r = req({ window: 'tonight', kinds: ['event'], categories: ['open_mic'] });
    expect(ids(await things().findThings(r))).toEqual(expect.arrayContaining(['ev_016', 'ev_017', 'ev_018']));
    const stripped = things({ events: new MockEvents(EVENTS.map((e) => (e.id === 'ev_016' ? { ...e, sources: [] } : e))) });
    const reply = await stripped.findThings(r);
    expect(ids(reply)).not.toContain('ev_016');
    expect(ids(reply)).toEqual(expect.arrayContaining(['ev_017', 'ev_018']));
    expect(reply.leftOut.no_source).toBe(1);
  });

  it('the finder drops such a card itself, for each of the three kinds, whatever the tool sent', async () => {
    const clock = new ManualClock(NOW);
    const idMaker = new CounterIds();
    const tools = createMockTools(clock, idMaker);
    const inner = tools.things;
    const bare = new Set<string>();
    // A tool that breaks the rule: it sends one card of each kind with its sources taken off.
    const careless: ThingsSearch = {
      async findThings(request, opts) {
        const reply = await inner.findThings(request, opts);
        const firstOf = (kind: string) => reply.cards.find((c) => c.kind === kind)?.id;
        for (const id of [firstOf('place'), firstOf('event'), firstOf('activity')]) if (id) bare.add(id);
        return { ...reply, cards: reply.cards.map((c) => (bare.has(c.id) ? { ...c, sources: [] } : c)) };
      },
    };
    tools.things = careless as never;
    const audit = new AuditLog(clock);
    const finder = new Finder({ model: new FixtureProvider({}), tools, clock, ids: idMaker, audit, liveWeb: false });
    const a = await finder.ask(user, "what's on Saturday", { rulesOnly: true });
    expect(bare.size).toBe(3);
    expect(a.kind).toBe('options');
    if (a.kind !== 'options') return;
    expect(a.options.length).toBeGreaterThan(0);
    for (const o of a.options) {
      expect(bare.has(o.refId), o.refId).toBe(false);
      expect(o.sources.length, o.refId).toBeGreaterThan(0);
    }
    const dropped = audit.forSubject(a.requestId).find((e) => e.action === 'finder.dropped_no_source');
    expect(dropped?.detail).toMatchObject({ cards: 3 });
  });
});

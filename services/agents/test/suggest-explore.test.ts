/**
 * Tilly's picks inside a plan come from the Explore request (plan row pbp64).
 * Made-up plan, people and places only. The clock is Thursday 3 Dec 2026, 14:00 in Nairobi; the
 * plan is Saturday evening.
 *
 * - the picks are all in the Explore reply for the same request;
 * - none is ended (cancelled, sold out, postponed, closed);
 * - nobody's private limit is shown: not in the request, not in the answer, not as a count.
 */
import { describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/log.js';
import { ExploreRequestSchema, type ExploreCard, type ExploreReply, type ExploreRequest } from '../src/finder/explore.js';
import {
  SuggestAgent,
  exploreCandidates,
  isEnded,
  pickableCards,
  planExploreRequest,
  planSafeReply,
  type ExplorePicksPort,
  type Pick,
  type PlanRequestFacts,
  type RankedCandidate,
  type SuggestPorts,
} from '../src/suggest/agent.js';
import type { FindThingsOptions, ThingsSearch } from '../src/tools/interfaces.js';
import { MockThings } from '../src/tools/mocks/index.js';
import { type HardLimits } from '../src/types.js';
import { ManualClock, NAIROBI } from '../src/util/clock.js';

const NOW = '2026-12-03T11:00:00Z';
const PLAN = '8a6f0c1e-3b52-4d7a-9f10-2c4e5b6a7d80';

/** Saturday 5 Dec, 19:00 to 22:00 in Nairobi, four people in Westlands, 2,000 a head. */
const facts = (over: Partial<PlanRequestFacts> = {}): PlanRequestFacts => ({
  planId: PLAN,
  city: 'nairobi',
  tz: NAIROBI,
  window: { start: new Date('2026-12-05T19:00:00+03:00'), end: new Date('2026-12-05T22:00:00+03:00') },
  area: 'westlands',
  groupSize: 4,
  pricePerHeadMax: 2000,
  ...over,
});

/** Everyone's limits as one set. The words below must never appear in anything the group sees. */
const LIMITS: HardLimits = { diet: ['halal'], allergies: ['peanut_zzz'], noAlcohol: true, ageYears: 17, budgetMaxKes: 1337 };
const SECRETS = ['halal', 'peanut_zzz', '1337', 'noAlcohol', 'allergies', 'diet'];

const card = (over: Partial<ExploreCard> & Pick2): ExploreCard => ({
  title: over.id,
  dayParts: ['evening'],
  trust: 'Verified',
  sources: [{ name: 'Venue page', link: 'https://venue.example/a', checkedAt: '2026-12-01T10:00:00+03:00' }],
  flags: [],
  reasons: [],
  actions: [{ kind: 'plan_this' }],
  area: 'Westlands',
  ...over,
});
type Pick2 = { kind: ExploreCard['kind']; id: string };

/** A search that answers with the cards it is given, and keeps what it was asked. */
class Canned implements ThingsSearch {
  calls: { request: ExploreRequest; opts?: FindThingsOptions }[] = [];
  constructor(private readonly cards: ExploreCard[], private readonly extra: Partial<ExploreReply> = {}) {}
  async findThings(request: ExploreRequest, opts?: FindThingsOptions): Promise<ExploreReply> {
    this.calls.push({ request, opts });
    return { window: { start: 'a', end: 'b', timeZone: 'Africa/Nairobi', label: 'Saturday' }, personalised: false, where: 'city', cards: this.cards, leftOut: {}, ...this.extra };
  }
}

/** The engine, in the test: a score for each card it is given (the earlier the card, the higher), minus those it fails. */
const engine = (failing: string[] = []): ExplorePicksPort['rank'] => async (_planId, cards) =>
  cards.map((c, i): RankedCandidate => ({
    id: c.id,
    kind: c.kind === 'event' ? 'event' : 'place',
    name: c.title,
    area: c.area,
    priceFromKes: c.price?.amount,
    category: c.category,
    eligible: !failing.includes(c.id),
    score: 1 - i / 100,
    publicFlags: [],
  }));

function ports(things: ThingsSearch, over: { rank?: ExplorePicksPort['rank']; f?: PlanRequestFacts } = {}): ExplorePicksPort {
  return { things, planFacts: async () => over.f ?? facts(), groupLimits: async () => LIMITS, rank: over.rank ?? engine() };
}

function suggestPorts(): SuggestPorts & { saved: Pick[][]; oldSearchCalls: number } {
  const s = {
    saved: [] as Pick[][],
    oldSearchCalls: 0,
    async rankCandidates() {
      s.oldSearchCalls++;
      return [{ id: 'old_search_only', kind: 'place' as const, name: 'old', eligible: true, score: 9, publicFlags: [] }];
    },
    async pitchedIds() {
      return new Set<string>();
    },
    async runsSoFar() {
      return { picks: 0, more_ideas: 0 };
    },
    async savePicks(_p: string, _t: string, picks: Pick[]) {
      s.saved.push(picks);
      return picks;
    },
  };
  return s;
}

const run = (agent: SuggestAgent, trigger: 'picks' | 'more_ideas' | 'replan' = 'picks') =>
  agent.run({ planId: PLAN, trigger, groupSize: 4, tillyPicksOn: true, byUserId: 'u_organiser' });

describe('the Plan as an Explore request', () => {
  it('is its date, evening, area, group size and budget, for the Plan, with no free text', () => {
    const r = planExploreRequest(facts());
    expect(r).toMatchObject({
      city: 'nairobi',
      window: 'day',
      date: '2026-12-05',
      dayParts: ['evening'],
      where: { areas: ['westlands'] },
      filters: { groupSize: 4, pricePerHeadMax: 2000 },
      for: { plan: PLAN },
      source: 'plan',
    });
    // The strict schema is the proof: a field it does not know fails, so nothing else rides along.
    expect(ExploreRequestSchema.safeParse(r).success).toBe(true);
    expect(ExploreRequestSchema.safeParse({ ...r, note: 'hello' }).success).toBe(false);
    expect(JSON.stringify(r)).not.toMatch(/limit_|members|diet|allerg/i);
  });

  it('keeps a window that runs past midnight on the city day it started on, with both day parts', () => {
    const r = planExploreRequest(facts({ window: { start: new Date('2026-12-05T22:00:00+03:00'), end: new Date('2026-12-06T02:00:00+03:00') } }));
    expect(r.date).toBe('2026-12-05');
    expect(r.dayParts).toEqual(['evening', 'late']);
    // 01:00 on Sunday is still Saturday's city day.
    expect(planExploreRequest(facts({ window: { start: new Date('2026-12-06T01:00:00+03:00'), end: new Date('2026-12-06T03:00:00+03:00') } })).date).toBe('2026-12-05');
  });

  it('is the whole city, and no budget, when the Plan has neither', () => {
    const r = planExploreRequest(facts({ area: undefined, pricePerHeadMax: undefined }));
    expect(r.where).toBe('city');
    expect(r.filters).toEqual({ groupSize: 4 });
  });

  it('is the same request every time, so a second asker gets the same cards', () => {
    expect(planExploreRequest(facts())).toEqual(planExploreRequest(facts()));
  });
});

describe('ended cards', () => {
  it('are recognised by their flags, and a plain warning is not an ending', () => {
    for (const f of ['cancelled', 'canceled', 'sold out', 'sold_out', 'postponed', 'moved', 'ended', 'Permanently closed', 'temporarily closed']) {
      expect(isEnded({ flags: [f] }), f).toBe(true);
    }
    for (const f of ['Alcohol served', '18+, bring ID', 'Closed on Mondays', 'Opening soon: check the date before you go.']) {
      expect(isEnded({ flags: [f] }), f).toBe(false);
    }
  });

  it('are dropped, as is a card with no source', () => {
    const cards = [
      card({ kind: 'place', id: 'ok' }),
      card({ kind: 'event', id: 'gone', flags: ['cancelled'] }),
      card({ kind: 'event', id: 'full', flags: ['sold out'] }),
      card({ kind: 'place', id: 'nosrc', sources: [] }),
    ];
    expect(pickableCards({ cards }).map((c) => c.id)).toEqual(['ok']);
  });
});

describe("Tilly's picks are all in the Explore reply for the same request", () => {
  const cards = ['a', 'b', 'c', 'd', 'e'].map((id, i) => card({ kind: 'place', id, area: ['Westlands', 'Westlands', 'Parklands', 'Kilimani', 'Lavington'][i] }));

  it('asks once, with the Plan request and the group limits beside it, and picks 3 of the cards it got', async () => {
    const search = new Canned(cards);
    const sp = suggestPorts();
    const r = await run(new SuggestAgent({ ports: sp, explore: ports(search) }));
    expect(r.kind).toBe('picked');
    const picked = (r as { picks: Pick[] }).picks;
    expect(picked).toHaveLength(3);
    // One call, with exactly the request the Plan makes ...
    expect(search.calls).toHaveLength(1);
    expect(search.calls[0]!.request).toEqual(planExploreRequest(facts()));
    // ... and the group's limits beside it, so find_things drops what breaks them before the cut.
    expect(search.calls[0]!.opts?.limits).toEqual(LIMITS);
    // Every pick is a card of that reply; the old search was not asked.
    const reply = await search.findThings(search.calls[0]!.request);
    expect(picked.every((p) => reply.cards.some((c) => c.id === p.id && c.kind === p.kind))).toBe(true);
    expect(sp.oldSearchCalls).toBe(0);
    expect(sp.saved).toEqual([picked]);
  });

  it("gives a Plan that chose its area 3 picks from that one area, and a whole-city Plan at most 2 from each", async () => {
    const oneArea = ['a', 'b', 'c', 'd'].map((id) => card({ kind: 'place', id, area: 'Westlands' }));
    const inArea = await run(new SuggestAgent({ ports: suggestPorts(), explore: ports(new Canned(oneArea)) }));
    expect((inArea as { picks: Pick[] }).picks.map((p) => p.id)).toEqual(['a', 'b', 'c']);
    const wide = await run(new SuggestAgent({ ports: suggestPorts(), explore: ports(new Canned(oneArea), { f: facts({ area: undefined }) }) }));
    expect((wide as { picks: Pick[] }).picks.map((p) => p.id)).toEqual(['a', 'b']);
  });

  it('never picks what the engine knows but the reply did not hold', async () => {
    const search = new Canned(cards);
    const rank: ExplorePicksPort['rank'] = async (p, cs) => [
      ...(await engine()(p, cs)),
      { id: 'outsider', kind: 'place', name: 'Not in the reply', area: 'Karen', eligible: true, score: 99, publicFlags: [] },
    ];
    const { candidates } = await exploreCandidates(ports(search, { rank }), PLAN);
    expect(candidates.map((c) => c.id)).not.toContain('outsider');
    const r = await run(new SuggestAgent({ ports: suggestPorts(), explore: ports(search, { rank }) }));
    expect((r as { picks: Pick[] }).picks.map((p) => p.id)).not.toContain('outsider');
  });

  it('passes the engine only the cards of the reply, so it scores exactly those', async () => {
    const seen: string[][] = [];
    const rank: ExplorePicksPort['rank'] = async (p, cs) => {
      seen.push(cs.map((c) => c.id));
      return engine()(p, cs);
    };
    await exploreCandidates(ports(new Canned(cards), { rank }), PLAN);
    expect(seen).toEqual([['a', 'b', 'c', 'd', 'e']]);
  });

  it('keeps the engine as the one that decides: the card the engine fails is not picked, however high it sits', async () => {
    const r = await run(new SuggestAgent({ ports: suggestPorts(), explore: ports(new Canned(cards), { rank: engine(['a']) }) }));
    expect((r as { picks: Pick[] }).picks.map((p) => p.id)).toEqual(['b', 'c', 'd']);
  });

  it('never uses the "closest things" of an empty reply', async () => {
    const empty = new Canned([], { empty: { closest: [card({ kind: 'place', id: 'closest1' }), card({ kind: 'place', id: 'closest2' })], sentence: "I couldn't find that." } });
    const sp = suggestPorts();
    const r = await run(new SuggestAgent({ ports: sp, explore: ports(empty) }));
    expect(r.kind).toBe('nothing_fits');
    expect(sp.saved).toEqual([]);
  });

  it('picks nothing, uses no run and does not fall back to another search when find_things fails', async () => {
    const broken: ThingsSearch = {
      async findThings() {
        throw new Error('database down');
      },
    };
    const sp = suggestPorts();
    const audit = new AuditLog(new ManualClock(NOW));
    const r = await run(new SuggestAgent({ ports: sp, explore: ports(broken), audit }));
    expect(r.kind).toBe('nothing_fits');
    expect(sp.saved).toEqual([]);
    expect(sp.oldSearchCalls).toBe(0);
    expect(audit.all().map((e) => e.action)).toContain('suggest.explore_failed');
  });

  it('with no Explore port set, still takes the engine\'s own search, as before', async () => {
    const sp = suggestPorts();
    const r = await run(new SuggestAgent({ ports: sp }));
    expect(r).toMatchObject({ kind: 'picked', picks: [{ id: 'old_search_only' }] });
    expect(sp.oldSearchCalls).toBe(1);
  });
});

describe('none is ended', () => {
  it('a cancelled, sold out, postponed or closed card never becomes a pick, even at the top of the engine score', async () => {
    const cards = [
      card({ kind: 'event', id: 'cancelled_gig', flags: ['cancelled'] }),
      card({ kind: 'event', id: 'full_gig', flags: ['sold out'] }),
      card({ kind: 'event', id: 'later_gig', flags: ['postponed'] }),
      card({ kind: 'place', id: 'shut', flags: ['Permanently closed'] }),
      card({ kind: 'place', id: 'x1', area: 'Westlands' }),
      card({ kind: 'place', id: 'x2', area: 'Parklands' }),
      card({ kind: 'place', id: 'x3', area: 'Kilimani' }),
    ];
    // An engine that ranks the ended cards first.
    const r = await run(new SuggestAgent({ ports: suggestPorts(), explore: ports(new Canned(cards)) }));
    expect((r as { picks: Pick[] }).picks.map((p) => p.id)).toEqual(['x1', 'x2', 'x3']);
  });

  it('on the made-up fixtures: the cancelled Westlands jazz night and the sold out Kilimani night are in no pick', async () => {
    // Both events are on the fixtures, on Saturday, so a request for Saturday evening meets them.
    const things = new MockThings(new ManualClock(NOW));
    const reply = await things.findThings(planExploreRequest(facts({ area: undefined, pricePerHeadMax: undefined })), { limits: { diet: [], allergies: [], noAlcohol: false } });
    // The search already keeps them out of the reply; the agent's own check (above) is the second guard.
    expect(reply.cards.map((c) => c.id)).not.toContain('ev_030');
    expect(reply.cards.map((c) => c.id)).not.toContain('ev_031');
    expect(reply.cards.filter(isEnded)).toEqual([]);
    const r = await run(new SuggestAgent({ ports: suggestPorts(), explore: ports(things, { f: facts({ area: undefined, pricePerHeadMax: undefined }), rank: engine() }) }));
    const ids = (r as { picks: Pick[] }).picks.map((p) => p.id);
    expect(ids).toHaveLength(3);
    for (const id of ids) {
      expect(reply.cards.some((c) => c.id === id)).toBe(true);
      expect(['ev_030', 'ev_031']).not.toContain(id);
    }
  });
});

describe("nobody's private limit is shown", () => {
  const cards = ['a', 'b', 'c'].map((id, i) => card({ kind: 'place', id, area: ['Westlands', 'Parklands', 'Kilimani'][i], flags: ['Alcohol served'] }));
  // A reply the way the real search can give it: counts of what the limits left out, and personal reasons.
  const loud = new Canned(cards.map((c) => ({ ...c, reasons: [{ code: 'taste_matches', sentence: 'Matches your taste for vegan food' }] })), { leftOut: { hard_limit: 6, over_budget: 2 }, personalised: true });

  it('the request holds none of the limits, and they go beside it', async () => {
    await run(new SuggestAgent({ ports: suggestPorts(), explore: ports(loud) }));
    const sent = JSON.stringify(loud.calls[0]!.request);
    for (const s of SECRETS) expect(sent, s).not.toContain(s);
    expect(loud.calls[0]!.opts?.limits).toEqual(LIMITS);
  });

  it('what the group gets back (picks, reasons, flags, audit) holds no limit, no count and no personal reason', async () => {
    const audit = new AuditLog(new ManualClock(NOW));
    const sp = suggestPorts();
    const r = await run(new SuggestAgent({ ports: sp, explore: ports(loud), audit }));
    expect(r.kind).toBe('picked');
    const out = JSON.stringify([r, sp.saved, audit.all()]);
    for (const s of SECRETS) expect(out, s).not.toContain(s);
    expect(out).not.toMatch(/hard_limit|over_budget|leftOut|taste_matches|your taste|vegan/);
    // The reasons are the same group-level templates as ever.
    for (const p of (r as { picks: Pick[] }).picks) expect(p.reason).toMatch(/^Fits everyone's needs/);
  });

  it('a Plan screen made from the reply has no left-out counts, no closest things and no reasons', () => {
    const safe = planSafeReply({
      window: { start: 'a', end: 'b', timeZone: 'z', label: 'l' },
      personalised: true,
      where: 'city',
      cards: cards.map((c) => ({ ...c, reasons: [{ code: 'x', sentence: 'Matches your taste' }] })),
      leftOut: { hard_limit: 6 },
      empty: { closest: cards, sentence: 's' },
    });
    expect(safe.leftOut).toEqual({});
    expect(safe.empty).toBeUndefined();
    expect(safe.personalised).toBe(false);
    expect(safe.cards.every((c) => c.reasons.length === 0)).toBe(true);
  });

  it("with the real fixtures, a no-alcohol group is offered no bar: the limit works through find_things, and is still unsaid", async () => {
    const things = new MockThings(new ManualClock(NOW));
    const noDrink: HardLimits = { diet: [], allergies: [], noAlcohol: true };
    const f = facts({ area: undefined, pricePerHeadMax: undefined });
    const open = await things.findThings(planExploreRequest(f), { limits: { diet: [], allergies: [], noAlcohol: false } });
    const dry = await things.findThings(planExploreRequest(f), { limits: noDrink });
    const bars = open.cards.filter((c) => c.flags.includes('Alcohol served')).map((c) => c.id);
    expect(bars.length).toBeGreaterThan(0);
    for (const id of bars) expect(dry.cards.map((c) => c.id)).not.toContain(id);
    const port: ExplorePicksPort = { ...ports(things, { f }), groupLimits: async () => noDrink };
    const { candidates } = await exploreCandidates(port, PLAN);
    for (const c of candidates) expect(bars).not.toContain(c.id);
  });
});

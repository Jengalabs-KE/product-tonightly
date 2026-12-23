/**
 * Area advisories in the finder (ps30 fix round 1): the answer cache, live web, what Tilly says,
 * and cautions on warned events. The finder only asks hooks (`optionAllowed`, `hiddenArea`,
 * `advisoryVersion`); the API's catalogue answers them from the database (apps/api advisory tests).
 * Areas and messages are made up. Clock: Thursday 3 Dec 2026, 14:00 in Nairobi.
 */
import { describe, expect, it } from 'vitest';
import { buildRecordings } from '../eval/run.js';
import { EVAL_NOW } from '../eval/cases.js';
import { AuditLog } from '../src/audit/log.js';
import type { FinderAnswer, FinderOption } from '../src/finder/answer.js';
import { Finder, type AdvisoryTarget } from '../src/finder/router.js';
import { V1_LIMITS } from '../src/finder/limits.js';
import { FixtureProvider } from '../src/model/fixture-provider.js';
import { createMockTools } from '../src/tools/mocks/index.js';
import { NO_LIMITS, type UserContext } from '../src/types.js';
import { ManualClock } from '../src/util/clock.js';
import { CounterIds } from '../src/util/ids.js';

const MSG = 'Made-up march: roads closed in Westlands.';
const WARN = 'Made-up march nearby: expect slow traffic.';
/** "in Westlands" is read as near Westlands: the area and its neighbours are all named, so all are hidden for the test. */
const WEST = ['westlands', 'parklands', 'lavington', 'gigiri', 'kileleshwa'];

const user = (id = 'u1'): UserContext => ({ userId: id, city: 'Nairobi', channel: 'app', limits: NO_LIMITS, signedIn: true, phoneVerified: false });

/** A staff state the hooks read: areas hidden or warned (by lower-case name), and a version that moves with each change. */
function staff() {
  const s = { hidden: new Set<string>(), warned: new Set<string>(), version: 'v0', checked: [] as AdvisoryTarget[] };
  const hooks = {
    optionAllowed: async (t: AdvisoryTarget) => {
      s.checked.push(t);
      const area = (t.area ?? '').toLowerCase();
      if (s.hidden.has(area)) return { allowed: false, notices: [] };
      return { allowed: true, notices: s.warned.has(area) ? [WARN] : [] };
    },
    hiddenArea: async (areas: string[]) =>
      areas.length && areas.every((a) => s.hidden.has(a.toLowerCase()))
        ? { sentence: `I'm leaving ${areas[0]} out that day. ${MSG} Try Kilimani or Karen instead.`, reason: `${areas[0]}: ${MSG}` }
        : undefined,
    advisoryVersion: async () => s.version,
  };
  return { s, hooks };
}

function setup(hooks: Record<string, unknown>, extra: Record<string, { reply: Record<string, unknown> }> = {}, over: Record<string, unknown> = {}) {
  const clock = new ManualClock(EVAL_NOW);
  const ids = new CounterIds();
  const tools = createMockTools(clock, ids);
  const model = new FixtureProvider({ ...buildRecordings(), ...extra });
  const finder = new Finder({ model, tools, clock, ids, audit: new AuditLog(clock), ...hooks, ...over });
  return { finder, tools, clock, model };
}

/** Make the mock tools drop a hidden area's records, as the real catalogue does. */
function dropHidden(tools: ReturnType<typeof createMockTools>, hiddenSet: Set<string>) {
  const hidden = (area?: string) => hiddenSet.has((area ?? '').toLowerCase());
  const ps = tools.places.search.bind(tools.places);
  tools.places.search = async (q) => { const r = await ps(q); return { ...r, data: r.data.filter((p) => !hidden(p.area)) }; };
  const es = tools.events.search.bind(tools.events);
  tools.events.search = async (q) => { const r = await es(q); return { ...r, data: r.data.filter((e) => !hidden(e.area)) }; };
  const ft = tools.things.findThings.bind(tools.things);
  tools.things.findThings = async (req, o) => { const r = await ft(req, o); return { ...r, cards: r.cards.filter((c) => !hidden(c.area)) }; };
}

const titles = (a: FinderAnswer) => (a.kind === 'options' ? a.options.map((o) => o.title) : []);
const areasOf = (a: FinderAnswer): string[] => (a.kind === 'options' ? a.options.map((o) => (o.area ?? '').toLowerCase()) : []);

describe('the answer cache and advisories', () => {
  it('a model-read answer saved before a hide does not offer the area afterwards (the saved options are checked again)', async () => {
    const { s, hooks } = staff();
    const { finder } = setup(hooks);
    const first = await finder.ask(user('a'), 'live jazz this weekend');
    expect(first.kind).toBe('options');
    const area = areasOf(first)[0]!;
    // The advisory is raised, but the version is not read (as if a hit came in between): the hit is still checked.
    s.hidden.add(area);
    const again = await finder.ask(user('b'), 'live jazz this weekend');
    expect(again.kind).toBe('options');
    expect(again.cached).toBe(true);
    expect(areasOf(again)).not.toContain(area);
  });

  it('a saved answer is not served once an advisory changed: raised or lifted', async () => {
    const { s, hooks } = staff();
    const { finder, tools } = setup(hooks);
    await finder.ask(user('a'), 'live jazz this weekend');
    const same = await finder.ask(user('b'), 'live jazz this weekend');
    expect(same.cached).toBe(true);
    const calls = tools.events.calls;
    s.version = 'v1';
    const after = await finder.ask(user('c'), 'live jazz this weekend');
    expect(after.cached).toBe(false);
    expect(tools.events.calls).toBeGreaterThan(calls);
  });

  it('a saved "leaving it out" answer is not served after a lift (model-read)', async () => {
    const { s, hooks } = staff();
    const { finder, tools } = setup(hooks);
    dropHidden(tools, s.hidden);
    for (const a of WEST) s.hidden.add(a);
    const out = await finder.ask(user('a'), 'rooftop bar in Westlands');
    expect(out.kind).toBe('no_results');
    s.hidden.clear();
    s.version = 'v1';
    const back = await finder.ask(user('b'), 'rooftop bar in Westlands');
    expect(back.kind).toBe('options');
    expect(back.cached).toBe(false);
  });

  it('the same holds for an Ask read by the rules (a chip that refines the last Ask)', async () => {
    const { s, hooks } = staff();
    const { finder, tools } = setup(hooks);
    dropHidden(tools, s.hidden);
    for (const a of WEST) s.hidden.add(a);
    const first = await finder.ask(user('a'), 'rooftop bar in Westlands');
    const prev = { ...first.meta!.query!, budgetMaxKes: 100000 };
    const chip = await finder.ask(user('a'), 'Cheaper', { previous: prev });
    expect(chip.meta!.parsedBy).toBe('rules');
    expect(chip.kind).toBe('no_results');
    s.hidden.clear();
    s.version = 'v1';
    const lifted = await finder.ask(user('a'), 'Cheaper', { previous: prev });
    expect(lifted.kind).toBe('options');
    expect(lifted.cached).toBe(false);
  });

  it('a warned area gets its note back on a saved answer', async () => {
    const { s, hooks } = staff();
    const { finder } = setup(hooks);
    const first = await finder.ask(user('a'), 'live jazz this weekend');
    const area = areasOf(first)[0]!;
    s.warned.add(area);
    const again = await finder.ask(user('b'), 'live jazz this weekend');
    expect(again.cached).toBe(true);
    const warned = (again as Extract<FinderAnswer, { kind: 'options' }>).options.filter((o) => (o.area ?? '').toLowerCase() === area);
    expect(warned.length).toBeGreaterThan(0);
    for (const o of warned) expect(o.cautions).toContain(WARN);
  });

  it('a failed version read means the saved answer is not used', async () => {
    const { hooks } = staff();
    const { finder } = setup({ ...hooks, advisoryVersion: async () => { throw new Error('down'); } });
    await finder.ask(user('a'), 'live jazz this weekend');
    expect((await finder.ask(user('b'), 'live jazz this weekend')).cached).toBe(false);
  });
});

describe('live web and advisories', () => {
  it('asking for a hidden area fetches nothing and offers nothing from the web', async () => {
    const { s, hooks } = staff();
    const { finder, tools } = setup(hooks);
    dropHidden(tools, s.hidden);
    for (const a of WEST) s.hidden.add(a);
    const a = await finder.ask(user(), 'sushi in Westlands');
    expect(a.kind).toBe('no_results');
    expect(a.levelReached).toBe(1);
    expect(tools.web.calls).toHaveLength(0);
    expect(tools.pages.calls).toHaveLength(0);
    expect(tools.social.calls).toHaveLength(0);
  });

  it('a live find in a hidden area is dropped; the same Ask with no advisory offers it', async () => {
    const plain = setup(staff().hooks);
    const base = await plain.finder.ask(user(), 'sushi in Westlands');
    const liveBefore = (base as Extract<FinderAnswer, { kind: 'options' }>).options.filter((o: FinderOption) => o.origin === 'live');
    expect(liveBefore.length).toBeGreaterThan(0);

    const { hooks } = staff();
    // The area is not "named hidden" (no hiddenArea hook), but a live find carries a hidden area.
    const { finder } = setup({ ...hooks, hiddenArea: async () => undefined, optionAllowed: async (t: AdvisoryTarget) => ({ allowed: t.origin !== 'live', notices: [] }) });
    const a = await finder.ask(user(), 'sushi in Westlands');
    const live = a.kind === 'options' ? a.options.filter((o) => o.origin === 'live') : [];
    expect(live).toEqual([]);
  });
});

describe('when a web find says it was checked (U44)', () => {
  it('is when its page was read, not when the saved copy of the page is used again', async () => {
    const { s, hooks } = staff();
    const { finder, tools, clock } = setup(hooks);
    const checkedAt = async () => {
      const a = await finder.ask(user(), 'sushi in Westlands');
      return (a as Extract<FinderAnswer, { kind: 'options' }>).options.filter((o) => o.origin === 'live').map((o) => o.freshness.checkedAt);
    };
    const first = await checkedAt();
    expect(first.length).toBeGreaterThan(0);
    const reads = tools.pages.calls.length;
    clock.advanceMinutes(120);
    s.version = 'v1'; // the saved answer is dropped, the saved page is not
    const again = await checkedAt();
    expect(tools.pages.calls).toHaveLength(reads);
    expect(again).toEqual(first);
  });
});

describe('what Tilly says for a hidden area', () => {
  it('the older path: the reason and other areas come first, and it is the answer\'s message', async () => {
    const { s, hooks } = staff();
    const { finder, tools } = setup(hooks);
    dropHidden(tools, s.hidden);
    for (const a of WEST) s.hidden.add(a);
    const a = await finder.ask(user(), 'rooftop bar in Westlands');
    expect(a.kind).toBe('no_results');
    if (a.kind !== 'no_results') return;
    expect(a.message.startsWith("I'm leaving Westlands out that day.")).toBe(true);
    expect(a.message).toContain(MSG);
    expect(a.message).toMatch(/Try Kilimani or Karen instead/);
    for (const o of a.closest) expect(o.why.startsWith(`Westlands: ${MSG}`)).toBe(true);
  });

  it('find_things: the reply\'s sentence leads the message, with no closest things and for a Plan', async () => {
    const { hooks } = staff();
    const clock = new ManualClock(EVAL_NOW);
    const ids = new CounterIds();
    const tools = createMockTools(clock, ids);
    const sentence = `I'm leaving Westlands out that day. ${MSG} Try Kilimani instead.`;
    tools.things.findThings = async (req) => ({
      window: { start: '2026-12-04T17:00:00+03:00', end: '2026-12-05T05:00:00+03:00', timeZone: 'Africa/Nairobi', label: 'Tonight' },
      personalised: false,
      where: req.where,
      cards: [],
      leftOut: {},
      empty: { closest: [], sentence, reason: 'area_advisory' },
    });
    const finder = new Finder({ model: new FixtureProvider(buildRecordings()), tools, clock, ids, audit: new AuditLog(clock), ...hooks, liveWeb: true });
    for (const planId of [undefined, 'plan_7']) {
      const a = await finder.ask(user(`u_${planId ?? 'me'}`), 'drinks in Westlands tomorrow night', { rulesOnly: true, planId });
      expect(a.kind).toBe('no_results');
      if (a.kind !== 'no_results') continue;
      expect(a.message.startsWith(sentence)).toBe(true);
      expect(a.closest).toEqual([]);
      // Nothing more is fetched when the area is left out.
      expect(a.levelReached).toBe(1);
    }
    expect(tools.web.calls).toHaveLength(0);
  });
});

describe('a warned event shows the caution', () => {
  it('with a venue, and with none', async () => {
    const { s, hooks } = staff();
    const { finder, tools } = setup(hooks);
    const first = await finder.ask(user('a'), 'live jazz this weekend');
    expect(first.kind).toBe('options');
    // The event record carries the notice (the API's catalogue puts it there for every warned event);
    // the first event has no venue at all.
    const source = tools.events as unknown as { get: (id: string) => Promise<{ id: string; notices?: string[]; venueId?: string } | undefined> };
    const original = source.get.bind(source);
    let n = 0;
    source.get = async (id) => {
      const e = await original(id);
      return e ? { ...e, venueId: n++ === 0 ? undefined : e.venueId, notices: [WARN] } : e;
    };
    s.version = 'v1';
    const warned = await finder.ask(user('b'), 'live jazz this weekend');
    expect(warned.kind).toBe('options');
    const events = (warned as Extract<FinderAnswer, { kind: 'options' }>).options.filter((o) => o.kind === 'event');
    expect(events.length).toBeGreaterThan(0);
    for (const o of events) expect(o.cautions).toContain(WARN);
    expect(titles(warned).length).toBeGreaterThan(0);
  });
});

describe('only the named area is hidden (neighbours are searched too)', () => {
  /** Staff state where only Westlands is hidden; the tools drop that area's records, as the real catalogue does. */
  function onlyWestlands(hide: string[] = ['westlands']) {
    const { s, hooks } = staff();
    for (const h of hide) s.hidden.add(h);
    const asked: string[][] = [];
    const hiddenArea = async (areas: string[]) => {
      asked.push(areas);
      return areas.length && areas.every((a) => s.hidden.has(a.toLowerCase()))
        ? { sentence: `I'm leaving ${areas[0]} out that day. ${MSG} Try Kilimani or Karen instead.`, reason: `${areas[0]}: ${MSG}` }
        : undefined;
    };
    const t = setup({ ...hooks, hiddenArea, liveWeb: true });
    dropHidden(t.tools, s.hidden);
    return { ...t, asked };
  }

  const external = (t: { tools: { web: { calls: unknown[] }; pages: { calls: unknown[] }; social: { calls: unknown[] } } }) =>
    t.tools.web.calls.length + t.tools.pages.calls.length + t.tools.social.calls.length;

  it('the message starts with the reason, nothing is from that area, nothing is fetched from the web', async () => {
    const t = onlyWestlands();
    const a = await t.finder.ask(user(), 'rooftop bar in Westlands', { rulesOnly: false });
    // The check is made on the area the person named, not on its neighbours.
    expect(t.asked[0]).toEqual(['Westlands']);
    expect(a.kind).toBe('options');
    if (a.kind !== 'options') return;
    expect(a.intro.startsWith("I'm leaving Westlands out that day.")).toBe(true);
    expect(a.intro).toContain(MSG);
    expect(a.options.length).toBeGreaterThan(0);
    expect(areasOf(a)).not.toContain('westlands');
    expect(external(t)).toBe(0);
  });

  it('find_things: the same, with the reason first and no live search', async () => {
    const t = onlyWestlands();
    const a = await t.finder.ask(user(), 'drinks in Westlands tomorrow night');
    expect(t.asked[0]).toEqual(['Westlands']);
    expect(a.kind).toBe('options');
    if (a.kind !== 'options') return;
    expect(a.intro.startsWith("I'm leaving Westlands out that day.")).toBe(true);
    expect(areasOf(a)).not.toContain('westlands');
    expect(external(t)).toBe(0);
  });

  it('nothing hidden, or only a neighbour hidden: the answer for the named area is as before, with no reason sentence', async () => {
    for (const hide of [[], ['parklands']]) {
      const t = onlyWestlands(hide);
      const a = await t.finder.ask(user(`u_${hide.length}`), 'rooftop bar in Westlands');
      expect(a.kind).toBe('options');
      if (a.kind !== 'options') continue;
      expect(a.intro).not.toMatch(/leaving/i);
      expect(a.intro).not.toContain(MSG);
      if (hide.length) expect(areasOf(a)).not.toContain('parklands');
      else expect(areasOf(a)).toContain('parklands');
    }
  });
});

describe('a warned event with no place, when the catalogue\'s get returns no notices', () => {
  it('find_things: the card shows the caution once', async () => {
    const { s, hooks } = staff();
    const { finder, tools } = setup(hooks);
    // Every event is warned and has no venue; `events.get` never carries notices (the real one does not).
    const source = tools.events as unknown as { get: (id: string) => Promise<{ id: string; notices?: string[]; venueId?: string } | undefined> };
    const original = source.get.bind(source);
    source.get = async (id) => {
      const e = await original(id);
      return e ? { ...e, venueId: undefined, notices: undefined } : e;
    };
    const base = await finder.ask(user('a'), 'live jazz tomorrow night', { rulesOnly: true });
    expect(base.kind).toBe('options');
    const baseEvents = (base as Extract<FinderAnswer, { kind: 'options' }>).options.filter((o) => o.kind === 'event');
    expect(baseEvents.length).toBeGreaterThan(0);
    for (const e of baseEvents) s.warned.add((e.area ?? '').toLowerCase());
    s.version = 'v1';
    const warned = await finder.ask(user('b'), 'live jazz tomorrow night', { rulesOnly: true });
    expect(warned.cached).toBe(false);
    const events = (warned as Extract<FinderAnswer, { kind: 'options' }>).options.filter((o) => o.kind === 'event');
    expect(events.length).toBeGreaterThan(0);
    for (const o of events) expect(o.cautions.filter((c) => c === WARN)).toHaveLength(1);
  });

  it('a known event a live find led to (deep search): the caution shows', async () => {
    const { s, hooks } = staff();
    const { finder, tools } = setup(hooks, {}, { limits: V1_LIMITS });
    const source = tools.events as unknown as { findByTitle: (...a: unknown[]) => Promise<unknown>; get: (id: string) => Promise<unknown> };
    // The catalogue's records carry no notices; this one has no place. A live find (an Instagram post) names it.
    const stored = (await tools.events.search({ city: 'Nairobi', from: '2026-12-01T00:00:00+03:00', to: '2027-01-31T00:00:00+03:00' })).data[0]!;
    const known = { ...stored, area: 'Westlands', venueId: undefined, notices: undefined };
    let looked = 0;
    source.findByTitle = async () => { looked++; return known; };
    s.warned.add('westlands');
    const text = "who's playing at Altitude Lounge on Friday night?";
    const a = await finder.ask({ ...user('l3'), phoneVerified: true }, text);
    expect(a.kind).toBe('options');
    expect(looked).toBeGreaterThan(0);
    const shown = (a as Extract<FinderAnswer, { kind: 'options' }>).options.filter((o) => o.refId === known.id);
    expect(shown.length).toBe(1);
    expect(shown[0]!.cautions.filter((c) => c === WARN)).toHaveLength(1);
  });
});

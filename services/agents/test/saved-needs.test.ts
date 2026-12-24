/**
 * A saved food need that empties the answer is said, to the person who saved it and nobody else
 * (walk pwalk2, M2). Every person and place is made up. The clock is Thursday 3 Dec 2026, 14:00 in Nairobi.
 */
import { describe, expect, it } from 'vitest';
import { EVAL_NOW } from '../eval/cases.js';
import { buildRecordings } from '../eval/run.js';
import { AuditLog } from '../src/audit/log.js';
import { PLACES } from '../src/fixtures/places.js';
import type { FinderAnswer } from '../src/finder/answer.js';
import { verifyCards } from '../src/finder/level1.js';
import { Finder } from '../src/finder/router.js';
import { FixtureProvider } from '../src/model/fixture-provider.js';
import { MockEvents, MockPlaces, MockThings, createMockTools } from '../src/tools/mocks/index.js';
import { NO_LIMITS, type HardLimits, type Place, type UserContext } from '../src/types.js';
import { ManualClock } from '../src/util/clock.js';
import { CounterIds } from '../src/util/ids.js';

const member = (limits: Partial<HardLimits> = {}, over: Partial<UserContext> = {}): UserContext => ({
  userId: 'u_made_up', city: 'Nairobi', channel: 'web', limits: { ...NO_LIMITS, ...limits }, signedIn: true, phoneVerified: true, ...over,
});
/** No made-up place says which diets it serves, as in the walk; `but` changes some of them. */
const unmarked = (but: (p: Place) => Partial<Place> = () => ({})) => PLACES.map((p) => ({ ...p, diet: [], ...but(p) }));

function finderOn(places: Place[] = unmarked()) {
  const clock = new ManualClock('2026-12-03T11:00:00Z');
  const ids = new CounterIds();
  const audit = new AuditLog(clock);
  const mock = createMockTools(clock, ids);
  const tools = { ...mock, places: new MockPlaces(places), events: new MockEvents(), things: new MockThings(clock, { places: new MockPlaces(places) }) };
  return { finder: new Finder({ model: new FixtureProvider({}), tools, clock, ids, audit, liveWeb: false }), audit };
}
const said = (a: FinderAnswer) => (a.kind === 'no_results' ? { message: a.message, savedNeeds: a.savedNeeds } : { kind: a.kind });

const OLD_PATH = 'dinner in Westlands';
const EXPLORE_PATH = 'dinner in Westlands tonight';

describe('a saved food need leaves nothing', () => {
  it.each([OLD_PATH, EXPLORE_PATH])('says the need was used and nothing is confirmed for it: %s', async (text) => {
    const { finder } = finderOn();
    expect((await finder.ask(member({}, { userId: 'u_none' }), text)).kind).toBe('options');
    const a = said(await finder.ask(member({ diet: ['halal'] }), text));
    expect(a.savedNeeds).toEqual(['Halal']);
    expect(a.message).toMatch(/^I used your saved food need: Halal\. Nothing on our list for food in Westlands( tonight)? is confirmed for it\./);
    expect(a.message).toContain('change your saved food need');
    expect(a.message).not.toMatch(/Nothing on our list yet|couldn't find/);
  });

  it('names every saved need, in plain words', async () => {
    const { finder } = finderOn();
    const a = said(await finder.ask(member({ diet: ['gluten_free'], allergies: ['tree_nut'], noAlcohol: true }), OLD_PATH));
    expect(a.savedNeeds).toEqual(['Gluten-free', 'No tree nuts', 'No alcohol']);
    expect(a.message).toMatch(/^I used your saved food needs: Gluten-free, No tree nuts, No alcohol\. .* is confirmed for them\./);
  });

  it('still shows the closest confirmed place, and keeps the words when the card check drops it', async () => {
    const { finder } = finderOn(unmarked((p) => (p.area === 'Karen' && p.category === 'food' ? { diet: ['halal'] } : {})));
    const a = await finder.ask(member({ diet: ['halal'] }), OLD_PATH);
    if (a.kind !== 'no_results') throw new Error(a.kind);
    expect(a.closest.length).toBeGreaterThan(0);
    expect(a.message).toMatch(/^I used your saved food need: Halal\..* Closest on our list: /);
    const { answer } = verifyCards({ ...a, closest: a.closest.map((o) => ({ ...o, refId: '' })) });
    expect(said(answer).message).toMatch(/^I used your saved food need: Halal\./);
    expect(said(answer).savedNeeds).toEqual(['Halal']);
  });
});

describe('the web found something, and only the saved need left it out', () => {
  const live = () => {
    const clock = new ManualClock(EVAL_NOW);
    const ids = new CounterIds();
    return new Finder({ model: new FixtureProvider({ ...buildRecordings() }), tools: createMockTools(clock, ids), clock, ids, audit: new AuditLog(clock) });
  };
  it('says so', async () => {
    expect((await live().ask(member(), 'bowling in Nairobi')).kind).toBe('options');
    const a = said(await live().ask(member({ diet: ['halal'] }), 'bowling in Nairobi'));
    expect(a.savedNeeds).toEqual(['Halal']);
    expect(a.message).toMatch(/^I used your saved food need: Halal\./);
  });
});

describe('the need is not blamed when it is not the reason', () => {
  it('nothing is there without the need either', async () => {
    const { finder } = finderOn([]);
    const a = said(await finder.ask(member({ diet: ['halal'] }), OLD_PATH));
    expect(a.savedNeeds).toBeUndefined();
    expect(a.message).toMatch(/^Nothing on our list yet for food in Westlands/);
  });

  it('the need was typed, not saved', async () => {
    const { finder } = finderOn();
    const a = said(await finder.ask(member(), 'halal dinner in Westlands'));
    expect(a.savedNeeds).toBeUndefined();
    expect(a.message).not.toContain('saved');
  });
});

describe('only the person who saved the need is told', () => {
  it.each([OLD_PATH, EXPLORE_PATH])('not in a Plan, whoever asked first: %s', async (text) => {
    const { finder } = finderOn();
    const mine = said(await finder.ask(member({ diet: ['halal'] }), text));
    expect(mine.savedNeeds).toEqual(['Halal']);
    // The same limits, for a Plan: a saved answer of one member must not be served here.
    const plan = said(await finder.ask(member({ diet: ['halal'] }), text, { planId: 'plan_1' }));
    expect(JSON.stringify(plan)).not.toMatch(/halal|saved|food need/i);
  });

  it('not on WhatsApp, where the thread can be a group', async () => {
    const { finder } = finderOn();
    const a = said(await finder.ask(member({ diet: ['halal'] }, { channel: 'whatsapp' }), OLD_PATH));
    expect(JSON.stringify(a)).not.toMatch(/halal|saved|food need/i);
  });

  it('not to a second person whose typed words make the same search', async () => {
    const { finder } = finderOn();
    await finder.ask(member({ diet: ['halal'] }), 'halal dinner in Westlands');
    await finder.ask(member({ diet: ['halal'] }), OLD_PATH);
    const b = said(await finder.ask(member({}, { userId: 'u_other' }), 'halal dinner in Westlands'));
    expect(JSON.stringify(b)).not.toMatch(/saved/i);
  });

  it('the run log does not hold the need', async () => {
    const { finder, audit } = finderOn();
    await finder.ask(member({ diet: ['halal'] }), OLD_PATH);
    expect(JSON.stringify(audit)).not.toMatch(/halal/i);
  });
});

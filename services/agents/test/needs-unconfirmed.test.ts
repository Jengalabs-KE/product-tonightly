/**
 * A food need that leaves no result in an area never reads as "there is no food there": the words say
 * no place is confirmed for it yet, and the places to check are offered (walk pwalk9, M8).
 * Every person and place is made up. The clock is Thursday 3 Dec 2026, 14:00 in Nairobi.
 */
import { describe, expect, it } from 'vitest';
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
const unmarked = (but: (p: Place) => Partial<Place> = () => ({})) => PLACES.map((p) => ({ ...p, diet: [], ...but(p) }));

function finderOn(places: Place[] = unmarked()) {
  const clock = new ManualClock('2026-12-03T11:00:00Z');
  const ids = new CounterIds();
  const mock = createMockTools(clock, ids);
  const tools = { ...mock, places: new MockPlaces(places), events: new MockEvents(), things: new MockThings(clock, { places: new MockPlaces(places) }) };
  return new Finder({ model: new FixtureProvider({}), tools, clock, ids, audit: new AuditLog(clock), liveWeb: false });
}
function none(a: FinderAnswer) {
  if (a.kind !== 'no_results') throw new Error(a.kind);
  return a;
}
const check = (a: ReturnType<typeof none>) => a.toCheck ?? [];
const areaOf = (title: string) => PLACES.find((p) => p.name === title)?.area;

const OLD_PATH = 'Halal dinner in Westlands';
const EXPLORE_PATH = 'Halal dinner in Westlands tonight';

describe('a typed food need leaves nothing in an area', () => {
  it.each([OLD_PATH, EXPLORE_PATH])('says no place is confirmed for it yet and offers places to check: %s', async (text) => {
    const a = none(await finderOn().ask(member(), text));
    expect(a.message).toMatch(/^No place on our list for food in Westlands( tonight)? is confirmed halal yet\./);
    expect(a.message).not.toMatch(/Nothing on our list yet|couldn't find/);
    expect(check(a).length).toBeGreaterThan(0);
    // `closest` only ever holds what fits the limits.
    expect(a.closest).toEqual([]);
    // "Tonight" goes through Explore, which may add a neighbouring area: every place is named with its own.
    expect(check(a).map((o) => areaOf(o.title))).toContain('Westlands');
    for (const o of check(a)) {
      expect(o.cautions).toContain('Halal not confirmed. Ask them first.');
      expect(a.message).toContain(`${o.title} (${areaOf(o.title)})`);
    }
    expect(a.message).toContain('Places to check with them first: ');
    expect(a.savedNeeds).toBeUndefined();
  });

  it('keeps a confirmed place elsewhere, after the ones to check', async () => {
    const a = none(await finderOn(unmarked((p) => (p.area === 'Karen' && p.category === 'food' ? { diet: ['halal'] } : {}))).ask(member(), OLD_PATH));
    expect(areaOf(check(a)[0]!.title)).toBe('Westlands');
    expect(a.closest.map((o) => areaOf(o.title))).toContain('Karen');
    for (const o of a.closest) expect(o.cautions).not.toContain('Halal not confirmed. Ask them first.');
    expect(a.message).toMatch(/ Closest on our list: .*\(Karen\)/);
  });

  it('never offers a place whose menu is flagged for a named allergy', async () => {
    const a = none(await finderOn(unmarked((p) => (p.area === 'Westlands' ? { allergenNotes: ['nuts in most dishes'] } : {}))).ask(member(), 'halal dinner in Westlands, nut allergy'));
    expect(a.message).toMatch(/is confirmed halal and free of nuts yet\./);
    expect([...check(a), ...a.closest].filter((o) => areaOf(o.title) === 'Westlands')).toEqual([]);
  });

  it('the card check never turns it back into "nothing on our list"', async () => {
    const a = none(await finderOn().ask(member(), OLD_PATH));
    const some = none(verifyCards({ ...a, toCheck: check(a).map((o, i) => (i ? o : { ...o, refId: '' })) }).answer);
    expect(some.message).not.toContain(check(a)[0]!.title);
    expect(some.message).toMatch(/is confirmed halal yet\./);
    const all = none(verifyCards({ ...a, toCheck: check(a).map((o) => ({ ...o, refId: '' })) }).answer);
    expect(all.message).toMatch(/^No place on our list for food in Westlands is confirmed halal yet\./);
    expect(all.message).not.toContain('Places to check');
    expect(all.toCheck).toEqual([]);
  });

  it('is said as before when nothing is there without the need either', async () => {
    const a = none(await finderOn([]).ask(member(), OLD_PATH));
    expect(a.message).toMatch(/^Nothing on our list yet for food in Westlands/);
  });
});

describe('a saved food need leaves nothing in an area', () => {
  it('offers the places to check to its owner', async () => {
    const a = none(await finderOn().ask(member({ diet: ['halal'] }), 'dinner in Westlands'));
    expect(a.savedNeeds).toEqual(['Halal']);
    expect(a.message).toMatch(/^I used your saved food need: Halal\..*Places to check with them first: /);
    expect(check(a)[0]!.cautions).toContain('Halal not confirmed. Ask them first.');
  });

  it.each([{ planId: 'plan_1' }, {}])('never names it to a group, and still does not say there is no food: %o', async (opts) => {
    const channel = 'planId' in opts ? 'web' : 'whatsapp';
    const finder = finderOn();
    await finder.ask(member(), OLD_PATH); // a typed answer saved first must not be served to the group
    const a = none(await finder.ask(member({ diet: ['halal'] }, { channel }), 'dinner in Westlands', opts));
    expect(a.message).toMatch(/^No place on our list for food in Westlands is confirmed to fit yet\./);
    expect(check(a).length).toBeGreaterThan(0);
    expect(JSON.stringify([a.message, check(a).map((o) => o.cautions)])).not.toMatch(/halal|saved|food need/i);
  });
});

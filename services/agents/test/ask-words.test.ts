/**
 * Tilly's words are true and plain (walk, pwfix2): food names are words, no offer we can't keep, a budget is
 * called a budget, and "something cheaper" keeps the search. Every person is made up.
 */
import { describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/log.js';
import { PLACES } from '../src/fixtures/places.js';
import type { FinderAnswer } from '../src/finder/answer.js';
import { NOTHING_YET } from '../src/finder/level1.js';
import { Finder, refine } from '../src/finder/router.js';
import { FixtureProvider } from '../src/model/fixture-provider.js';
import { MockEvents, MockPlaces, MockThings, createMockTools } from '../src/tools/mocks/index.js';
import { NO_LIMITS, type HardLimits, type UserContext } from '../src/types.js';
import { ManualClock } from '../src/util/clock.js';
import { CounterIds } from '../src/util/ids.js';

const person = (limits: Partial<HardLimits> = {}, over: Partial<UserContext> = {}): UserContext => ({
  userId: 'u_made_up', city: 'Nairobi', channel: 'web', limits: { ...NO_LIMITS, ...limits }, signedIn: true, phoneVerified: true, ...over,
});
function finder() {
  const clock = new ManualClock('2026-12-03T11:00:00Z');
  const ids = new CounterIds();
  const mock = createMockTools(clock, ids);
  const places = new MockPlaces(PLACES);
  const tools = { ...mock, places, events: new MockEvents(), things: new MockThings(clock, { places }) };
  return new Finder({ model: new FixtureProvider({}), tools, clock, ids, audit: new AuditLog(clock), liveWeb: false });
}
const words = (a: FinderAnswer) => JSON.stringify(a);

describe('plain food names', () => {
  it('says tree nuts, never a code', async () => {
    const a = await finder().ask(person({ allergies: ['tree_nut'] }), 'dinner in Westlands');
    expect(words(a)).not.toContain('tree_nut');
    expect(words(a)).not.toMatch(/tree nut(?!s)/i);
  });
});

describe('no offer to tell you later', () => {
  it.each(['sushi in Karen', 'bowling in Karen tonight'])('nothing found: %s', async (text) => {
    const a = await finder().ask(person(), text);
    expect(a.kind).toBe('no_results');
    expect(words(a)).not.toMatch(/tell you if one/i);
  });
  it('the fallback line too', () => {
    expect(NOTHING_YET).toBe('Nothing on our list yet for that. Try another area or day.');
  });
});

describe('what left places out', () => {
  const leftOut = async (who: UserContext, text: string) => {
    const a = await finder().ask(who, text);
    return a.kind === 'options' ? a.leftOut : (a as { leftOut?: string }).leftOut;
  };
  it('only a typed budget: the budget, not needs', async () => {
    const line = await leftOut(person({}, { signedIn: false }), 'dinner in Westlands under 1500');
    expect(line).toMatch(/^Left out \d+ places? that (is|are) over your budget\.$/);
  });
  it('a saved need and no budget: needs', async () => {
    const line = await leftOut(person({ noAlcohol: true }), 'somewhere in Westlands');
    expect(line).toMatch(/fits? your needs\.$/);
  });
  it('both: both', async () => {
    const line = await leftOut(person({ noAlcohol: true }), 'somewhere in Westlands under 1500');
    expect(line).toMatch(/fits? your budget or needs\.$/);
  });
});

describe('something cheaper', () => {
  const before = { area: 'Westlands', categories: ['food'], tags: ['sushi'], budgetMaxKes: 2000 } as unknown as Parameters<typeof refine>[0];
  it.each(['something cheaper', 'Something cheaper please', 'anything cheaper?', 'cheaper.'])('%s keeps the search and lowers the budget', (t) => {
    expect(refine(before, t)).toMatchObject({ area: 'Westlands', categories: ['food'], tags: ['sushi'], budgetMaxKes: 1400 });
  });
  it('another sentence is a new Ask', () => {
    expect(refine(before, 'something cheaper in Karen')).toBeUndefined();
  });
});

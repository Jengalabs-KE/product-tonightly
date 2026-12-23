/**
 * PF29: the word rules on Swahili, Sheng and mixed Asks: money, "cheap", a part of the day, "not
 * this" and "after the club". Each rule has the cases it must read and the ones it must leave alone.
 */
import { describe, expect, it } from 'vitest';
import { EVAL_NOW } from '../eval/cases.js';
import { AuditLog } from '../src/audit/log.js';
import { Finder } from '../src/finder/router.js';
import { budgetFromText, noAlcoholFromText, ruleParse, withExploreWords } from '../src/finder/rules.js';
import { FixtureProvider } from '../src/model/fixture-provider.js';
import { createMockTools } from '../src/tools/mocks/index.js';
import { NO_LIMITS, type UserContext } from '../src/types.js';
import { ManualClock } from '../src/util/clock.js';
import { CounterIds } from '../src/util/ids.js';

describe('money said in Swahili or Sheng', () => {
  it.each([
    ['niko na budget ya 1000, wapi naeza kula Kili', 1000],
    ['bajeti yetu ni 1500, dinner Kilimani', 1500],
    ['bajeti ya 2k', 2000],
    ['budget yangu ni 800', 800],
    ['niko na 800 bob, naeza kula wapi', 800],
    ['tuko na 3k, tuende wapi', 3000],
    ['isiyozidi 1200 kwa kichwa', 1200],
  ])('%s', (text, kes) => expect(budgetFromText(text)).toBe(kes));

  it.each(['tuko na 10', 'tuko na 12 watu', 'nina miaka 17', 'niko na 200 people', 'budget ya watu 100', 'we have 800 friends'])('is not money: %s', (text) =>
    expect(budgetFromText(text)).toBeUndefined(),
  );
});

describe('"cheap" in Swahili or Sheng', () => {
  it.each(['chakula cha bei poa tao', 'tunataka chakula cha bei nafuu', 'chakula bei rahisi Westlands', 'kula mahali sio ghali'])('%s is cheap eats', (text) =>
    expect(ruleParse(text).tags).toContain('cheap_eats'),
  );

  it.each(['vinywaji bei poa', 'nyama choma bei poa', 'karaoke bei poa', 'sinema bei poa', 'good food in Karen'])('%s does not add it', (text) =>
    expect(ruleParse(text).tags).not.toContain('cheap_eats'),
  );
});

describe('a part of the day with no day word', () => {
  it.each([
    ['rooftop ya kunywa jioni hii Upperhill', 'evening'],
    ['kahawa na wifi Westlands mchana', 'afternoon'],
    ['tukutane alasiri kwa kahawa', 'afternoon'],
  ])('%s is today', (text, partOfDay) => expect(ruleParse(text).when).toEqual({ kind: 'today', partOfDay }));

  it('keeps the day that is named', () => {
    expect(ruleParse('brunch kesho mchana').when).toEqual({ kind: 'tomorrow', partOfDay: 'afternoon' });
    expect(ruleParse('pizza Jumamosi jioni').when).toEqual({ kind: 'weekday', weekday: 'saturday', partOfDay: 'evening' });
  });

  it.each(['chakula cha mchana Kilimani', 'chakula cha jioni Karen', 'habari za mchana, nataka pizza', 'morning yoga', 'evening drinks in Westlands'])('%s names no day', (text) =>
    expect(ruleParse(text).when).toBeUndefined(),
  );
});

describe('"not this"', () => {
  it.each([
    ['sio rooftop, nataka bar ya kawaida Westlands', ['rooftop'], ['drinks']],
    ['a bar in Westlands but not a rooftop', ['rooftop'], ['drinks']],
    ['dinner in Westlands, no sushi please', ['sushi'], ['food']],
    ['chakula Parklands, sio indian', ['indian'], ['food']],
    ['sitaki karaoke, tafuta sherehe usiku huu', ['karaoke'], []],
    ["I don't want pizza, food in Kilimani", ['pizza'], ['food']],
    ['bar bila karaoke wala amapiano', ['karaoke', 'amapiano'], ['drinks']],
    ['drinks but no rooftops', ['rooftop'], ['drinks']],
  ])('%s', (text, avoid, categories) => {
    const q = ruleParse(text);
    expect(q.avoidTags).toEqual(avoid);
    for (const t of avoid) expect(q.tags).not.toContain(t);
    expect(q.categories).toEqual(categories);
  });

  it('takes a venue word away without hiding anything by tag', () => {
    const q = ruleParse('chakula Karen, sio club');
    expect(q.categories).toEqual(['food']);
    expect(q.avoidTags).toBeUndefined();
  });

  it('drops "kids" and "wifi" without hiding every place that has them', () => {
    expect(ruleParse('bar in Kilimani, no kids').tags).toEqual([]);
    expect(ruleParse('bar in Kilimani, no kids').avoidTags).toBeUndefined();
    expect(ruleParse('coffee, no wifi needed').avoidTags).toBeUndefined();
  });

  it.each(['why not rooftop drinks tonight', 'if not rooftop then karaoke', 'si tuende karaoke', 'not only pizza but sushi', 'no, rooftop is fine', 'no more than 2000 for pizza', 'sio mbaya, rooftop', 'karaoke or not, karaoke', 'pizza, no walk-ins', 'no idea, somewhere with karaoke', 'no parking needed'])(
    '%s asks for it',
    (text) => expect(ruleParse(text).avoidTags).toBeUndefined(),
  );

  it('leaves the diet and allergy words alone', () => {
    expect(ruleParse('sili nyama, nataka chakula').diet).toEqual(['vegetarian']);
    expect(ruleParse('no nuts please, dinner').allergies).toEqual(['nuts']);
    expect(ruleParse('dinner, no meat').diet).toEqual(['vegetarian']);
  });

  it('holds when a model read the Ask and kept the word', () => {
    const q = withExploreWords({ ...ruleParse('bar in Westlands'), tags: ['rooftop'] }, 'bar in Westlands, sio rooftop');
    expect(q.tags).toEqual([]);
    expect(q.avoidTags).toEqual(['rooftop']);
  });

  it('keeps a rooftop out of what the finder answers', async () => {
    const clock = new ManualClock(EVAL_NOW);
    const ids = new CounterIds();
    const user: UserContext = { userId: 'u1', city: 'Nairobi', channel: 'app', limits: NO_LIMITS, signedIn: true, phoneVerified: false };
    const titles = async (text: string) => {
      const finder = new Finder({ model: new FixtureProvider({}), tools: createMockTools(clock, ids), clock, ids, audit: new AuditLog(clock), liveWeb: false });
      const a = await finder.ask(user, text, { rulesOnly: true });
      return a.kind === 'options' ? a.options.map((o) => o.title) : a.kind === 'no_results' ? a.closest.map((o) => o.title) : [];
    };
    const rooftops = ['Skyline 14', 'Altitude Lounge', 'Cloud Nine Terrace', 'Sundowner Deck'];
    expect((await titles('drinks in Westlands rooftop')).some((t) => rooftops.includes(t))).toBe(true);
    const without = await titles('drinks in Westlands, sio rooftop');
    expect(without.length).toBeGreaterThan(0);
    for (const t of without) expect(rooftops).not.toContain(t);
  });
});

describe('"after the club"', () => {
  it('is when, not what, for food', () => {
    for (const t of ['late night food after the club in Westlands', 'chakula baada ya club', 'somewhere to eat after clubbing']) expect(ruleParse(t).categories, t).toEqual(['food']);
  });

  it('is left alone when it is all there is to go on, and "after party" is a party', () => {
    expect(ruleParse('where to go after the club').categories).toEqual(['nightlife']);
    expect(ruleParse('after party drinks').tags).toContain('party');
  });
});

describe('not drinking, in Swahili', () => {
  it('takes "pombe" with it, so it is not read as wanting drinks', () => {
    const t = 'hatunywi pombe, tunataka chakula Kileleshwa kesho';
    expect(ruleParse(t).categories).toEqual(['food']);
    expect(noAlcoholFromText(t)).toBe(true);
  });
});

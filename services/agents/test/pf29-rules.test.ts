/**
 * PF29: the word rules on Swahili, Sheng and mixed Asks: money, "cheap", a part of the day, "not
 * this" and "after the club". Each rule has the cases it must read and the ones it must leave alone.
 */
import { describe, expect, it } from 'vitest';
import { EVAL_NOW } from '../eval/cases.js';
import { AuditLog } from '../src/audit/log.js';
import { suggestBooking } from '../src/booking/assistant.js';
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

describe('a wish that sounds like a refusal', () => {
  const wishes = [
    "can't say no to sushi",
    'who says no to pizza',
    "I'd never say no to karaoke",
    'nobody is saying no to jazz',
    "don't skip the comedy",
    'do not avoid rooftops, we love them',
    'no need to skip the karaoke',
    'no party without jazz',
    'no bar without karaoke',
    'we cannot go out without karaoke',
    "I can't do a Friday without amapiano",
    'never without pizza',
    'hatuwezi kwenda bila karaoke',
    'hakuna sherehe bila amapiano',
    'is there no rooftop bar in Westlands?',
    "isn't there no karaoke around here?",
    "We don't need a rooftop, any bar is fine",
    "I don't want to skip the jazz",
  ];

  it.each(wishes)('%s hides nothing', (text) => {
    expect(ruleParse(text).avoidTags).toBeUndefined();
    const model = { ...ruleParse('bar in Westlands'), tags: ['rooftop', 'karaoke', 'sushi', 'pizza', 'jazz', 'comedy'] };
    const q = withExploreWords(model, text);
    expect(q.avoidTags).toBeUndefined();
    expect(q.tags).toEqual(model.tags);
  });

  it.each([
    ['sio rooftop', 'rooftop'],
    ['no karaoke', 'karaoke'],
    ['bar bila karaoke', 'karaoke'],
    ['not a rooftop please', 'rooftop'],
    ["I can't drive, so no karaoke", 'karaoke'],
    ['skip the comedy tonight', 'comedy'],
    ['avoid rooftops', 'rooftop'],
    ['drinks in town without karaoke', 'karaoke'],
    ['we do not like jazz', 'jazz'],
    ["not sure where but no sushi", 'sushi'],
  ])('%s is still a refusal', (text, tag) => expect(ruleParse(text).avoidTags).toEqual([tag]));
});

describe('the lowest budget said wins', () => {
  it.each([
    ['niko na 5k, max 1k each', 1000],
    ['tuko na 10k, 1500 max each', 1500],
    ['nina 6000 bob, up to ksh 1,000 per person', 1000],
    ['niko na 20 bob, max 1k each', 1000],
    ['niko na 800 bob, under 2000', 800],
    ['under 3000, max 1500 each', 1500],
    ['budget 5k but 700 max a head', 700],
    ['tuna 9000 bob, chini ya 1200, max 2k each', 1200],
  ])('%s', (text, kes) => expect(budgetFromText(text)).toBe(kes));
});

describe('a part of the day beside a date the rules cannot read', () => {
  it.each([
    'tarehe 31 jioni, sherehe',
    'December 31 jioni',
    '31 December mchana',
    'mwezi ujao jioni',
    'siku ya krismasi mchana',
    'jioni ya tarehe 5',
    '31st jioni',
    'alasiri 24',
    'Desemba mchana',
    'mchana mwema',
    'jioni njema, nataka pizza',
  ])('%s sets no day', (text) => expect(ruleParse(text).when).toBeUndefined());

  it('a table on a date asks for the time', () => {
    const venues = [{ placeId: 'p', name: 'Demo Choma Garden', kind: 'Nyama choma', area: 'Kilimani', tags: ['nyama_choma'], pricePerHeadMinor: 90_000, currency: 'KES' }];
    const s = suggestBooking({ text: 'meza ya watu 4 tarehe 31 jioni', venues, now: new Date(EVAL_NOW) });
    expect(s.draft).toBeNull();
    expect(s.missing).toEqual(['time']);
  });

  it.each(['leo jioni', 'jioni', 'jioni hii','meza ya watu 4 jioni', 'jioni saa 2', 'saa 12 jioni'])('%s is today', (text) =>
    expect(ruleParse(text).when).toEqual({ kind: 'today', partOfDay: 'evening' }),
  );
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

/**
 * The Explore words, read by rules alone in English, Swahili and Sheng: "with kids", outdoors, a
 * price, "free" and "date idea". Each Ask becomes the one Explore request; no model is called.
 * The clock is Thursday 3 Dec 2026, 14:00 in Nairobi, so "Saturday" is 5 Dec and "Friday" is 4 Dec.
 */
import { describe, expect, it } from 'vitest';
import { ExploreRequestSchema, type ExploreRequest } from '../src/finder/explore.js';
import { toExploreRequest } from '../src/finder/query.js';
import { SOFT_TAGS, dateIdeaFromText, exploreWordsFromText, freeFromText, kidsFromText, ruleParse, searchable, settingFromText, withExploreWords } from '../src/finder/rules.js';
import { NAIROBI } from '../src/util/clock.js';

const NOW = new Date('2026-12-03T11:00:00Z');
const ask = (text: string): ExploreRequest => toExploreRequest(ruleParse(text), NOW, NAIROBI, { city: 'Nairobi' });

describe('"something to do Saturday afternoon with kids, outdoors, under 1,500"', () => {
  const asks: [string, string][] = [
    ['English', 'something to do Saturday afternoon with kids, outdoors, under 1,500'],
    ['Swahili', 'kitu cha kufanya Jumamosi mchana na watoto, nje, chini ya 1500'],
    ['Sheng', 'vitu za kudo Sato arvo na watoi, nje, budget 1.5k'],
  ];
  it.each(asks)('%s', (_lang, text) => {
    const r = ask(text);
    expect(r.window).toBe('day');
    expect(r.date).toBe('2026-12-05');
    expect(r.dayParts).toEqual(['afternoon']);
    expect(r.kinds).toContain('activity');
    expect(r.filters).toEqual({ kids: true, setting: 'outdoor', pricePerHeadMax: 1500 });
    expect(r.source).toBe('tilly');
    expect(r.for).toBe('me');
    expect(ExploreRequestSchema.safeParse(r).success).toBe(true);
  });

  it('is the same request in all three languages', () => {
    const [en, sw, sheng] = asks.map(([, text]) => ask(text));
    expect(sw).toEqual(en);
    expect(sheng).toEqual(en);
  });
});

describe('"date idea" is a tag, for two', () => {
  const asks: [string, string][] = [
    ['English', 'date idea for Friday evening'],
    ['Swahili', 'mahali pa kimapenzi Ijumaa jioni'],
    ['Sheng', 'place ya kuchill na dem wangu Furahiday jioni'],
  ];
  it.each(asks)('%s', (_lang, text) => {
    const q = ruleParse(text);
    expect(q.tags).toContain('date_idea');
    expect(q.partySize).toBe(2);
    const r = ask(text);
    expect(r.categories).toContain('date_idea');
    expect(r.filters.groupSize).toBe(2);
    expect([r.window, r.date, r.dayParts]).toEqual(['day', '2026-12-04', ['evening']]);
    // A date idea names no kind: places, events and things to do may all answer it.
    expect(r.kinds).toEqual(['place', 'event', 'activity']);
  });

  it('a group size the Ask gives wins over "for two"', () => {
    expect(ruleParse('date night for 4 on Friday').partySize).toBe(4);
  });

  it('orders results and never narrows them', () => {
    expect(SOFT_TAGS).toContain('date_idea');
  });

  it('is not read from other uses of "date"', () => {
    for (const text of ['what date is the jazz night', 'save the date for Saturday', 'up to date events this weekend']) expect(dateIdeaFromText(text), text).toBe(false);
  });
});

describe('"free" is `filters.free`', () => {
  const asks: [string, string][] = [
    ['English', 'free things to do today'],
    ['Swahili', 'mahali pa kupeleka watoto Jumapili asubuhi bila malipo'],
    ['Sheng', 'kuna form ya bure wikendi hii'],
  ];
  it.each(asks)('%s', (_lang, text) => {
    const r = ask(text);
    expect(r.filters.free).toBe(true);
    expect(r.filters.pricePerHeadMax).toBeUndefined();
  });

  it('reads the window and the kinds with it', () => {
    expect(ask('free things to do today')).toMatchObject({ window: 'today', kinds: ['place', 'activity'], filters: { free: true } });
    expect(ask('mahali pa kupeleka watoto Jumapili asubuhi bila malipo')).toMatchObject({ window: 'day', date: '2026-12-06', dayParts: ['morning'], filters: { kids: true, free: true } });
    expect(ask('kuna form ya bure wikendi hii')).toMatchObject({ window: 'weekend', kinds: ['place', 'event', 'activity'], filters: { free: true } });
    expect(ask('free events this weekend')).toMatchObject({ window: 'weekend', kinds: ['event'], filters: { free: true } });
  });

  it('is not read from "gluten-free", "free wifi" or "I am free on Saturday"', () => {
    for (const text of ['gluten-free dinner tonight', 'gluten free lunch in Karen', 'a bar with free wifi', 'free parking near Westlands', "I'm free on Saturday, what's on?", 'niko free Sato, form ni gani', 'feel free to pick anywhere', 'an alcohol-free night out']) {
      expect(freeFromText(text), text).toBe(false);
    }
    expect(ask('gluten-free dinner tonight').filters.free).toBeUndefined();
    expect(ruleParse('gluten-free dinner tonight').diet).toContain('gluten_free');
  });
});

describe('kids and the setting', () => {
  it('reads kids in three languages, and not when the Ask says no kids', () => {
    for (const text of ['somewhere for the kids on Sunday', 'mahali pa watoto Jumapili', 'place ya watoi Sato', 'a family-friendly brunch']) expect(kidsFromText(text), text).toBe(true);
    for (const text of ['dinner tonight, no kids', 'adults only rooftop', 'mahali bila watoto', 'a kid-free brunch']) expect(kidsFromText(text), text).toBe(false);
  });

  it('reads outdoors and indoors, and neither when both or none are said', () => {
    expect(settingFromText('something outdoors this weekend')).toBe('outdoor');
    expect(settingFromText('kitu cha kufanya nje kesho')).toBe('outdoor');
    expect(settingFromText('something indoors, it is a rainy day')).toBe('indoor');
    expect(settingFromText('kitu cha kufanya kwa ndani leo')).toBe('indoor');
    expect(settingFromText('indoor or outdoor, either is fine')).toBeUndefined();
    expect(settingFromText('dinner tonight')).toBeUndefined();
  });

  it('"out of town" is not outdoors and "ndani ya Westlands" is not indoors', () => {
    for (const text of ['a day trip out of town on Saturday', 'somewhere outside of Nairobi', 'mahali nje ya mji', 'nje ya tao Sato']) expect(settingFromText(text), text).toBeUndefined();
    for (const text of ['chakula ndani ya Westlands', 'lunch inside the mall']) expect(settingFromText(text), text).toBeUndefined();
  });
});

describe('things to do', () => {
  it('"something to do" is things to do and places; "what\'s on" is everything; "events" is events', () => {
    expect(exploreWordsFromText('something to do tomorrow').kinds).toEqual(['place', 'activity']);
    expect(exploreWordsFromText("what's on tonight").kinds).toEqual(['place', 'event', 'activity']);
    expect(exploreWordsFromText('form ni gani leo').kinds).toEqual(['place', 'event', 'activity']);
    expect(exploreWordsFromText('events tomorrow night').kinds).toEqual(['event']);
    expect(exploreWordsFromText('dinner in Karen').kinds).toEqual([]);
  });

  it('a named thing gives its kind and its tag', () => {
    expect(exploreWordsFromText('go-karting on Saturday')).toMatchObject({ thingKinds: ['active_and_sport'], tags: ['go_karting'], kinds: ['place', 'activity'] });
    expect(exploreWordsFromText('makumbusho kesho asubuhi')).toMatchObject({ thingKinds: ['sights_and_culture'], tags: ['museum'] });
    expect(exploreWordsFromText('dance class this weekend').kinds).toEqual(['event', 'activity']);
  });

  it('a walk-in table and a car park are not things to do', () => {
    expect(exploreWordsFromText('walk-in dinner near a car park').thingKinds).toEqual([]);
  });

  it('a kind or a filter alone is enough to search on', () => {
    expect(searchable(ruleParse('something to do tomorrow'))).toBe(true);
    expect(searchable(ruleParse('somewhere free on Sunday'))).toBe(true);
    expect(searchable(ruleParse('tomorrow'))).toBe(false);
  });
});

describe('"kesho kutwa" is the day after tomorrow', () => {
  it('is the date two days on, with no daytime part, in a rules parse', () => {
    const r = ask('sherehe kesho kutwa');
    expect(r.window).toBe('day');
    expect(r.date).toBe('2026-12-05');
    expect(r.dayParts).toBeUndefined();
    expect(ask('sherehe keshokutwa').date).toBe('2026-12-05');
  });

  it('keeps a real part of day: "kesho kutwa jioni"', () => {
    const r = ask('sherehe kesho kutwa jioni');
    expect(r.date).toBe('2026-12-05');
    expect(r.dayParts).toEqual(['evening']);
  });

  it('"kesho" alone is still tomorrow', () => {
    const r = ask('sherehe kesho');
    expect(r.window).toBe('tomorrow');
    expect(r.date).toBeUndefined();
  });

  it('bare "kutwa" adds no part of the day', () => {
    expect(ruleParse('sherehe kutwa').when?.partOfDay).toBeUndefined();
    expect(ruleParse('sherehe mchana kutwa').when?.partOfDay).toBe('day');
  });

  it('is fixed on a model parse that read it as tomorrow, and adds no daytime part', () => {
    const model = { ...ruleParse('sherehe kesho'), when: { kind: 'tomorrow' as const } };
    const q = withExploreWords(model, 'sherehe kesho kutwa');
    expect(q.when?.partOfDay).toBeUndefined();
    const r = toExploreRequest(q, NOW, NAIROBI, { city: 'Nairobi' });
    expect(r.window).toBe('day');
    expect(r.date).toBe('2026-12-05');
    expect(r.dayParts).toBeUndefined();
  });

  it('leaves a model parse that already has the right date alone', () => {
    const model = { ...ruleParse('sherehe'), when: { kind: 'date' as const, date: '2026-12-05' } };
    const q = withExploreWords(model, 'sherehe kesho kutwa');
    expect(q.when).toEqual({ kind: 'date', date: '2026-12-05' });
  });
});

describe('the Explore words are added to a parse that lacks them', () => {
  // A model's parse knows the day and the part of day, not the newer fields.
  const text = 'something to do Saturday afternoon with kids, outdoors, under 1,500';
  const bare = { ...ruleParse('Saturday afternoon'), budgetMaxKes: 1500 };

  it('adds kinds and filters, and gives the same request as the rules', () => {
    expect(bare.kinds).toBeUndefined();
    expect(bare.filters).toBeUndefined();
    const q = withExploreWords(bare, text);
    expect(q.kinds).toEqual(['place', 'activity']);
    expect(q.filters).toEqual({ kids: true, setting: 'outdoor' });
    expect(toExploreRequest(q, NOW, NAIROBI, { city: 'Nairobi' })).toEqual(ask(text));
  });

  it('never loosens a filter the parse already has', () => {
    const q = withExploreWords({ ...bare, filters: { kids: true, free: true } }, 'Saturday afternoon');
    expect(q.filters).toEqual({ kids: true, free: true });
  });

  it('adds the date idea tag and "for two"', () => {
    const q = withExploreWords(ruleParse('Friday evening'), 'date idea for Friday evening');
    expect(q.tags).toContain('date_idea');
    expect(q.partySize).toBe(2);
  });
});

/** "No bars" and its kin: a kind of place the person refuses is never what they asked for. Made-up Asks only. */
import { describe, expect, it } from 'vitest';
import { StructuredQuerySchema } from '../../src/finder/query.js';
import { asksNightlife, isRefused, ruleParse, searchable, withExploreWords } from '../../src/finder/rules.js';

const read = (text: string) => ruleParse(`${text} in Westlands tomorrow evening`);
const words = (text: string) => {
  const q = read(text);
  return [...q.categories, ...q.tags, ...(q.thingKinds ?? [])];
};
const place = (category: string, more: { subcategory?: string; tags?: string[]; title?: string } = {}) => ({ kind: 'place' as const, category, title: 'Made-up', ...more });
const bar = place('drinks');
const club = place('nightlife');
const food = place('food');

describe('a bar or a club that is refused', () => {
  it.each([
    'dinner, no bars', 'restaurants not bars', 'no bars please', 'dinner without a bar', 'anything but bars', 'anywhere but a pub', 'everywhere except bars',
    'somewhere that is not a bar', "somewhere that isn't a bar", 'somewhere that isn’t a pub', "we don't want a bar", "I don't want to go to a bar", 'not in a bar', 'dinner away from bars',
    'not into bars', 'avoid bars', 'dinner instead of a bar', 'dinner rather than a pub', 'anything other than bars', 'nobody wants a bar', 'dinner bila bar', 'si bar', 'sitaki bar',
    'no loud bars', 'no wine bars', 'no rooftop bars', 'NO BARS', 'dinner with wine, no bars', 'rooftop dinner, no bars',
  ])('%s: no bar', (text) => {
    const q = read(text);
    expect(q.categories).not.toContain('drinks');
    expect(isRefused(bar, q.avoid)).toBe(true);
    // A wine bar filed under stays is still a bar.
    expect(isRefused(place('hospitality', { subcategory: 'wine_bar' }), q.avoid)).toBe(true);
    expect(isRefused(food, q.avoid)).toBe(false);
  });

  it.each(['anything but clubs', 'dinner or anything but clubs', 'dinner, no clubs', 'not a club', 'without a nightclub', 'no night clubs', 'no lounges', "don't want clubbing", 'sio klabu', 'bila club', 'no dancing'])('%s: no club', (text) => {
    const q = read(text);
    expect(q.categories).not.toContain('nightlife');
    expect(isRefused(club, q.avoid)).toBe(true);
    expect(isRefused(food, q.avoid)).toBe(false);
  });

  it.each(['no bars or clubs', 'dinner, not a bar or a club', 'no bars, pubs or clubs', 'dinner without bars and clubs', 'neither bars nor clubs', 'dinner, no bars, no clubs', 'dinner, no bars, clubs', 'anything but bars and clubs'])('%s: neither', (text) => {
    const q = read(text);
    expect(asksNightlife(words(text))).toBe(false);
    expect([isRefused(bar, q.avoid), isRefused(club, q.avoid), isRefused(food, q.avoid)]).toEqual([true, true, false]);
  });

  it.each([
    ['bars, no clubs', 'drinks', club, bar],
    ['bars not clubs', 'drinks', club, bar],
    ['a night out, no clubs', 'drinks', club, bar],
    ['clubs, no bars', 'nightlife', bar, club],
    ['not a bar but a club', 'nightlife', bar, club],
    ['no bars, clubs please', 'nightlife', bar, club],
  ])('%s: only the other one', (text, wanted, no, yes) => {
    const q = read(text);
    expect(q.categories).toEqual([wanted]);
    expect([isRefused(no, q.avoid), isRefused(yes, q.avoid)]).toEqual([true, false]);
  });

  it('live music, no bars: the music stays asked, the bars go', () => {
    const q = read('live music, no bars');
    expect(q.tags).toEqual(['live_music']);
    expect(isRefused(bar, q.avoid)).toBe(true);
  });
});

describe('any other kind of place that is refused', () => {
  it.each([
    ['dinner, no sushi', 'sushi', place('food', { tags: ['sushi'] })],
    ['dinner, not Italian or Indian', 'italian', place('food', { tags: ['indian'] })],
    ['somewhere without karaoke', 'karaoke', place('nightlife', { tags: ['karaoke'] })],
    ['dinner, no nyama choma', 'nyama_choma', place('food', { tags: ['nyama_choma'] })],
    ['something to do, not a museum', 'museum', place('culture', { subcategory: 'museum' })],
    ['something to do, no cinema', 'cinema', { kind: 'activity' as const, category: 'shows_and_screens', title: 'Made-up Cinema' }],
    ['anything but a cafe', 'coffee', place('food', { tags: ['coffee'] })],
    ['bars, no restaurants', 'food', food],
    ['something to do, no events', 'events', { kind: 'event' as const, category: 'culture', title: 'Made-up' }],
  ])('%s', (text, word, gone) => {
    expect(words(text)).not.toContain(word);
    expect(isRefused(gone, read(text).avoid)).toBe(true);
  });

  it('no sushi restaurants: other restaurants stay', () => {
    const q = read('no sushi restaurants');
    expect(isRefused(food, q.avoid)).toBe(false);
    expect(isRefused(place('food', { tags: ['sushi'] }), q.avoid)).toBe(true);
  });

  it('no kids: family places are not asked for', () => {
    expect(words('dinner, no kids')).toEqual(['food']);
  });
});

describe('a "no" that refuses no kind of place', () => {
  it.each(['not just bars', 'not only bars', 'why not a bar', 'nothing but bars', "don't mind a bar", 'no, a bar please', 'a bar, not a loud bar', 'a bar, no cover charge', 'a bar with no beer', 'bars not too far', 'a bar with no food'])('%s: a bar is asked for', (text) => {
    const q = read(text);
    expect(q.categories).toContain('drinks');
    expect(isRefused(bar, q.avoid)).toBe(false);
  });
  it.each(['no sushi, pizza please', 'not sushi but pizza'])('%s: pizza is asked for', (text) => {
    const q = read(text);
    expect(q.tags).toEqual(['pizza']);
    expect(isRefused(place('food', { tags: ['pizza'] }), q.avoid)).toBe(false);
  });
  it.each(['not a juice bar', 'no book clubs', 'dinner', 'bars'])('%s: bars are not refused', (text) => {
    expect(isRefused(bar, read(text).avoid)).toBe(false);
  });
  it('limits typed with a "no" still hold', () => {
    expect(ruleParse('dinner, no nuts, no alcohol, no bars')).toMatchObject({ allergies: ['nuts'], noAlcohol: true, categories: ['food'] });
  });
});

describe('whoever read the Ask', () => {
  it('a model that missed the "no" is put right', () => {
    const model = StructuredQuerySchema.parse({ topic: 'going_out', categories: ['drinks', 'food'], tags: ['karaoke'] });
    const q = withExploreWords(model, 'dinner, no bars, no karaoke');
    expect(q.categories).toEqual(['food']);
    expect(q.tags).toEqual([]);
    expect(isRefused(bar, q.avoid)).toBe(true);
    expect(StructuredQuerySchema.safeParse(q).success).toBe(true);
  });
  it('a refusal alone is enough to search on', () => {
    expect(searchable(ruleParse('anything but clubs'))).toBe(true);
  });
});

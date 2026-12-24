/** Plain words for a bar or a club, read by the rules, and the Asks that name neither. Made-up Asks only. */
import { describe, expect, it } from 'vitest';
import { asksNightlife, ruleParse } from '../../src/finder/rules.js';

const read = (text: string) => ruleParse(`${text} in Westlands tomorrow evening`);
const asked = (text: string) => {
  const q = read(text);
  return asksNightlife([...q.categories, ...q.tags, ...(q.thingKinds ?? [])]);
};

describe('words that ask for a bar or a club', () => {
  it.each(['a bar', 'bars', 'a pub', 'pubs', 'a beer', 'beers', 'wine', 'wines', 'drinks', 'whisky', 'whiskey', 'gin', 'vodka', 'a brewery', 'breweries', 'a tavern'])('%s: drinks', (w) => {
    expect(read(w).categories).toContain('drinks');
  });

  it.each(['a club', 'clubs', 'nightclub', 'nightclubs', 'night club', 'clubbing', 'a night out', 'nights out', 'nightlife', 'a lounge', 'lounges', 'shisha', 'hookah', 'dancing', 'a DJ', 'DJs'])('%s: nightlife', (w) => {
    expect(read(w).categories).toContain('nightlife');
  });

  it('bars and clubs together: both', () => {
    expect([...read('bars and clubs').categories].sort()).toEqual(['drinks', 'nightlife']);
  });
});

describe('Asks that name neither', () => {
  it.each(['somewhere', 'date idea', 'dinner', 'something to do', 'a juice bar', 'juice bars', 'sushi bar', 'dancing lessons', 'a book club', 'dinner, no drinks', 'ginger tea'])('%s', (w) => {
    expect(asked(w)).toBe(false);
  });
});

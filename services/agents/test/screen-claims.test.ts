/** Tilly says only what our data or the page says (screen claims U5, U6, U12). Every name is made up. */
import { describe, expect, it } from 'vitest';
import { openIn, placeCard } from '../src/finder/explore.js';
import { extractFromText, priceInText, startInText } from '../src/finder/extract.js';
import { FixtureProvider } from '../src/model/fixture-provider.js';
import { PLACES } from '../src/fixtures/places.js';
import type { OpeningHours, Place } from '../src/types.js';
import { NAIROBI } from '../src/util/clock.js';

const from = new Date('2026-12-25T14:00:00Z'); // Friday 25 Dec, 5pm in Nairobi
const to = new Date('2026-12-25T20:00:00Z');
const EVERY: OpeningHours[] = [{ days: [0, 1, 2, 3, 4, 5, 6], open: '17:00', close: '23:00' }];
const place = (over: Partial<Place>): Place => ({ ...PLACES[0]!, hours: EVERY, ...over });

describe('opening hours', () => {
  it("are 'usually' unless somebody checked in the last 7 days (U5)", () => {
    const line = (verifiedAt: string | null) => JSON.stringify(placeCard(place({ verifiedAt }), from, to, NAIROBI, 'KES', from));
    expect(line('2026-12-22T09:00:00Z')).not.toMatch(/usually/i);
    expect(line('2026-12-10T09:00:00Z')).toMatch(/usually open/i);
    expect(line(null)).toMatch(/usually open/i);
  });
  it('a day the place says it is closed is closed (U6)', () => {
    expect(openIn(EVERY, from, to, NAIROBI)).toBe(true);
    const xmas: OpeningHours = { days: [], open: '00:00', close: '00:00', date: '2026-12-25', closed: true };
    expect(openIn([...EVERY, xmas], from, to, NAIROBI)).toBe(false);
  });
});

describe('a live find keeps a price or a time only when the page has it (U12)', () => {
  it.each([
    [1500, 'Entry KES 1,500', true], [1500, 'Entry 1500/-', true], [1500, 'from 1.5k', true], [2000, 'Entry KES 1,500', false],
    [500, 'KES 1,500', false], [0, 'Free entry', true], [0, 'Entry at the door', false],
  ])('%i in "%s": %s', (kes, text, ok) => expect(priceInText(kes, text)).toBe(ok));

  const START = '2026-12-04T20:00:00+03:00'; // a Friday
  it.each([
    ['Friday 4 December, 8pm', true], ['Fri, 8:00 PM', true], ['Dec 4th from 20:00', true], ['04/12 doors 8pm', true],
    ['Friday 4 December', false], ['Saturday, 8pm', false], ['8pm', false], ['5 December, 8pm', false], ['Friday 4 December, 9pm', false],
  ])('"%s": %s', (text, ok) => expect(startInText(START, text)).toBe(ok));
  it("'tonight' counts for the day it was posted only", () => {
    expect(startInText(START, 'Tonight 8pm', '2026-12-04T09:00:00Z')).toBe(true);
    expect(startInText(START, 'Tonight 8pm', '2026-11-20T09:00:00Z')).toBe(false);
  });

  it('drops the made-up facts and keeps the find', async () => {
    const url = 'https://made-up-venue.example/';
    const model = new FixtureProvider({ [`finder.extract:${url}`]: { reply: { items: [
      { kind: 'event', name: 'Test Jazz Night', start: START, priceMinKes: 1500, evidence: 'x' },
      { kind: 'place', name: 'Test Garden', avgSpendKes: 2500, evidence: 'x' },
    ] } } });
    const r = await extractFromText(model, url, 'Test Jazz Night at Test Garden. Friday 4 December, 8pm. Good food.', { city: 'Nairobi' });
    expect(r.items.map((i) => [i.name, i.start, i.priceMinKes, i.avgSpendKes])).toEqual([['Test Jazz Night', START, undefined, undefined], ['Test Garden', undefined, undefined, undefined]]);
  });
});

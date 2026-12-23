/** The age limit on a card is plain information, "18+, bring ID", and the finder still reads it back. Made-up places. */
import { describe, expect, it } from 'vitest';
import { ageFlag, ageFromFlags, eventCard, placeCard } from '../src/finder/explore.js';
import { EVENTS } from '../src/fixtures/events.js';
import { PLACES } from '../src/fixtures/places.js';
import { NAIROBI } from '../src/util/clock.js';

const from = new Date('2026-12-04T17:00:00Z');
const to = new Date('2026-12-04T20:00:00Z');

describe('the age limit on a card', () => {
  it('says to bring ID from 18 up, and reads back, old words too', () => {
    expect([12, 18, 21].map(ageFlag)).toEqual(['12+', '18+, bring ID', '21+, bring ID']);
    for (const age of [12, 18, 21]) expect(ageFromFlags([ageFlag(age)])).toBe(age);
    expect(ageFromFlags(['18+ only'])).toBe(18);
    expect(ageFromFlags(['Alcohol served'])).toBeUndefined();
  });

  it('is on place and event cards, whoever asks', () => {
    const place = PLACES.find((p) => p.ageMin === 18)!;
    const event = EVENTS.find((e) => e.ageMin === undefined)!;
    expect(placeCard(place, from, to, NAIROBI).flags).toContain('18+, bring ID');
    expect(placeCard({ ...place, ageMin: 21 }, from, to, NAIROBI).flags).toContain('21+, bring ID');
    expect(eventCard({ ...event, ageMin: 18 }, NAIROBI).flags).toContain('18+, bring ID');
    expect(eventCard(event, NAIROBI).flags.join()).not.toMatch(/\+/);
  });
});

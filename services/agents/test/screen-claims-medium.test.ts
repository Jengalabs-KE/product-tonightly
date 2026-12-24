/** Screen claims U30, U35, U36, U41: Tilly says when nothing was checked, and every range it is open. Made-up places only. */
import { describe, expect, it } from 'vitest';
import { seenFreshness } from '../src/finder/answer.js';
import { EVENT_NOT_CHECKED, placeWhy, staleEventCaution } from '../src/finder/router.js';
import { PLACES } from '../src/fixtures/places.js';
import { checkEvent } from '../src/guardrails/hard-limits.js';
import type { TonightEvent } from '../src/types.js';
import { NAIROBI } from '../src/util/clock.js';

const event = (status: TonightEvent['status']): TonightEvent => ({
  id: 'e1', title: 'Test Night', city: 'Nairobi', category: 'events', tags: [], venueName: 'Test Hall', area: 'Westlands',
  start: '2026-12-12T17:00:00Z', status, trust: 'found', confidence: 0.8, checkedAt: '2026-12-10T09:00:00Z', sources: [],
});

describe('a place or event nobody checked (U30)', () => {
  it('is dated by the source and never called checked', () => {
    expect(seenFreshness('2026-12-03T09:00:00Z')).toEqual({ checkedAt: '2026-12-03T09:00:00Z', label: 'not checked yet, seen in a source 3 Dec', seenOnly: true });
  });
});

describe('moved and expected events (U36)', () => {
  it.each([['moved', 'This event moved.'], ['expected', 'Expected, not confirmed yet.']] as const)('%s carries a caution', (status, words) => {
    const got = checkEvent(event(status), { diet: [], allergies: [], noAlcohol: false });
    expect(got.ok).toBe(true);
    expect(got.cautions.join(' ')).toContain(words);
  });
  it('a scheduled event carries none', () => {
    expect(checkEvent(event('scheduled'), { diet: [], allergies: [], noAlcohol: false }).cautions).toEqual([]);
  });
});

describe('an event not checked for days (U35)', () => {
  const now = new Date('2026-12-10T12:00:00Z');
  it('says so, and a recent check says nothing', () => {
    expect(staleEventCaution({ checkedAt: '2026-12-10T09:00:00Z' }, now)).toBeNull();
    expect(staleEventCaution({ checkedAt: '2026-12-05T09:00:00Z' }, now)).toBe(EVENT_NOT_CHECKED);
    expect(staleEventCaution({ checkedAt: '2026-12-10T09:00:00Z', verifiedAt: null }, now)).toBe(EVENT_NOT_CHECKED);
  });
});

describe('every opening range still to come, with its day (U41)', () => {
  const p = { ...PLACES[0]!, verifiedAt: null, hours: [{ days: [0, 1, 2, 3, 4, 5, 6], open: '12:00', close: '15:00' }, { days: [0, 1, 2, 3, 4, 5, 6], open: '18:00', close: '23:00' }] };
  const q = { tags: [], categories: [], diet: [] } as never;
  const window = { from: new Date('2026-12-11T06:00:00Z'), to: new Date('2026-12-11T20:00:00Z'), checkHours: true } as never;
  const why = (now: string) => placeWhy(p, q, { diet: [], allergies: [], noAlcohol: false }, window, NAIROBI, new Date(now));
  it('names both ranges, and the day when it is not today', () => {
    expect(why('2026-12-11T05:00:00Z')).toContain('usually open today 12pm to 3pm and 6pm to 11pm');
    expect(why('2026-12-10T05:00:00Z')).toContain('usually open Fri 12pm to 3pm and 6pm to 11pm');
  });
  it('a range that has closed is left out', () => {
    expect(why('2026-12-11T13:00:00Z')).toContain('usually open today 6pm to 11pm');
  });
});

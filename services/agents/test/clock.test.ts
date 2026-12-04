/**
 * City time: the time zone of the city looked at, from its IANA zone. A city whose clocks change
 * (London) must be right on both sides of the change; Nairobi must be exactly as it was.
 */
import { describe, expect, it } from 'vitest';
import { exploreWindow } from '../src/finder/explore.js';
import { resolveWindow } from '../src/finder/query.js';
import { ManualClock, NAIROBI, cityTime, fromLocal, hhmm, isoWithOffset, localDayKey, localParts, startOfLocalDay, utcOffsetMinutesAt, type CityTime } from '../src/util/clock.js';

const LONDON = cityTime('London', 'Europe/London');
const utc = (d: Date) => d.toISOString().slice(0, 16) + 'Z';

describe('Nairobi is unchanged', () => {
  it('keeps its name, its fixed offset and three hours ahead of UTC all year', () => {
    expect(NAIROBI.city).toBe('Nairobi');
    expect(NAIROBI.utcOffsetMinutes).toBe(180);
    for (const day of ['2026-01-15T00:00:00Z', '2026-03-29T01:30:00Z', '2026-07-01T12:00:00Z', '2026-10-25T01:30:00Z', '2026-12-31T23:59:00Z']) {
      expect(utcOffsetMinutesAt(new Date(day), NAIROBI)).toBe(180);
    }
  });

  it('reads and builds local time as before', () => {
    const now = new Date('2026-12-03T11:00:00Z'); // Thursday 14:00
    expect(localParts(now, NAIROBI)).toEqual({ year: 2026, month: 11, day: 3, weekday: 4, hour: 14, minute: 0 });
    expect(localDayKey(now, NAIROBI)).toBe('2026-12-03');
    expect(localDayKey(new Date('2026-12-03T21:30:00Z'), NAIROBI)).toBe('2026-12-04');
    expect(utc(startOfLocalDay(now, NAIROBI))).toBe('2026-12-02T21:00Z');
    expect(utc(fromLocal(NAIROBI, 2026, 11, 3, 17))).toBe('2026-12-03T14:00Z');
    // Hours and days may run over: 29:00 is 05:00 the next day.
    expect(utc(fromLocal(NAIROBI, 2026, 11, 3, 29))).toBe('2026-12-04T02:00Z');
    expect(utc(fromLocal(NAIROBI, 2026, 11, 32))).toBe('2026-12-31T21:00Z');
    expect(isoWithOffset(new Date('2026-12-05T14:00:00Z'), NAIROBI)).toBe('2026-12-05T17:00:00+03:00');
  });

  it('a city given with only a fixed offset (the older shape) still works', () => {
    const old: CityTime = { city: 'Nairobi', utcOffsetMinutes: 180 };
    const now = new Date('2026-12-03T11:00:00Z');
    expect(localParts(now, old)).toEqual(localParts(now, NAIROBI));
    expect(fromLocal(old, 2026, 11, 3, 17).getTime()).toBe(fromLocal(NAIROBI, 2026, 11, 3, 17).getTime());
    expect(resolveWindow({ kind: 'tonight' }, now, old).from.getTime()).toBe(resolveWindow({ kind: 'tonight' }, now, NAIROBI).from.getTime());
  });

  it('keeps the older helpers', () => {
    expect(hhmm('17:30')).toBe(17 * 60 + 30);
    const c = new ManualClock('2026-12-03T11:00:00Z');
    c.advanceMinutes(90);
    expect(utc(c.now())).toBe('2026-12-03T12:30Z');
  });
});

describe('a city whose clocks change: London', () => {
  it('is on UTC in winter and an hour ahead in summer', () => {
    expect(utcOffsetMinutesAt(new Date('2026-01-15T12:00:00Z'), LONDON)).toBe(0);
    expect(utcOffsetMinutesAt(new Date('2026-07-15T12:00:00Z'), LONDON)).toBe(60);
    expect(localParts(new Date('2026-07-15T12:00:00Z'), LONDON).hour).toBe(13);
    expect(isoWithOffset(new Date('2026-07-15T12:00:00Z'), LONDON)).toBe('2026-07-15T13:00:00+01:00');
    expect(isoWithOffset(new Date('2026-01-15T12:00:00Z'), LONDON)).toBe('2026-01-15T12:00:00+00:00');
  });

  // The clocks go forward at 01:00 UTC on Sunday 29 March 2026.
  it('tonight is 17:00 to 05:00 the night the clocks go forward (an 11-hour night)', () => {
    const w = exploreWindow({ window: 'tonight' }, new Date('2026-03-28T12:00:00Z'), LONDON);
    expect([utc(w.start), utc(w.end)]).toEqual(['2026-03-28T17:00Z', '2026-03-29T04:00Z']);
    expect(isoWithOffset(w.start, LONDON)).toBe('2026-03-28T17:00:00+00:00');
    expect(isoWithOffset(w.end, LONDON)).toBe('2026-03-29T05:00:00+01:00');
    expect(w.label).toBe('Tonight, Sat 28 Mar, 17:00 to 05:00');
  });

  it('tonight is 17:00 to 05:00 the day after the clocks went forward', () => {
    const w = exploreWindow({ window: 'tonight' }, new Date('2026-03-29T11:00:00Z'), LONDON);
    expect([utc(w.start), utc(w.end)]).toEqual(['2026-03-29T16:00Z', '2026-03-30T04:00Z']);
    expect(w.label).toBe('Tonight, Sun 29 Mar, 17:00 to 05:00');
  });

  // The clocks go back at 01:00 UTC on Sunday 25 October 2026.
  it('tonight is 17:00 to 05:00 the night the clocks go back (a 13-hour night)', () => {
    const w = exploreWindow({ window: 'tonight' }, new Date('2026-10-24T11:00:00Z'), LONDON);
    expect([utc(w.start), utc(w.end)]).toEqual(['2026-10-24T16:00Z', '2026-10-25T05:00Z']);
    expect(isoWithOffset(w.end, LONDON)).toBe('2026-10-25T05:00:00+00:00');
  });

  it('tonight is 17:00 to 05:00 the day after the clocks went back', () => {
    const w = exploreWindow({ window: 'tonight' }, new Date('2026-10-25T12:00:00Z'), LONDON);
    expect([utc(w.start), utc(w.end)]).toEqual(['2026-10-25T17:00Z', '2026-10-26T05:00Z']);
  });

  it("Ask's tonight is the same window in London too", () => {
    for (const now of ['2026-03-28T12:00:00Z', '2026-03-29T11:00:00Z', '2026-10-24T11:00:00Z', '2026-10-25T12:00:00Z']) {
      const ask = resolveWindow({ kind: 'tonight' }, new Date(now), LONDON);
      const explore = exploreWindow({ window: 'tonight' }, new Date(now), LONDON);
      expect([ask.from.getTime(), ask.to.getTime()]).toEqual([explore.start.getTime(), explore.end.getTime()]);
    }
  });

  it('the same instant is a different city day in London and Nairobi', () => {
    const now = new Date('2026-07-15T21:30:00Z'); // 22:30 in London, 00:30 the next day in Nairobi
    expect(localDayKey(now, LONDON)).toBe('2026-07-15');
    expect(localDayKey(now, NAIROBI)).toBe('2026-07-16');
  });

  it('a time the clocks skip moves on, and a time that happens twice is the first one', () => {
    // 01:30 on 29 March does not exist in London: it becomes 02:30 BST.
    expect(utc(fromLocal(LONDON, 2026, 2, 29, 1, 30))).toBe('2026-03-29T01:30Z');
    // 01:30 on 25 October happens twice: the first is still BST.
    expect(utc(fromLocal(LONDON, 2026, 9, 25, 1, 30))).toBe('2026-10-25T00:30Z');
  });

  it('refuses a zone the runtime does not know', () => {
    expect(() => cityTime('Nowhere', 'Mars/Olympus')).toThrow();
  });
});

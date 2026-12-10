/**
 * What each Explore window means, in the city's own time (Explore spec), and that Ask uses the same
 * windows. The clock is Thursday 3 Dec 2026, 14:00 in Nairobi, unless a test sets its own.
 */
import { describe, expect, it } from 'vitest';
import { DAY_PARTS, EXPLORE_TIME, cityDateOf, dayPartsBetween, exploreWindow, nextWeekdayDate, replyWindow } from '../src/finder/explore.js';
import { dayPartsOf, exploreWhen, resolveWindow } from '../src/finder/query.js';
import { NAIROBI, isoWithOffset } from '../src/util/clock.js';

/** A Nairobi wall-clock time as an instant: at('2026-12-03', '14:00'). */
const at = (day: string, time: string) => new Date(`${day}T${time}:00+03:00`);
const local = (d: Date) => isoWithOffset(d, NAIROBI).slice(0, 16);
const span = (w: { start: Date; end: Date }) => [local(w.start), local(w.end)];
const NOW = at('2026-12-03', '14:00'); // Thursday

describe('the bounds live in one constant', () => {
  it('has the five day parts, the two halves, the weekend and the limits', () => {
    expect(EXPLORE_TIME.dayParts).toEqual({
      morning: { from: '06:00', to: '12:00' },
      afternoon: { from: '12:00', to: '17:00' },
      sundowner: { from: '17:00', to: '19:00' },
      evening: { from: '19:00', to: '23:00' },
      late: { from: '23:00', to: '05:00' },
    });
    expect(DAY_PARTS).toEqual(['morning', 'afternoon', 'sundowner', 'evening', 'late']);
    expect(EXPLORE_TIME.cityDayStartsAt).toBe('05:00');
    expect(EXPLORE_TIME.day).toEqual({ from: '06:00', to: '17:00' });
    expect(EXPLORE_TIME.night).toEqual({ from: '17:00', to: '05:00' });
    expect(EXPLORE_TIME.nowAheadMinutes).toBe(120);
    expect(EXPLORE_TIME.weekend).toEqual({ fromWeekday: 5, from: '17:00', days: 2, to: '24:00' });
    expect(EXPLORE_TIME.limits).toEqual({ explore: 20, tilly: 8, max: 40 });
  });
});

describe('tonight', () => {
  it("Ask's tonight is Explore's tonight: 17:00 to 05:00 city time", () => {
    const ask = resolveWindow({ kind: 'tonight' }, NOW, NAIROBI);
    const explore = exploreWindow({ window: 'tonight' }, NOW, NAIROBI);
    expect([ask.from.getTime(), ask.to.getTime()]).toEqual([explore.start.getTime(), explore.end.getTime()]);
    expect(span(explore)).toEqual(['2026-12-03T17:00', '2026-12-04T05:00']);
    expect(explore.label).toBe('Tonight, Thu 3 Dec, 17:00 to 05:00');
    expect(ask.explore?.window).toBe('tonight');
    expect(ask.label).toBe('tonight');
  });

  it('at 01:00 it is the night in progress: from now to 05:00', () => {
    const now = at('2026-12-04', '01:00');
    const w = exploreWindow({ window: 'tonight' }, now, NAIROBI);
    expect(span(w)).toEqual(['2026-12-04T01:00', '2026-12-04T05:00']);
    expect(w.date).toBe('2026-12-03');
    expect(w.dayName).toBe('Thursday night');
    const ask = resolveWindow({ kind: 'tonight' }, now, NAIROBI);
    expect([local(ask.from), local(ask.to)]).toEqual(['2026-12-04T01:00', '2026-12-04T05:00']);
  });

  it('at 10:00 it starts at 17:00', () => {
    const w = exploreWindow({ window: 'tonight' }, at('2026-12-03', '10:00'), NAIROBI);
    expect(span(w)).toEqual(['2026-12-03T17:00', '2026-12-04T05:00']);
  });

  it('at 21:00 it runs from now', () => {
    const w = exploreWindow({ window: 'tonight' }, at('2026-12-03', '21:00'), NAIROBI);
    expect(span(w)).toEqual(['2026-12-03T21:00', '2026-12-04T05:00']);
  });

  it('a part of the night narrows it, and a part that has passed gives the rest of the night', () => {
    expect(span(exploreWindow({ window: 'tonight', dayParts: ['sundowner'] }, NOW, NAIROBI))).toEqual(['2026-12-03T17:00', '2026-12-03T19:00']);
    expect(span(exploreWindow({ window: 'tonight', dayParts: ['late'] }, NOW, NAIROBI))).toEqual(['2026-12-03T23:00', '2026-12-04T05:00']);
    const passed = exploreWindow({ window: 'tonight', dayParts: ['sundowner'] }, at('2026-12-03', '20:00'), NAIROBI);
    expect(span(passed)).toEqual(['2026-12-03T20:00', '2026-12-04T05:00']);
    expect(passed.dayParts).toEqual([]);
  });
});

describe('today', () => {
  it('is now to 17:00', () => {
    const w = exploreWindow({ window: 'today' }, NOW, NAIROBI);
    expect(span(w)).toEqual(['2026-12-03T14:00', '2026-12-03T17:00']);
    expect(w.window).toBe('today');
    expect(w.answeredWithTonight).toBe(false);
    expect(w.label).toBe('Today, Thu 3 Dec, 14:00 to 17:00');
    const ask = resolveWindow({ kind: 'today' }, NOW, NAIROBI);
    expect([local(ask.from), local(ask.to)]).toEqual(['2026-12-03T14:00', '2026-12-03T17:00']);
  });

  it('asked at 18:30 it is answered with tonight, and says so', () => {
    const now = at('2026-12-03', '18:30');
    const w = exploreWindow({ window: 'today' }, now, NAIROBI);
    expect(w.asked).toBe('today');
    expect(w.window).toBe('tonight');
    expect(w.answeredWithTonight).toBe(true);
    expect(span(w)).toEqual(['2026-12-03T18:30', '2026-12-04T05:00']);
    expect(w.label).toBe('Tonight, Thu 3 Dec, 18:30 to 05:00');
    const ask = resolveWindow({ kind: 'today' }, now, NAIROBI);
    expect(ask.label).toBe('tonight');
    expect(ask.explore?.answeredWithTonight).toBe(true);
  });

  it('asked at 17:00 exactly it is already tonight; at 16:59 it is still today', () => {
    expect(exploreWindow({ window: 'today' }, at('2026-12-03', '17:00'), NAIROBI).answeredWithTonight).toBe(true);
    expect(exploreWindow({ window: 'today' }, at('2026-12-03', '16:59'), NAIROBI).answeredWithTonight).toBe(false);
  });

  it('"today evening" is tonight, not a today that was answered late', () => {
    expect(exploreWhen({ kind: 'today', partOfDay: 'evening' }, NOW, NAIROBI)).toEqual({ window: 'tonight', dayParts: ['evening'] });
    const ask = resolveWindow({ kind: 'today', partOfDay: 'evening' }, NOW, NAIROBI);
    expect([local(ask.from), local(ask.to)]).toEqual(['2026-12-03T19:00', '2026-12-03T23:00']);
    expect(ask.explore?.answeredWithTonight).toBe(false);
  });
});

describe('tomorrow and a picked day', () => {
  it('tomorrow splits into day (06:00 to 17:00) and night (17:00 to 05:00)', () => {
    const w = exploreWindow({ window: 'tomorrow' }, NOW, NAIROBI);
    expect(span(w)).toEqual(['2026-12-04T06:00', '2026-12-05T05:00']);
    expect(span(w.halves!.day)).toEqual(['2026-12-04T06:00', '2026-12-04T17:00']);
    expect(span(w.halves!.night)).toEqual(['2026-12-04T17:00', '2026-12-05T05:00']);
    expect(w.label).toBe('Tomorrow, Fri 4 Dec, 06:00 to 05:00');
  });

  it('a picked day splits the same way', () => {
    const w = exploreWindow({ window: 'day', date: '2026-12-05' }, NOW, NAIROBI);
    expect(span(w)).toEqual(['2026-12-05T06:00', '2026-12-06T05:00']);
    expect(span(w.halves!.day)).toEqual(['2026-12-05T06:00', '2026-12-05T17:00']);
    expect(span(w.halves!.night)).toEqual(['2026-12-05T17:00', '2026-12-06T05:00']);
    expect(w.label).toBe('Saturday, Sat 5 Dec, 06:00 to 05:00');
    expect(w.dayName).toBe('Saturday');
  });

  it('each day part of a picked day has its own hours', () => {
    const hours = (part: (typeof DAY_PARTS)[number]) => span(exploreWindow({ window: 'day', date: '2026-12-05', dayParts: [part] }, NOW, NAIROBI));
    expect(hours('morning')).toEqual(['2026-12-05T06:00', '2026-12-05T12:00']);
    expect(hours('afternoon')).toEqual(['2026-12-05T12:00', '2026-12-05T17:00']);
    expect(hours('sundowner')).toEqual(['2026-12-05T17:00', '2026-12-05T19:00']);
    expect(hours('evening')).toEqual(['2026-12-05T19:00', '2026-12-05T23:00']);
    expect(hours('late')).toEqual(['2026-12-05T23:00', '2026-12-06T05:00']);
  });

  it('"Saturday late" is Saturday 23:00 to Sunday 05:00', () => {
    const ask = resolveWindow({ kind: 'weekday', weekday: 'saturday', partOfDay: 'late' }, NOW, NAIROBI);
    expect([local(ask.from), local(ask.to)]).toEqual(['2026-12-05T23:00', '2026-12-06T05:00']);
    expect(ask.explore?.label).toBe('Saturday late, Sat 5 Dec, 23:00 to 05:00');
    expect(ask.explore?.dayName).toBe('Saturday night');
  });

  it('at 01:00 on Sunday the label still says Saturday night', () => {
    const now = at('2026-12-06', '01:00');
    expect(cityDateOf(now, NAIROBI)).toBe('2026-12-05');
    const tonight = exploreWindow({ window: 'tonight' }, now, NAIROBI);
    expect(tonight.dayName).toBe('Saturday night');
    expect(tonight.label).toBe('Tonight, Sat 5 Dec, 01:00 to 05:00');
    const late = resolveWindow({ kind: 'weekday', weekday: 'saturday', partOfDay: 'late' }, now, NAIROBI);
    expect(late.explore?.dayName).toBe('Saturday night');
    expect(late.explore?.label).toBe('Saturday late, Sat 5 Dec, 01:00 to 05:00');
    expect([local(late.from), local(late.to)]).toEqual(['2026-12-06T01:00', '2026-12-06T05:00']);
    // And "Sunday" asked then is the Sunday about to start, not the night that is ending.
    expect(nextWeekdayDate(0, now, NAIROBI)).toBe('2026-12-06');
  });

  it('a weekday that is today starts now; a part of it that is over is next week', () => {
    const today = resolveWindow({ kind: 'weekday', weekday: 'thursday' }, NOW, NAIROBI);
    expect(local(today.from)).toBe('2026-12-03T14:00');
    const morning = resolveWindow({ kind: 'weekday', weekday: 'thursday', partOfDay: 'morning' }, NOW, NAIROBI);
    expect([local(morning.from), local(morning.to)]).toEqual(['2026-12-10T06:00', '2026-12-10T12:00']);
  });

  it('the older part-of-day words map onto the five day parts', () => {
    expect(dayPartsOf('night')).toEqual(['sundowner', 'evening', 'late']);
    expect(dayPartsOf('day')).toEqual(['morning', 'afternoon']);
    expect(dayPartsOf('brunch')).toEqual(['morning', 'afternoon']);
    expect(dayPartsOf('lunch')).toEqual(['afternoon']);
    const night = resolveWindow({ kind: 'tomorrow', partOfDay: 'night' }, NOW, NAIROBI);
    expect([local(night.from), local(night.to)]).toEqual(['2026-12-04T17:00', '2026-12-05T05:00']);
    const evening = resolveWindow({ kind: 'tomorrow', partOfDay: 'evening' }, NOW, NAIROBI);
    expect([local(evening.from), local(evening.to)]).toEqual(['2026-12-04T19:00', '2026-12-04T23:00']);
  });
});

describe('this weekend', () => {
  it('is Friday 17:00 to Sunday 24:00', () => {
    const w = exploreWindow({ window: 'weekend' }, NOW, NAIROBI);
    expect(span(w)).toEqual(['2026-12-04T17:00', '2026-12-07T00:00']);
    expect(w.label).toBe('This weekend, Fri 4 Dec 17:00 to Sun 6 Dec 24:00');
    const ask = resolveWindow({ kind: 'this_weekend' }, NOW, NAIROBI);
    expect([local(ask.from), local(ask.to)]).toEqual(['2026-12-04T17:00', '2026-12-07T00:00']);
  });

  it('asked during it, it runs from now', () => {
    const sat = exploreWindow({ window: 'weekend' }, at('2026-12-05', '11:00'), NAIROBI);
    expect(span(sat)).toEqual(['2026-12-05T11:00', '2026-12-07T00:00']);
    const sun = exploreWindow({ window: 'weekend' }, at('2026-12-06', '23:30'), NAIROBI);
    expect(span(sun)).toEqual(['2026-12-06T23:30', '2026-12-07T00:00']);
  });

  it('on Friday before 17:00 it starts at 17:00; once Sunday is over it is the next one', () => {
    expect(span(exploreWindow({ window: 'weekend' }, at('2026-12-04', '16:00'), NAIROBI))).toEqual(['2026-12-04T17:00', '2026-12-07T00:00']);
    expect(span(exploreWindow({ window: 'weekend' }, at('2026-12-07', '00:30'), NAIROBI))).toEqual(['2026-12-11T17:00', '2026-12-14T00:00']);
  });
});

describe('now, and the day parts a stretch of time touches', () => {
  it('now is from now for two hours', () => {
    const w = exploreWindow({}, NOW, NAIROBI);
    expect(w.window).toBe('now');
    expect(span(w)).toEqual(['2026-12-03T14:00', '2026-12-03T16:00']);
  });

  it('a 20:00 to 01:00 gig is evening and late; 05:00 to 06:00 belongs to no part', () => {
    expect(dayPartsBetween(at('2026-12-05', '20:00'), at('2026-12-06', '01:00'), NAIROBI)).toEqual(['evening', 'late']);
    expect(dayPartsBetween(at('2026-12-05', '05:10'), at('2026-12-05', '05:50'), NAIROBI)).toEqual([]);
    expect(dayPartsBetween(at('2026-12-05', '11:00'), at('2026-12-05', '13:00'), NAIROBI)).toEqual(['morning', 'afternoon']);
  });

  it('the reply carries the window with the city offset, the zone and the label', () => {
    const w = exploreWindow({ window: 'tonight' }, at('2026-12-05', '12:00'), NAIROBI);
    expect(replyWindow(w, NAIROBI)).toEqual({
      start: '2026-12-05T17:00:00+03:00',
      end: '2026-12-06T05:00:00+03:00',
      timeZone: 'Africa/Nairobi',
      label: 'Tonight, Sat 5 Dec, 17:00 to 05:00',
    });
  });
});

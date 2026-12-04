// Events already on stay in Tonight and This weekend: the `includeStarted` option of windowRange,
// which the three event reads pass (events page, Ask, home page). 4 Dec 2026 is a Friday.
import { describe, expect, it } from "vitest";
import { cityDay, WINDOW_SETTINGS, windowRange } from "../lib/windows";

/** A Nairobi wall-clock time in December 2026 as an instant. */
const at = (day: number, hh: number, mm = 0) => new Date(Date.UTC(2026, 11, day, hh - 3, mm));
const z = (day: number, hh: number, mm = 0) => at(day, hh, mm).toISOString();
const on = { includeStarted: true };

describe("windowRange with events already on", () => {
  it("looks back 180 minutes, from the one settings object", () => {
    expect(WINDOW_SETTINGS.startedLookBackMinutes).toBe(180);
    const settings = { ...WINDOW_SETTINGS, startedLookBackMinutes: 60 };
    expect(windowRange("tonight", at(4, 21), { ...on, settings }).from).toBe(z(4, 20));
  });

  it("Tonight never starts before 17:00", () => {
    expect(windowRange("tonight", at(4, 12), on)).toEqual({ from: z(4, 17), to: z(5, 5) });
    expect(windowRange("tonight", at(4, 17, 30), on)).toEqual({ from: z(4, 17), to: z(5, 5) });
  });

  it("Tonight looks back in the evening and after midnight, rounded as ranges are", () => {
    expect(windowRange("tonight", at(4, 21, 3), on)).toEqual({ from: z(4, 18), to: z(5, 5) });
    expect(windowRange("tonight", at(5, 0, 30), on)).toEqual({ from: z(4, 21, 30), to: z(5, 5) });
  });

  it("the weekend never starts before Friday 17:00, then looks back", () => {
    expect(windowRange("weekend", at(4, 16), on)).toEqual({ from: z(4, 17), to: z(7, 5) });
    expect(windowRange("weekend", at(4, 18), on)).toEqual({ from: z(4, 17), to: z(7, 5) });
    expect(windowRange("weekend", at(5, 15), on)).toEqual({ from: z(5, 12), to: z(7, 5) });
  });

  it("is off by default", () => {
    expect(windowRange("tonight", at(4, 21)).from).toBe(z(4, 21));
    expect(windowRange("weekend", at(5, 15)).from).toBe(z(5, 15));
  });

  it("changes nothing for now, today and a day (Ask's tomorrow)", () => {
    const now = at(5, 15);
    expect(windowRange("now", now, on)).toEqual(windowRange("now", now));
    expect(windowRange("today", now, on)).toEqual(windowRange("today", now));
    expect(windowRange("day", now, on)).toEqual(windowRange("day", now));
    const date = cityDay(now, 1);
    expect(windowRange("day", now, { ...on, date })).toEqual(windowRange("day", now, { date }));
  });
});

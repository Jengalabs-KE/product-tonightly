// The shared time windows (docs/product/20, part 2): one meaning of Now, Today, Tonight, a picked day and
// This weekend, in city time. Clocks are fixed; Nairobi is three hours ahead of UTC all year.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as time from "../lib/time";
import { WINDOW_SETTINGS, browseRange, cityDay, dayHalves, windowLabel, windowRange, type WindowSettings } from "../lib/windows";

/** A Nairobi wall-clock time in December 2026 as an instant. 1 Dec 2026 is a Tuesday. */
const at = (day: number, hh: number, mm = 0) => new Date(Date.UTC(2026, 11, day, hh - 3, mm));
const z = (day: number, hh: number, mm = 0) => at(day, hh, mm).toISOString();

const tuesday1000 = at(1, 10);
const friday1630 = at(4, 16, 30);
const saturday2330 = at(5, 23, 30);
const sunday0200 = at(6, 2);
const wednesday0530 = at(2, 5, 30);
const wednesday1800 = at(2, 18);

describe("the shared windows at fixed clocks", () => {
  it("Tuesday 10:00", () => {
    expect(windowRange("now", tuesday1000)).toEqual({ from: z(1, 10), to: z(1, 12) });
    expect(windowRange("today", tuesday1000)).toEqual({ from: z(1, 10), to: z(1, 17) });
    expect(windowRange("tonight", tuesday1000)).toEqual({ from: z(1, 17), to: z(2, 5) });
    expect(windowRange("weekend", tuesday1000)).toEqual({ from: z(4, 17), to: z(7, 5) });
    expect(windowRange("day", tuesday1000, { date: "2026-12-02" })).toEqual({ from: z(2, 5), to: z(3, 5) });
    expect(cityDay(tuesday1000)).toBe("2026-12-01");
  });

  it("Friday 16:30: the day has half an hour left and the weekend has not started", () => {
    expect(windowRange("today", friday1630)).toEqual({ from: z(4, 16, 30), to: z(4, 17) });
    expect(windowRange("tonight", friday1630)).toEqual({ from: z(4, 17), to: z(5, 5) });
    expect(windowRange("weekend", friday1630)).toEqual({ from: z(4, 17), to: z(7, 5) });
    expect(windowRange("now", friday1630)).toEqual({ from: z(4, 16, 30), to: z(4, 18, 30) });
  });

  it("Saturday 23:30: the daytime is over, the night and the weekend are in progress", () => {
    expect(windowRange("today", saturday2330)).toBeNull();
    expect(windowRange("tonight", saturday2330)).toEqual({ from: z(5, 23, 30), to: z(6, 5) });
    expect(windowRange("weekend", saturday2330)).toEqual({ from: z(5, 23, 30), to: z(7, 5) });
    expect(windowRange("day", saturday2330, { date: cityDay(saturday2330, 1) })).toEqual({ from: z(6, 5), to: z(7, 5) });
  });

  it("Sunday 02:00: it is still Saturday night", () => {
    expect(cityDay(sunday0200)).toBe("2026-12-05");
    expect(cityDay(sunday0200, 1)).toBe("2026-12-06");
    expect(windowRange("today", sunday0200)).toBeNull();
    expect(windowRange("tonight", sunday0200)).toEqual({ from: z(6, 2), to: z(6, 5) });
    expect(windowRange("weekend", sunday0200)).toEqual({ from: z(6, 2), to: z(7, 5) });
    expect(windowRange("now", sunday0200)).toEqual({ from: z(6, 2), to: z(6, 4) });
  });

  it("a day at 05:30: the new city day has started, Today runs from now to 17:00", () => {
    expect(cityDay(wednesday0530)).toBe("2026-12-02");
    expect(windowRange("today", wednesday0530)).toEqual({ from: z(2, 5, 30), to: z(2, 17) });
    expect(windowRange("tonight", wednesday0530)).toEqual({ from: z(2, 17), to: z(3, 5) });
  });

  it("a day at 18:00: Today's daytime is over, Tonight is from now to 05:00", () => {
    expect(windowRange("today", wednesday1800)).toBeNull();
    expect(windowRange("tonight", wednesday1800)).toEqual({ from: z(2, 18), to: z(3, 5) });
    expect(windowRange("weekend", wednesday1800)).toEqual({ from: z(4, 17), to: z(7, 5) });
  });
});

describe("the edges of each window", () => {
  it("Today ends at 17:00 sharp and starts again at 05:00", () => {
    expect(windowRange("today", at(2, 16, 55))).toEqual({ from: z(2, 16, 55), to: z(2, 17) });
    expect(windowRange("today", at(2, 17))).toBeNull();
    expect(windowRange("today", at(2, 4, 55))).toBeNull();
    expect(windowRange("today", at(2, 5))).toEqual({ from: z(2, 5), to: z(2, 17) });
  });

  it("the weekend ends on Monday 05:00, then the next one is asked for", () => {
    expect(windowRange("weekend", at(7, 2))).toEqual({ from: z(7, 2), to: z(7, 5) });
    expect(windowRange("weekend", at(7, 5))).toEqual({ from: z(11, 17), to: z(14, 5) });
    expect(windowRange("weekend", at(4, 17))).toEqual({ from: z(4, 17), to: z(7, 5) });
  });

  it("a picked day is that city day; the day in progress starts from now; no date means the city day now", () => {
    expect(windowRange("day", tuesday1000, { date: "2026-12-01" })).toEqual({ from: z(1, 10), to: z(2, 5) });
    expect(windowRange("day", sunday0200)).toEqual({ from: z(6, 2), to: z(6, 5) });
    expect(windowRange("day", tuesday1000, { date: "2026-12-05" })).toEqual({ from: z(5, 5), to: z(6, 5) });
    // A day that is over keeps its own hours: nothing is moved to another day.
    expect(windowRange("day", wednesday1800, { date: "2026-12-01" })).toEqual({ from: z(1, 5), to: z(2, 5) });
    // A date that is not a date falls back to the city day now.
    expect(windowRange("day", tuesday1000, { date: "next friday" })).toEqual({ from: z(1, 10), to: z(2, 5) });
  });

  it("a picked day splits into a day half and a night half", () => {
    expect(dayHalves("2026-12-05")).toEqual({ day: { from: z(5, 5), to: z(5, 17) }, night: { from: z(5, 17), to: z(6, 5) } });
  });

  it("a range that starts now is rounded down to five minutes, so reads share a cache entry", () => {
    expect(windowRange("tonight", at(2, 18, 3)).from).toBe(z(2, 18));
    expect(windowRange("now", at(2, 18, 3))).toEqual({ from: z(2, 18), to: z(2, 20) });
    expect(windowRange("tonight", at(2, 12, 3)).from).toBe(z(2, 17));
  });

  it("labels read as the reply's label does", () => {
    expect(windowLabel("tonight", at(5, 12))).toBe("Tonight, Sat 5 Dec, 17:00 to 05:00");
    expect(windowLabel("today", tuesday1000)).toBe("Today, Tue 1 Dec, 10:00 to 17:00");
    expect(windowLabel("weekend", tuesday1000)).toBe("This weekend, Fri 4 Dec 17:00 to Mon 7 Dec 05:00");
    expect(windowLabel("day", tuesday1000, { date: "2026-12-05" })).toBe("Sat 5 Dec, 05:00 to 05:00");
    expect(windowLabel("today", wednesday1800)).toBe("Today's daytime is over");
  });

  it("Now names the city day, which starts at 05:00 (spec: at 02:00 on Sunday it is still Saturday)", () => {
    expect(windowLabel("now", at(6, 2))).toBe("Now, Sat 5 Dec, 02:00 to 04:00");
  });
});

describe("every value comes from the one settings object", () => {
  const moved: WindowSettings = { ...WINDOW_SETTINGS, dayStartHour: 6, nightStartHour: 18, nowAheadMinutes: 60, weekendStartDow: 3, weekendEndDow: 6, roundMinutes: 15 };

  it("the settings hold the spec's values", () => {
    expect(WINDOW_SETTINGS).toMatchObject({ timeZone: "Africa/Nairobi", dayStartHour: 5, nightStartHour: 17, nowAheadMinutes: 120, weekendStartDow: 4, weekendEndDow: 0, roundMinutes: 5, holidays: [] });
    expect(Object.isFrozen(WINDOW_SETTINGS)).toBe(true);
  });

  it("a changed setting moves the range", () => {
    expect(windowRange("tonight", tuesday1000, { settings: moved })).toEqual({ from: z(1, 18), to: z(2, 6) });
    expect(windowRange("today", at(1, 17, 30), { settings: moved })).toEqual({ from: z(1, 17, 30), to: z(1, 18) });
    expect(windowRange("today", at(1, 5, 30), { settings: moved })).toBeNull();
    expect(windowRange("now", tuesday1000, { settings: moved })).toEqual({ from: z(1, 10), to: z(1, 11) });
    // A city whose weekend is Thursday evening to Sunday morning.
    expect(windowRange("weekend", tuesday1000, { settings: moved })).toEqual({ from: z(3, 18), to: z(6, 6) });
    expect(windowRange("tonight", at(2, 18, 14), { settings: moved }).from).toBe(z(2, 18));
    expect(dayHalves("2026-12-05", moved)).toEqual({ day: { from: z(5, 6), to: z(5, 18) }, night: { from: z(5, 18), to: z(6, 6) } });
  });

  it("another city's time zone moves the instants, not the clock times", () => {
    const london = { ...WINDOW_SETTINGS, timeZone: "Europe/London" };
    // 1 Dec 2026, 10:00 in London is 10:00 UTC.
    const now = new Date("2026-12-01T10:00:00Z");
    expect(windowRange("tonight", now, { settings: london })).toEqual({ from: "2026-12-01T17:00:00.000Z", to: "2026-12-02T05:00:00.000Z" });
  });
});

describe("the web's own ranges are gone", () => {
  const OLD = ["tonightRange", "weekendRange", "tomorrowRange"];

  it("time.ts exports none of them, and keeps the week (which is not a window)", () => {
    for (const name of OLD) expect(Object.keys(time)).not.toContain(name);
    expect(time.weekRange).toBeTypeOf("function");
  });

  it("no file under apps/web defines or calls one", () => {
    const web = join(import.meta.dirname, "..", "..", "..");
    const skip = new Set(["node_modules", ".next", ".turbo", "dist", "public", "test-results"]);
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        if (skip.has(e.name)) continue;
        const p = join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(ts|tsx|mjs|js)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) {
          const text = readFileSync(p, "utf8");
          if (OLD.some((name) => text.includes(name))) hits.push(p.slice(web.length + 1));
        }
      }
    };
    walk(web);
    expect(hits).toEqual([]);
  });
});

describe("browse ranges never send a from at or before now (ps25)", () => {
  const at = (day: number, hh: number, mm = 0) => new Date(Date.UTC(2026, 11, day, hh - 3, mm));
  const z = (day: number, hh: number, mm = 0) => at(day, hh, mm).toISOString();

  it("Tonight keeps its from before 17:00 and drops it once the night has begun, always keeping to", () => {
    expect(browseRange("tonight", at(4, 12))).toEqual({ from: z(4, 17), to: z(5, 5) });
    expect(browseRange("tonight", at(4, 17))).toEqual({ to: z(5, 5) });
    expect(browseRange("tonight", at(4, 21, 3))).toEqual({ to: z(5, 5) });
    expect(browseRange("tonight", at(5, 2))).toEqual({ to: z(5, 5) });
  });

  it("the weekend keeps its from on Tuesday and drops it from Friday 17:00", () => {
    expect(browseRange("weekend", at(1, 10))).toEqual({ from: z(4, 17), to: z(7, 5) });
    expect(browseRange("weekend", at(4, 17, 1))).toEqual({ to: z(7, 5) });
    expect(browseRange("weekend", at(5, 15))).toEqual({ to: z(7, 5) });
  });

  it("the next seven days has no from", () => {
    expect(time.weekRange(at(1, 10))).toEqual({ to: z(9, 5) });
  });
});

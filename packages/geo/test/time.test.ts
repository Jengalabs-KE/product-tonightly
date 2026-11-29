import { describe, expect, it } from "vitest";
import { nairobiClock, timeBand } from "../src/time.js";

const at = (s: string) => new Date(s);

describe("nairobiClock", () => {
  it("uses UTC+3 with no daylight saving", () => {
    expect(nairobiClock(at("2026-12-02T15:00:00Z"))).toEqual({ day: 3, minute: 18 * 60 });
    expect(nairobiClock(at("2026-06-03T15:00:00Z"))).toEqual({ day: 3, minute: 18 * 60 });
  });
  it("rolls the day over at Nairobi midnight, not UTC midnight", () => {
    expect(nairobiClock(at("2026-12-05T22:30:00Z")).day).toBe(0); // Sunday 01:30 in Nairobi
  });
  it("rejects an invalid date", () => {
    expect(() => nairobiClock(new Date("nope"))).toThrow(RangeError);
  });
});

describe("timeBand", () => {
  it.each([
    ["2026-12-02T07:30:00+03:00", "morning_rush"],
    ["2026-12-02T12:00:00+03:00", "day"],
    ["2026-12-02T17:00:00+03:00", "evening_rush"],
    ["2026-12-02T20:30:00+03:00", "evening"],
    ["2026-12-02T23:00:00+03:00", "night"],
    ["2026-12-02T05:30:00+03:00", "early"],
    ["2026-12-04T20:30:00+03:00", "evening_rush"], // Friday rush runs late
    ["2026-12-04T21:30:00+03:00", "weekend_evening"],
    ["2026-12-04T23:30:00+03:00", "weekend_night"],
    ["2026-12-05T01:30:00+03:00", "weekend_night"], // Friday night, after midnight
    ["2026-12-05T08:00:00+03:00", "early"],
    ["2026-12-05T14:00:00+03:00", "weekend_day"],
    ["2026-12-05T19:00:00+03:00", "weekend_evening"],
    ["2026-12-05T23:00:00+03:00", "weekend_night"],
    ["2026-12-06T01:00:00+03:00", "weekend_night"], // Saturday night, after midnight
    ["2026-12-06T04:00:00+03:00", "night"],
    ["2026-12-06T18:00:00+03:00", "weekend_day"],
    ["2026-12-06T20:00:00+03:00", "evening"], // Sunday evening is quiet
    ["2026-12-07T01:00:00+03:00", "night"], // Monday small hours
  ])("%s is %s", (iso, band) => {
    expect(timeBand(at(iso))).toBe(band);
  });
});

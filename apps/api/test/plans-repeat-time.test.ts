/**
 * Pure tests for plg3m3: when K23 fires (18:00 the day before a Crew's usual day), the three presets,
 * and how a repeat fills a create body. No database needed: run with TEST_DB_REUSE=1.
 * Every name here is made up.
 */
import { describe, expect, it } from "vitest";
import { applyPreset, isoWeekday, nextWeeklyPrompt } from "../src/modules/plans/repeat";

const at = (iso: string) => Date.parse(iso);
const iso = (ms: number) => new Date(ms).toISOString();
const NAIROBI = "Africa/Nairobi"; // UTC+3, no clock change

describe("isoWeekday", () => {
  it("Monday is 1 and Sunday is 7, in the zone's own date", () => {
    expect(isoWeekday(at("2026-12-07T12:00:00Z"), NAIROBI)).toBe(1);
    expect(isoWeekday(at("2026-12-06T12:00:00Z"), NAIROBI)).toBe(7);
    // 22:00 UTC on a Wednesday is already Thursday 01:00 in Nairobi.
    expect(isoWeekday(at("2026-12-09T22:00:00Z"), NAIROBI)).toBe(4);
  });
});

describe("K23: the weekly prompt time", () => {
  it("is 18:00 local the day before the usual day", () => {
    // Usual day Thursday (4): the prompt is Wednesday 18:00 Nairobi = 15:00 UTC.
    expect(iso(nextWeeklyPrompt(4, at("2026-12-07T10:00:00Z"), NAIROBI))).toBe("2026-12-09T15:00:00.000Z");
    // Usual day Friday (5): Thursday 18:00.
    expect(iso(nextWeeklyPrompt(5, at("2026-12-07T10:00:00Z"), NAIROBI))).toBe("2026-12-10T15:00:00.000Z");
  });

  it("a Monday crew is prompted on the Sunday evening", () => {
    expect(iso(nextWeeklyPrompt(1, at("2026-12-07T10:00:00Z"), NAIROBI))).toBe("2026-12-13T15:00:00.000Z");
    // Sunday (7) is prompted on the Saturday.
    expect(iso(nextWeeklyPrompt(7, at("2026-12-07T10:00:00Z"), NAIROBI))).toBe("2026-12-12T15:00:00.000Z");
  });

  it("is always in the future: at or after 18:00 it waits a week", () => {
    const wed1800 = at("2026-12-09T15:00:00Z");
    expect(iso(nextWeeklyPrompt(4, wed1800 - 1, NAIROBI))).toBe("2026-12-09T15:00:00.000Z");
    expect(iso(nextWeeklyPrompt(4, wed1800, NAIROBI))).toBe("2026-12-16T15:00:00.000Z");
    expect(iso(nextWeeklyPrompt(4, wed1800 + 60_000, NAIROBI))).toBe("2026-12-16T15:00:00.000Z");
  });

  it("uses the crew's own calendar day, not UTC's", () => {
    // 22:00 UTC Wednesday is Thursday 01:00 in Nairobi: this week's Wednesday prompt is gone.
    expect(iso(nextWeeklyPrompt(4, at("2026-12-09T22:00:00Z"), NAIROBI))).toBe("2026-12-16T15:00:00.000Z");
    // The same instant for a Friday crew: Thursday 18:00 local is still ahead.
    expect(iso(nextWeeklyPrompt(5, at("2026-12-09T22:00:00Z"), NAIROBI))).toBe("2026-12-10T15:00:00.000Z");
  });

  it("follows a clock change (London: 18:00 is 17:00 UTC once summer time starts on 29 March 2026)", () => {
    // Usual day Monday 30 March: the prompt is Sunday 29 March 18:00 BST = 17:00 UTC.
    expect(iso(nextWeeklyPrompt(1, at("2026-03-25T00:00:00Z"), "Europe/London"))).toBe("2026-03-29T17:00:00.000Z");
    // A week earlier it is still winter time: Sunday 22 March 18:00 GMT = 18:00 UTC.
    expect(iso(nextWeeklyPrompt(1, at("2026-03-16T00:00:00Z"), "Europe/London"))).toBe("2026-03-22T18:00:00.000Z");
  });

  it("refuses a usual day that is not 1 to 7", () => {
    expect(() => nextWeeklyPrompt(0, Date.now(), NAIROBI)).toThrow();
    expect(() => nextWeeklyPrompt(8, Date.now(), NAIROBI)).toThrow();
    expect(() => nextWeeklyPrompt(2.5, Date.now(), NAIROBI)).toThrow();
  });
});

describe("the three presets", () => {
  const base = { planDate: "2026-12-11", proposedWindow: { start: "2026-12-11T16:30:00.000Z", end: "2026-12-11T19:00:00.000Z" } };

  it("Dinner and Drinks set the occasion in Simple mode, shape A", () => {
    expect(applyPreset({ ...base, preset: "dinner" })).toMatchObject({ occasion: "dinner", mode: "simple", shape: "pick_place" });
    expect(applyPreset({ ...base, preset: "drinks" })).toMatchObject({ occasion: "drinks", mode: "simple", shape: "pick_place" });
  });

  it("\"I've picked, who's in?\" is shape D, an RSVP plan on one place", () => {
    expect(applyPreset({ ...base, occasion: "birthday", preset: "picked" })).toMatchObject({ occasion: "birthday", mode: "simple", shape: "rsvp" });
  });

  it("what the caller sends wins over the preset", () => {
    expect(applyPreset({ ...base, occasion: "brunch", preset: "dinner" }).occasion).toBe("brunch");
    expect(applyPreset({ ...base, preset: "drinks", mode: "open", shape: "pick_time" })).toMatchObject({ mode: "open", shape: "pick_time" });
  });

  it("the plain Simple preset and no preset change nothing", () => {
    const simple = { ...base, occasion: "lunch" as const, preset: "simple" as const };
    expect(applyPreset(simple)).toEqual(simple);
    const none = { ...base, occasion: "lunch" as const };
    expect(applyPreset(none)).toEqual(none);
  });
});

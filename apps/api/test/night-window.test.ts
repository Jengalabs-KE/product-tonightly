/** The night window rule (plg3i fix1). Pure: no database. */
import { describe, expect, it } from "vitest";
import { nightIsOpen, nightOpensAt, startOfDayIn, tableTime } from "../src/modules/plans/night-window";

const T = new Date("2026-12-10T17:00:00.000Z");
const at = (ms: number) => new Date(T.getTime() + ms);
const H = 3600_000;

describe("when a night opens", () => {
  const sources: [string, Parameters<typeof nightIsOpen>[0]][] = [
    ["a confirmed slot", { confirmedSlot: T, requestedSlot: at(5 * H), agreedFrom: at(6 * H), proposedFrom: at(7 * H) }],
    ["a requested slot", { requestedSlot: T, agreedFrom: at(6 * H), proposedFrom: at(7 * H) }],
    ["the agreed window", { agreedFrom: T, proposedFrom: at(7 * H) }],
    ["the proposed window", { proposedFrom: T }],
  ];
  for (const [name, s] of sources) {
    it(`uses ${name}: refused days before and 1 second before, open at and after 2 hours before`, () => {
      expect(tableTime(s)).toEqual(T);
      expect(nightIsOpen(s, at(-3 * 86_400_000))).toBe(false);
      expect(nightIsOpen(s, at(-2 * H - 1000))).toBe(false);
      expect(nightIsOpen(s, at(-2 * H))).toBe(true);
      expect(nightIsOpen(s, at(-H))).toBe(true);
      expect(nightIsOpen(s, at(10 * H))).toBe(true); // no closing limit
    });
  }

  it("with no time at all, uses the start of the plan date in the city's zone", () => {
    const s = { planDate: "2026-12-10", timeZone: "Africa/Nairobi" };
    const start = new Date("2026-12-09T21:00:00.000Z"); // 00:00 in Nairobi (UTC+3)
    expect(tableTime(s)).toEqual(start);
    expect(nightOpensAt(s)).toEqual(new Date(start.getTime() - 2 * H));
    expect(nightIsOpen(s, new Date(start.getTime() - 3 * 86_400_000))).toBe(false);
    expect(nightIsOpen(s, new Date(start.getTime() - 2 * H - 1000))).toBe(false);
    expect(nightIsOpen(s, new Date(start.getTime() - 2 * H))).toBe(true);
  });

  it("defaults to Nairobi, and follows another zone", () => {
    expect(tableTime({ planDate: "2026-12-10" })).toEqual(new Date("2026-12-09T21:00:00.000Z"));
    expect(startOfDayIn("2026-12-10", "America/New_York")).toEqual(new Date("2026-12-10T05:00:00.000Z"));
    expect(startOfDayIn("2026-07-10", "America/New_York")).toEqual(new Date("2026-07-10T04:00:00.000Z"));
  });

  it("with nothing to go on, never holds a guest back", () => {
    expect(tableTime({})).toBeNull();
    expect(nightOpensAt({})).toBeNull();
    expect(nightIsOpen({}, new Date(0))).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import { TODAY_ROWS, TODAY_ROW_TITLES, defaultChip, isReliable, todayPlan } from "../src/index.js";

// Nairobi is UTC+3. Thursday 10 Dec 2026.
const at = (iso: string) => new Date(iso);
const THU_6PM = at("2026-12-10T15:00:00Z");
const THU_11PM = at("2026-12-10T20:00:00Z");
const SAT_11AM = at("2026-12-12T08:00:00Z");
const MON_10AM = at("2026-12-14T07:00:00Z");

describe("Today plan", () => {
  it("the open-now row says it may hold places whose hours nobody checked (U7)", () => {
    expect(TODAY_ROW_TITLES.right_now).toBe("Open now, or hours not checked");
  });
  it("at 6pm Thursday: Tonight, trending near you first", () => {
    const p = todayPlan(THU_6PM);
    expect(p.chip).toBe("tonight");
    expect(p.rows[0]).toBe("trending_near");
  });
  it("at 11pm: Late night, open right now first", () => {
    const p = todayPlan(THU_11PM);
    expect(p.chip).toBe("late");
    expect(p.rows[0]).toBe("right_now");
  });
  it("Saturday 11am: This weekend, what is on first", () => {
    expect(defaultChip(SAT_11AM)).toBe("weekend");
    expect(todayPlan(SAT_11AM).rows[0]).toBe("whats_on");
  });
  it("a weekday morning puts picks first", () => {
    expect(todayPlan(MON_10AM).rows[0]).toBe("picks");
  });
  it("every plan holds each row once; the chips are Tonight, Tomorrow, This weekend, Late night", () => {
    for (const d of [THU_6PM, THU_11PM, SAT_11AM, MON_10AM]) expect([...todayPlan(d).rows].sort()).toEqual([...TODAY_ROWS].sort());
    expect(todayPlan(THU_6PM).chips.map((c) => c.label)).toEqual(["Tonight", "Tomorrow", "This weekend", "Late night"]);
  });
  it("a picked chip wins over the clock", () => {
    expect(todayPlan(THU_6PM, "late").rows[0]).toBe("right_now");
  });
  it("Reliable needs both a rating and the count", () => {
    expect(isReliable(4.5, 30)).toBe(true);
    expect(isReliable(4.5, 5)).toBe(false);
    expect(isReliable(null, 50)).toBe(false);
  });
});

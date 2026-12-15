import { describe, expect, it } from "vitest";
import {
  TIERS, asksLine, compareRows, formatKes, nextResetAt, peopleLine, remindedSet, remindLimitFor, resetDayOf, routes, yearlySaving,
  type TierSettings,
} from "../src";

const people = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    userId: `u${String(i + 1).padStart(2, "0")}`,
    organiser: false,
    addedAt: new Date(Date.UTC(2026, 11, 1, 10, i)),
  }));

describe("pb2b tier settings", () => {
  it("never puts a payment route in the contract", () => {
    const paths = Object.values(routes).map((r) => r.path);
    // Only routes this branch adds are under /me/plan; none of them, nor any other, may take money for Plus.
    expect(paths.filter((p) => /plus|subscri|checkout/i.test(p))).toEqual([]);
    expect(paths.filter((p) => /^\/me\/plan(\/|$)/.test(p))).toEqual(["/me/plan", "/me/plan/notify-when-open"]);
    expect(TIERS.plusOnSale).toBe(false);
  });

  it("works the yearly saving out from the two prices", () => {
    expect(yearlySaving()).toEqual({ kes: 1088, label: "Save KES 1,088 a year" });
    const t: TierSettings = { ...TIERS, plus: { ...TIERS.plus, priceYearKes: 3588 } };
    expect(yearlySaving(t).label).toBeNull();
    expect(formatKes(2500)).toBe("KES 2,500");
  });

  it("builds the comparison from the settings and hides undecided rows", () => {
    const ids = compareRows().map((r) => r.id);
    expect(ids).toEqual(["price", "plans", "explore", "asks", "remind"]);
    expect(compareRows(TIERS, { all: true })).toHaveLength(8);
    const t: TierSettings = { ...TIERS, free: { asksPerDay: 7, remindPerPlan: 9 } };
    const asks = compareRows(t).find((r) => r.id === "asks")!;
    expect(asks.free).toBe("7");
    expect(compareRows(t).find((r) => r.id === "remind")!.free).toBe("9");
  });

  it("reminds the organiser and the first added, up to the limit", () => {
    const ps = people(16);
    // The organiser was added last but is always reminded.
    ps.push({ userId: "org", organiser: true, addedAt: new Date(Date.UTC(2026, 11, 2)) });
    const set = remindedSet(ps, 15);
    expect(set.size).toBe(15);
    expect(set.has("org")).toBe(true);
    expect(set.has("u14")).toBe(true);
    expect(set.has("u15")).toBe(false);
    expect(set.has("u16")).toBe(false);
    expect(remindedSet(people(3), 15).size).toBe(3);
    expect(remindLimitFor("free")).toBe(15);
    expect(remindLimitFor("plus")).toBe(40);
  });

  it("shows the people line near and past the limit only, and never on Plus", () => {
    expect(peopleLine(11, "free")).toBeNull();
    expect(peopleLine(12, "free")).toEqual({ text: "12 added · Tilly reminds up to 15 on a free plan", atLimit: false });
    expect(peopleLine(15, "free")?.atLimit).toBe(false);
    expect(peopleLine(16, "free")).toEqual({ text: "16 people in this plan. Tilly reminds the first 15.", atLimit: true });
    expect(peopleLine(60, "plus")).toBeNull();
  });

  it("shows the asks line at 2 or fewer and never a guessed number", () => {
    expect(asksLine(null)).toBeNull();
    expect(asksLine(undefined)).toBeNull();
    expect(asksLine({ asksLeft: Number.NaN })).toBeNull();
    expect(asksLine({ asksLeft: 3 })).toBeNull();
    expect(asksLine({ asksLeft: 2 })).toBe("2 asks left today");
    expect(asksLine({ asksLeft: 1 })).toBe("1 ask left today");
    expect(asksLine({ asksLeft: 0 })).toBe("No asks left today");
  });

  it("resets at midnight in Nairobi: 23:59 and 00:01 fall on different days", () => {
    const at2359 = new Date("2026-12-15T20:59:00Z"); // 23:59 Nairobi
    const at0001 = new Date("2026-12-15T21:01:00Z"); // 00:01 Nairobi, the 16th
    expect(resetDayOf(at2359)).toBe("2026-12-15");
    expect(resetDayOf(at0001)).toBe("2026-12-16");
    expect(nextResetAt(at2359).toISOString()).toBe("2026-12-15T21:00:00.000Z");
    expect(nextResetAt(at0001).toISOString()).toBe("2026-12-16T21:00:00.000Z");
  });
});

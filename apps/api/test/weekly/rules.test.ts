/** pt5a: the weekly summary's rules on their own, the small-group rule first. No database. */
import { describe, expect, it } from "vitest";
import { duration } from "../../src/modules/weekly/file";
import { FEWER, HELD, SMALL, fold, foldParts, median, wayOf, weekOf, type Figure, type PlanFacts } from "../../src/modules/weekly/summary";

describe("the small-group rule", () => {
  it("shows 0 and 5 or more, and folds 1 to 4", () => {
    expect([0, 1, 2, 4, 5, 26].map(fold)).toEqual([0, FEWER, FEWER, FEWER, 5, 26]);
  });

  it("holds back another number when a small one could be worked out from the total", () => {
    // 12 = 10 + 2: with the 10 shown, the 2 is plain.
    expect(foldParts([10, 2, 0], 12)).toEqual([HELD, FEWER, 0]);
    // The smallest other number is the one held back.
    expect(foldParts([9, 6, 1], 16)).toEqual([9, HELD, FEWER]);
    // Two small ones that could be 1+4 or 2+3 are safe as they are.
    expect(foldParts([7, 3, 2], 12)).toEqual([7, FEWER, FEWER]);
    // Two that can only both be 1, or both be 4.
    expect(foldParts([10, 1, 1], 12)).toEqual([HELD, FEWER, FEWER]);
    expect(foldParts([10, 4, 4], 18)).toEqual([HELD, FEWER, FEWER]);
    // 5 and 1 of 6: holding the 5 alone would not hide the 1, so nothing is shown.
    expect(foldParts([5, 1], 6)).toEqual([HELD, HELD]);
  });

  it("shows no part of a total that is itself held back", () => {
    expect(foldParts([7, 0, 3], HELD)).toEqual([HELD, HELD, HELD]);
  });

  it("folds the parts of a small total", () => {
    expect(foldParts([3, 0, 1], FEWER)).toEqual([FEWER, 0, FEWER]);
  });

  it("never lets a small number be worked out, for every list of up to four parts of 0 to 9", () => {
    // Checked without the code under test: every list of true numbers that would read the same.
    const readsAs = (value: number, shown: Figure) =>
      shown === FEWER ? value >= 1 && value < SMALL : shown === HELD ? value >= SMALL : value === shown;
    const possible = (shown: Figure[], total: number): Set<number>[] => {
      const seen = shown.map(() => new Set<number>());
      const walk = (at: number, left: number, picked: number[]) => {
        if (at === shown.length) {
          if (left === 0) picked.forEach((v, i) => seen[i]!.add(v));
          return;
        }
        for (let v = 0; v <= left; v++) if (readsAs(v, shown[at]!)) walk(at + 1, left - v, [...picked, v]);
      };
      walk(0, total, []);
      return seen;
    };
    const checked = new Set<string>();
    const bad: string[] = [];
    const lists = (n: number): number[][] => (n === 0 ? [[]] : lists(n - 1).flatMap((l) => Array.from({ length: 10 }, (_, v) => [...l, v])));
    for (const n of [2, 3, 4]) {
      for (const parts of lists(n)) {
        const total = parts.reduce((a, b) => a + b, 0);
        if (total < SMALL) continue;
        const shown = foldParts(parts, total);
        // Nothing untrue is shown.
        parts.forEach((v, i) => expect(shown[i] === HELD || readsAs(v, shown[i]!)).toBe(true));
        const key = `${total}:${shown.join(",")}`;
        if (checked.has(key) || !shown.includes(FEWER)) continue;
        checked.add(key);
        possible(shown, total).forEach((values, i) => {
          if (shown[i] === FEWER && values.size < 2) bad.push(`${parts.join("+")} reads ${key}`);
        });
      }
    }
    expect(checked.size).toBeGreaterThan(100);
    expect(bad).toEqual([]);
  }, 60_000);

  it("gives no time for fewer than five plans: it would be one organiser's own", () => {
    expect(median([10, 20, 30, 40])).toBe(FEWER);
    expect(median([50, 10, 30, 20, 40])).toBe(30);
    expect(median([10, 20, 30, 40, 50, 61])).toBe(35);
    expect(duration(FEWER)).toBe("not shown (fewer than 5 plans)");
    expect([45, 120, 150, 1440, 4560].map(duration)).toEqual(["45 min", "2 h", "2 h 30 min", "1 day", "3 days 4 h"]);
  });
});

describe("the week", () => {
  const now = new Date("2027-01-27T09:00:00Z"); // a Wednesday

  it("runs Monday to Sunday on Nairobi's clock", () => {
    const w = weekOf("2027-01-21", now)!;
    expect(w).toMatchObject({ monday: "2027-01-18", sunday: "2027-01-24" });
    expect(w.from.toISOString()).toBe("2027-01-17T21:00:00.000Z");
    expect(w.to.toISOString()).toBe("2027-01-24T21:00:00.000Z");
    expect(weekOf("2027-01-24", now)!.monday).toBe("2027-01-18");
  });

  it("is the last week that ended when none is asked for", () => {
    expect(weekOf(undefined, now)!.monday).toBe("2027-01-18");
    // Sunday 22:30 UTC is already Monday in Nairobi.
    expect(weekOf("", new Date("2027-01-31T22:30:00Z"))!.monday).toBe("2027-01-25");
  });

  it("refuses what is not a day", () => {
    for (const bad of ["2027-02-30", "27-01-18", "last week", "2027-01-18T00:00:00Z", "2027-13-01"]) expect(weekOf(bad, now), bad).toBeNull();
  });
});

describe("the way a plan was decided", () => {
  const plan = { mode: "simple", shape: "pick_place", loop: true, iDecide: false } as PlanFacts;

  it("counts each plan once", () => {
    expect(wayOf(plan)).toBe("simply");
    expect(wayOf({ ...plan, mode: "open" })).toBe("full");
    expect(wayOf({ ...plan, loop: false })).toBe("full");
    expect(wayOf({ ...plan, iDecide: true })).toBe("idecide");
    expect(wayOf({ ...plan, shape: "rsvp" })).toBe("rsvp");
  });
});

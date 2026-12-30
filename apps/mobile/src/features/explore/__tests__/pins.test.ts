// F3 (two circles are clear of each other when their 44 boxes do not touch): dots that a finger could not tell apart are one circle with a number. Made-up points only.
import { describe, expect, it } from "vitest";
import { groupPins } from "../components/AreaMap";

const at = (key: string, x: number, y: number) => ({ key, x, y });

describe("pins on the map (F3)", () => {
  it("joins dots closer than a finger's 44, and leaves the rest alone", () => {
    const groups = groupPins([at("a", 10, 10), at("b", 40, 10), at("c", 200, 200)]);
    expect(groups.map((g) => [...g.keys].sort())).toEqual([["a", "b"], ["c"]]);
  });
  it("no two circles stand closer than 44, and no dot is lost, with 48 dots in one corner", () => {
    const points = Array.from({ length: 48 }, (_, i) => at(`p${i}`, (i * 37) % 160, (i * 53) % 140));
    const groups = groupPins(points);
    expect(groups.flatMap((g) => g.keys)).toHaveLength(48);
    for (const a of groups) for (const b of groups) if (a !== b) expect(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))).toBeGreaterThanOrEqual(44);
  });
});

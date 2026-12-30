// F3: dots that would touch are one circle with a number, so every mark on the map can be tapped.
import { describe, expect, it } from "vitest";
import { TAP, groupSpots, neverParts } from "../lib/mapGroups";

const spot = (id: string, x: number, y = 0) => ({ id, x, y });

describe("dots on the map", () => {
  it("leaves dots a finger can tell apart, and joins those it can not", () => {
    expect(groupSpots([spot("a", 0), spot("b", TAP)]).map((g) => g.ids)).toEqual([["a"], ["b"]]);
    const [g, ...rest] = groupSpots([spot("a", 0), spot("b", TAP - 1)]);
    expect(rest).toEqual([]);
    expect(g).toMatchObject({ ids: ["a", "b"], x: (TAP - 1) / 2 });
  });

  it("no two marks are ever closer than a tap, and no place is lost or drawn twice", () => {
    // 48 spots in a small area, the same each run.
    const spots = Array.from({ length: 48 }, (_, i) => spot(`p${i}`, (i * 37) % 200, (i * 53) % 180));
    const groups = groupSpots(spots);
    for (const a of groups) for (const b of groups) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(TAP);
    expect(groups.flatMap((g) => g.ids).sort()).toEqual(spots.map((s) => s.id).sort());
    expect(groups.length).toBeGreaterThan(1);
  });

  it("closer in, the same places part", () => {
    const at = (zoom: number) => groupSpots([spot("a", 0), spot("b", 20 * zoom), spot("c", 60 * zoom)]).length;
    expect([at(1), at(3)]).toEqual([2, 3]);
  });

  it("knows places that zooming can not part, so their names are shown instead", () => {
    // Drawn six steps out: at the closest the map goes they are 64 times wider.
    expect(neverParts([spot("a", 0), spot("b", 0)], 64)).toBe(true);
    expect(neverParts([spot("a", 0), spot("b", 0.5)], 64)).toBe(true);
    expect(neverParts([spot("a", 0), spot("b", 1)], 64)).toBe(false);
    // Three in a row in one building: the middle holds them together. One far off parts them.
    expect(neverParts([spot("a", 0), spot("b", 0.5), spot("c", 0.8)], 64)).toBe(true);
    expect(neverParts([spot("a", 0), spot("b", 0.5), spot("c", 3)], 64)).toBe(false);
  });
});

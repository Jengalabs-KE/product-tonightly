import { describe, expect, it } from "vitest";
import { pitchMeta } from "../logic/huddle";
import type { Pitch } from "../logic/types";

// Money is written with a no-break space.
const plain = (s: string) => s.replace(/\u00a0/g, " ");

const pitch = (min: number | null, max?: number | null) =>
  ({ target: { category: "outdoors", priceBand: null, pricePerHeadMinor: min, ...(max === undefined ? {} : { priceMaxMinor: max }), currency: "KES" } }) as unknown as Pitch;

describe("a pitched thing to do's price", () => {
  it.each([
    [0, 0, "Outdoors · Free"],
    [50_000, 50_000, "Outdoors · KSh 500 a head"],
    [50_000, 150_000, "Outdoors · From KSh 500 a head"],
    [50_000, null, "Outdoors · From KSh 500 a head"],
    [0, 150_000, "Outdoors · Up to KSh 1,500 a head"],
    [null, 150_000, "Outdoors · Up to KSh 1,500 a head"],
    [null, null, "Outdoors"],
    [0, null, "Outdoors"],
  ])("%s to %s reads %s", (min, max, line) => expect(plain(pitchMeta(pitch(min, max)))).toBe(line));
  it("a place keeps its own words", () => expect(plain(pitchMeta(pitch(240_000)))).toBe("Outdoors · KSh 2,400 a head"));
});

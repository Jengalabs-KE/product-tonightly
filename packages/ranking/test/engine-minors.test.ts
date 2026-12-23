// The minor findings of the one-engine review (.review/ps39-r1.md). Made-up places only.
import { describe, expect, it } from "vitest";
import { suggest, type EngineAsk, type EngineItem } from "../src/engine/index.js";

// Friday 11 Dec 2026, 19:00 in Nairobi.
const AT = new Date("2026-12-11T16:00:00Z");
const ASK: EngineAsk = { surface: "pitch", at: AT };
const place = (id: string, over: Partial<EngineItem> = {}): EngineItem => ({ id, kind: "place", name: `Made-up ${id}`, category: "food", area: "Westlands", status: "open", ...over });

describe("a place that has not opened yet (finding 6)", () => {
  it("is never picked", () => {
    const r = suggest(ASK, [place("a"), place("b", { status: "opening_soon" })]);
    expect(r.picks.map((p) => p.id)).toEqual(["a"]);
    expect(r.leftOut).toEqual({ not_open_yet: 1 });
  });
});

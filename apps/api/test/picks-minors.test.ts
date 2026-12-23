/** The minor findings of the one-engine review (.review/ps39-r1.md), in the callers' pure steps. Made-up places only. */
import { describe, expect, it } from "vitest";
import { choosePicks } from "../src/modules/ask/agents";
import { orderThings, thingPlaceItem } from "../src/modules/ask/engine";
import { tillyCandidates, type GroupCheck, type RankedRowLike } from "../src/modules/places/picks";

// Friday 11 Dec 2026, 19:00 in Nairobi.
const AT = new Date("2026-12-11T16:00:00Z");
const row = (i: number, area: string): RankedRowLike => ({
  kind: "place",
  id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
  display: { name: `Made-up place ${i}`, category: "food", area, status: "open" },
});
const ok = (r: RankedRowLike): GroupCheck => ({ placeId: r.id, name: String(r.display.name), eligible: true, failures: [], unknowns: [], members: [{ B: 1 }], travel: { longest: 20 } });

describe("Tilly's third pick when the caller widened to the city (finding 9)", () => {
  // The caller widens when fewer than 5 places of the area could be open: 3 or 4 there, plus the city.
  it.each([3, 4])("keeps the wider places with %i in the area, so the group gets 3 picks", (inArea) => {
    const rows = [...Array.from({ length: inArea }, (_, i) => row(i + 1, "Westlands")), row(8, "Karen"), row(9, "CBD")];
    const cands = tillyCandidates(rows, rows.map(ok), { at: AT, areas: ["Westlands"] }, () => [], { neighbours: { Westlands: ["Parklands"] } });
    expect(cands.every((c) => c.eligible)).toBe(true);
    const picks = choosePicks(cands, new Set(), 4);
    expect(picks).toHaveLength(3);
    // The asked area still leads: its two places first, one from elsewhere.
    const areaOf = new Map(cands.map((c) => [c.id, c.area]));
    expect(picks.map((p) => areaOf.get(p.id) === "Westlands")).toEqual([true, true, false]);
  });
});

describe("a finder place that has not opened (first review of pfrankm, finding 1)", () => {
  const thing = (id: string, status?: string) => thingPlaceItem({ id, name: id, category: "food", tags: [], area: "Westlands", hours: [], status }, true);

  it("is never in the cards; an open place, or one with no status, stays", () => {
    const r = orderThings({ surface: "explore", at: AT }, [thing("open", "open"), thing("soon", "opening_soon"), thing("unsaid")]);
    expect(r.picks.map((p) => p.id).sort()).toEqual(["open", "unsaid"]);
    expect(r.leftOut).toEqual({ not_open_yet: 1 });
  });
});

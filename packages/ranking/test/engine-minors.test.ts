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

describe("a notice about an area, and an item with no area set (finding 7)", () => {
  const notice = (action: "warn" | "hide", date = "2026-12-11") => ({ advisories: [{ areas: ["CBD"], date, action, note: "Made-up march in the CBD." }] });
  const items = [place("a"), place("b", { area: null })];

  it.each(["hide", "warn"] as const)("carries the %s notice, since it may be in that area", (action) => {
    const r = suggest(ASK, items, notice(action));
    const b = r.picks.find((p) => p.id === "b")!;
    expect(b.warnings).toEqual(["Made-up march in the CBD."]);
    expect(b.flags).toContain("advisory:cbd");
    // An item known to be elsewhere is not touched.
    expect(r.picks.find((p) => p.id === "a")!.warnings).toEqual([]);
  });

  it("carries nothing for a notice on another day", () => {
    const r = suggest(ASK, items, notice("hide", "2026-12-15"));
    expect(r.picks.flatMap((p) => p.warnings)).toEqual([]);
  });

  it("is still left out when the whole city is hidden", () => {
    const r = suggest(ASK, items, { advisories: [{ areas: ["*"], date: "2026-12-11", action: "hide", note: "Made-up flood." }] });
    expect(r.picks).toEqual([]);
  });
});

describe("a budget, and an item with no price (finding 8)", () => {
  const items = [place("priced", { pricePerHead: 800 }), place("unpriced"), place("free", { free: true })];

  it("is kept and says the price is not known", () => {
    const r = suggest({ ...ASK, budgetMax: 1000 }, items);
    const flags = Object.fromEntries(r.picks.map((p) => [p.id, p.flags]));
    expect(flags.unpriced).toContain("price_unknown");
    expect(flags.priced).not.toContain("price_unknown");
    expect(flags.free).not.toContain("price_unknown");
  });

  it("scores lower than it would with no budget asked, like other unconfirmed facts", () => {
    const score = (budgetMax?: number) => suggest({ ...ASK, ...(budgetMax ? { budgetMax } : {}) }, [place("unpriced")]).picks[0]!.score;
    expect(score(1000)).toBeCloseTo(score() - 0.04, 3);
  });

  it("says nothing when no budget is asked", () => {
    expect(suggest(ASK, [place("unpriced")]).picks[0]!.flags).not.toContain("price_unknown");
  });
});

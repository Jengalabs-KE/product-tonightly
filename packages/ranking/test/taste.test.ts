import { describe, expect, it } from "vitest";
import { PERSONA_WEIGHTS, TASTE_TILES, tasteFromOnboarding, tilesFromTags } from "../src/taste.js";

describe("tasteFromOnboarding", () => {
  it("starts from the persona and lifts each tapped tile's category", () => {
    const t = tasteFromOnboarding({ persona: "student", tiles: ["rooftops", "nyama-choma"] });
    expect(t.categoryWeights.drinks).toBe(0.8);
    expect(t.categoryWeights.food).toBe(0.8);
    expect(t.categoryWeights.events).toBe(PERSONA_WEIGHTS.student.events);
    expect(t.topTags.slice(0, 3)).toEqual(["rooftop", "nyama-choma", "grill"]);
  });
  it("assumes nobody likes bars or clubs from their persona alone", () => {
    for (const w of Object.values(PERSONA_WEIGHTS)) expect(Object.keys(w).filter((c) => c === "drinks" || c === "nightlife")).toEqual([]);
  });
  it("ignores unknown tiles and categories, and keeps weights in range", () => {
    const t = tasteFromOnboarding({ tiles: ["nope"], follows: ["business", "casinos"] });
    expect(t.categoryWeights).toEqual({ business: 0.9 });
    expect(t.topTags).toEqual([]);
  });
  it("has the six tiles of the prototype v3 taste pick", () => {
    for (const id of ["rooftops", "nyama-choma", "live-music", "brunch", "gardens", "late-nights"]) expect(TASTE_TILES.map((t) => t.id)).toContain(id);
    const t = tasteFromOnboarding({ tiles: ["gardens", "late-nights"] });
    expect(t.categoryWeights).toEqual({ food: 0.8, nightlife: 0.8 });
    expect(t.topTags).toEqual(["garden", "outdoor", "late-night", "club"]);
  });
  it("every tile names a real category and slug-like words", () => {
    for (const tile of TASTE_TILES) {
      expect(["food", "drinks", "nightlife", "events", "hospitality", "business", "family", "culture", "wellness", "getaways"]).toContain(tile.category);
      for (const w of tile.words) expect(w).toMatch(/^[a-z0-9-]{2,40}$/);
    }
  });
  it("the tiles come back from the stored words, in any order", () => {
    for (const tile of TASTE_TILES) expect(tilesFromTags(tasteFromOnboarding({ tiles: [tile.id] }).topTags)).toEqual([tile.id]);
    const six = ["nyama-choma", "brunch", "rooftops", "live-music", "gardens", "late-nights"];
    expect(tilesFromTags([...tasteFromOnboarding({ tiles: six }).topTags].sort()).sort()).toEqual([...six].sort());
    expect(tilesFromTags(["club", "jazz"])).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";
import { editDistance, norm, parsePrice, parseQuery, type Vocabulary } from "../src/query.js";

const vocab: Vocabulary = {
  areas: [
    { id: "a-westlands", slug: "westlands", name: "Westlands", aliases: [] },
    { id: "a-kilimani", slug: "kilimani", name: "Kilimani", aliases: ["kili", "yaya", "hurlingham"] },
    { id: "a-southbc", slug: "south-b-c", name: "South B/C", aliases: ["south b", "south c"] },
    { id: "a-cbd", slug: "cbd", name: "CBD", aliases: ["town", "city centre"] },
  ],
  tags: [
    { slug: "rooftop", label: "Rooftop", group: "vibe" },
    { slug: "live-music", label: "Live music", group: "vibe" },
    { slug: "vegetarian-options", label: "Vegetarian options", group: "diet" },
    { slug: "halal", label: "Halal", group: "diet" },
    { slug: "date-night", label: "Date night", group: "group" },
    { slug: "new", label: "New", group: "cross" },
  ],
  categories: [{ slug: "food", name: "Food" }],
  subcategories: ["restaurant", "nyama-choma", "sushi", "cocktail-bar"],
};

describe("norm", () => {
  it("drops accents and punctuation like ranking.norm", () => {
    expect(norm("  Café   Señor-Bar! ")).toBe("cafe senor bar");
  });
});

describe("editDistance", () => {
  it("counts swaps as one edit", () => {
    expect(editDistance("resturant", "restaurant")).toBe(1);
    expect(editDistance("sushy", "sushi")).toBe(1);
    expect(editDistance("abcd", "badc", 1)).toBe(2);
  });
});

describe("parsePrice", () => {
  it.each([
    ["dinner under 2k", 200_000],
    ["below KES 1,500", 150_000],
    ["less than 3000", 300_000],
    ["< 2500", 250_000],
    ["brunch 2k max", 200_000],
  ])("%s", (q, minor) => expect(parsePrice(q)?.maxPriceMinor).toBe(minor));
  it("ignores numbers that are not a price cap", () => {
    expect(parsePrice("table for 6")).toBeNull();
    expect(parsePrice("under 5")).toBeNull();
  });
});

describe("parsePrice: numbers that are not prices", () => {
  it.each(["venue for up to 100 guests", "deals up to 50% off", "bar under 60 minutes away", "table for 12", "under 5 km"])("%s", (q) =>
    expect(parsePrice(q)).toBeNull(),
  );
  it("still reads a plain large number and currency words", () => {
    expect(parsePrice("dinner under 1500")?.maxPriceMinor).toBe(150_000);
    expect(parsePrice("under ksh 800")?.maxPriceMinor).toBe(80_000);
  });
});

describe("parseQuery", () => {
  it("reads area, tag and price, and keeps the rest as text", () => {
    const p = parseQuery("rooftop in Westlands under 2k", vocab);
    expect(p.areaIds).toEqual(["a-westlands"]);
    expect(p.tags).toContain("rooftop");
    expect(p.maxPriceMinor).toBe(200_000);
    expect(p.text).toBe("rooftop");
  });
  it("knows aliases and two-word areas", () => {
    expect(parseQuery("brunch kili", vocab).areaIds).toEqual(["a-kilimani"]);
    expect(parseQuery("nyama choma south b", vocab).areaIds).toEqual(["a-southbc"]);
  });
  it("corrects a near-miss of an area", () => {
    const p = parseQuery("sushi westland", vocab);
    expect(p.areaIds).toEqual(["a-westlands"]);
  });
  it("adds corrections next to the original word", () => {
    const p = parseQuery("resturant", vocab);
    expect(p.text).toBe("resturant restaurant");
    expect(p.corrections).toContainEqual({ from: "resturant", to: "restaurant" });
  });
  it("maps diet words to the diet tags", () => {
    const p = parseQuery("vegetarian kilimani", vocab);
    expect(p.diets).toEqual(["vegetarian"]);
    expect(p.tags).toContain("vegetarian-options");
    expect(p.text).toContain("vegetarian");
  });
  it("reads open now and tonight", () => {
    expect(parseQuery("open now cafe", vocab).openNow).toBe(true);
    const t = parseQuery("live music tonight", vocab);
    expect(t.tonight).toBe(true);
    expect(t.tags).toContain("live-music");
    expect(t.text).toBe("live music");
  });
  it("never turns a short tag into a fuzzy match", () => {
    expect(parseQuery("news", vocab).tags).not.toContain("new");
  });
  it("hints events for event words", () => {
    expect(parseQuery("comedy show", vocab).kinds).toEqual(["event", "place"]);
  });
  it("leans on category words inside a longer query, filters when alone", () => {
    const v = { ...vocab, categories: [{ slug: "business", name: "Business" }] };
    const p = parseQuery("business lunch westlands", v);
    expect(p.categories).toEqual([]);
    expect(p.boostCategories).toContain("business");
    expect(parseQuery("nightlife", v).categories).toEqual(["nightlife"]);
    expect(parseQuery("comedy events tonight", v).categories).toEqual([]);
  });
  it("does not turn short ordinary words into areas", () => {
    expect(parseQuery("sit down dinner", vocab).areaIds).toEqual([]);
    expect(parseQuery("gown shop", vocab).areaIds).toEqual([]);
    expect(parseQuery("sasa hivi", vocab).corrections).toEqual([]);
  });
  it("handles empty and long input", () => {
    expect(parseQuery("", vocab).text).toBe("");
    expect(parseQuery("x".repeat(1000), vocab).text.length).toBeLessThanOrEqual(200);
  });
});

import { PLACE_CATEGORIES, type PlacePin } from "@tonightly/core";
import { describe, expect, it } from "vitest";
import { CATEGORY_COLORS, DEFAULT_CATEGORIES } from "../lib/categories";
import { countByCategory, filterPins, humanise, inBounds, toFeatureCollection } from "../lib/places";

const pin = (id: string, name: string, category: PlacePin["category"], lng = 36.82, lat = -1.28): PlacePin => ({
  id,
  name,
  category,
  subcategory: null,
  location: { lng, lat },
  address: null,
});

const pins = [
  pin("1", "Test Rooftop", "drinks"),
  pin("2", "Test Grill", "food"),
  pin("3", "Test Hardware", "other"),
  pin("4", "Far Away Bar", "drinks", 39.6, -4.0),
];

describe("places helpers", () => {
  it("filters by category and name", () => {
    expect(filterPins(pins, new Set(["drinks"])).map((p) => p.id)).toEqual(["1", "4"]);
    expect(filterPins(pins, new Set(["drinks", "food"]), "grill").map((p) => p.id)).toEqual(["2"]);
  });

  it("keeps only places inside the map view", () => {
    const view = { west: 36.6, south: -1.5, east: 37.1, north: -1.1 };
    expect(inBounds(pins, view).map((p) => p.id)).toEqual(["1", "2", "3"]);
  });

  it("counts per category", () => {
    expect(countByCategory(pins)).toEqual({ drinks: 2, food: 1, other: 1 });
  });

  it("builds GeoJSON with lng, lat order", () => {
    const fc = toFeatureCollection([pins[0]!]);
    expect(fc.features[0]!.geometry.coordinates).toEqual([36.82, -1.28]);
  });

  it("gives every category a colour and starts with the everyday catch-all off", () => {
    for (const c of PLACE_CATEGORIES) expect(CATEGORY_COLORS[c]).toMatch(/^#[0-9A-F]{6}$/i);
    expect(DEFAULT_CATEGORIES).toHaveLength(10);
    expect(DEFAULT_CATEGORIES).not.toContain("other");
    expect(humanise("italian_restaurant")).toBe("Italian restaurant");
  });
});

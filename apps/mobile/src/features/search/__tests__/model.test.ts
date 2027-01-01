import { SearchQuery } from "@tonightly/contracts";
import { describe, expect, it } from "vitest";
import { EMPTY, RIGHT_NOW_TRAVEL_MIN, filterCount, isBlank, keyOf, splitForMap, toQuery, understoodWords, type SearchState } from "../model";
import { applyQuery } from "./fakeSearch";

const s = (patch: Partial<SearchState>): SearchState => ({ ...EMPTY, ...patch });

describe("search model: state to the real GET /search query", () => {
  it("every query it builds passes the route's own contract", () => {
    const states = [
      s({ q: "rooftop" }),
      s({ rightNow: true }),
      s({ categories: ["food", "drinks"], tags: ["rooftop", "live-music"], kinds: ["event"], openNow: true, maxPriceBand: 2, minRating: 4.5, bookable: true }),
    ];
    for (const st of states) {
      const parsed = SearchQuery.safeParse(toQuery(st, { lat: -1.27, lng: 36.8 }, 20));
      expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
    }
  });

  it("chips and filters each add a condition", () => {
    const q = toQuery(s({ categories: ["food", "drinks"], tags: ["rooftop"], kinds: ["place"], openNow: true, maxPriceBand: 2, minRating: 4, bookable: true }));
    expect(q).toMatchObject({ categories: "food,drinks", tags: "rooftop", kinds: "place", openNow: "true", maxPriceBand: 2, minRating: 4, bookable: "true" });
  });

  it("with Everything on it names no kind, whatever filter is on, and skips by the number it is given", () => {
    // The search must give the whole list for this question (packages/ranking/test/db/whole-pages.test.ts).
    const filters: [Partial<SearchState>, object][] = [
      [{ bookable: true }, { bookable: "true" }],
      [{ minRating: 4 }, { minRating: 4 }],
      [{ maxPriceBand: 2 }, { maxPriceBand: 2 }],
      [{ tags: ["live-music"] }, { tags: "live-music" }],
    ];
    for (const [patch, sent] of filters) {
      expect(toQuery(s(patch))).toEqual({ ...sent, limit: 20 });
      expect(toQuery(s({ ...patch, q: "lantern" }), {}, 40)).toEqual({ q: "lantern", ...sent, limit: 20, offset: 40 });
    }
  });

  it("Right Now asks for places open now within 30 minutes", () => {
    const q = toQuery(s({ rightNow: true, kinds: ["event"] }));
    expect(q).toMatchObject({ kinds: "place", openNow: "true", maxTravelMin: RIGHT_NOW_TRAVEL_MIN });
  });

  it("sends a point only when both halves are there", () => {
    expect(toQuery(s({ q: "x" }), { lat: -1.2 })).not.toHaveProperty("lat");
    expect(toQuery(s({ q: "x" }), { lat: -1.2, lng: 36.8 })).toMatchObject({ lat: -1.2, lng: 36.8 });
    // The marker: `device` unless the area was picked; none without a point.
    expect(toQuery(s({ q: "x" }), { lat: -1.2, lng: 36.8 })).toMatchObject({ pointFrom: "device" });
    expect(toQuery(s({ q: "x" }), { lat: -1.2, lng: 36.8, pointFrom: "device" })).toMatchObject({ pointFrom: "device" });
    expect(toQuery(s({ q: "x" }), { lat: -1.2, lng: 36.8, pointFrom: "area" })).toMatchObject({ pointFrom: "area" });
    expect(toQuery(s({ q: "x" }))).not.toHaveProperty("pointFrom");
  });

  it("chips and filters narrow results (fake route with the same filters)", () => {
    const all = applyQuery(toQuery(s({ q: "test" }))).length;
    const food = applyQuery(toQuery(s({ q: "test", categories: ["food"] }))).length;
    const rooftopFood = applyQuery(toQuery(s({ q: "test", categories: ["food"], tags: ["rooftop"] }))).length;
    const openRooftopFood = applyQuery(toQuery(s({ q: "test", categories: ["food"], tags: ["rooftop"], openNow: true }))).length;
    expect(all).toBe(6);
    expect(food).toBeLessThan(all);
    expect(rooftopFood).toBeLessThan(food);
    expect(openRooftopFood).toBeLessThan(rooftopFood);
  });

  it("blank, keys and the filter count", () => {
    expect(isBlank(EMPTY)).toBe(true);
    expect(isBlank(s({ q: "  " }))).toBe(true);
    expect(isBlank(s({ rightNow: true }))).toBe(false);
    expect(keyOf(s({ tags: ["a"] }))).not.toBe(keyOf(s({ tags: ["b"] })));
    expect(filterCount(s({ kinds: ["place"], openNow: true, maxPriceBand: 1, minRating: 4, bookable: true }))).toBe(5);
  });

  it("the map split keeps every result: pins plus not-on-the-map equals the list", () => {
    const items = [{ id: "a", lat: 1, lng: 2 }, { id: "b", lat: null, lng: null }, { id: "c", lat: 3, lng: 4 }];
    const { pinned, offMap } = splitForMap(items);
    expect(pinned.map((x) => x.id)).toEqual(["a", "c"]);
    expect(offMap.map((x) => x.id)).toEqual(["b"]);
    expect([...pinned, ...offMap].map((x) => x.id).sort()).toEqual(items.map((x) => x.id).sort());
  });

  it("says what the words were read as", () => {
    expect(understoodWords({ areas: ["Westlands"], tags: ["rooftop", "kid-friendly"], openNow: true })).toEqual(["Westlands", "Rooftop", "kid friendly", "Open now"]);
    expect(understoodWords(undefined)).toEqual([]);
  });
});

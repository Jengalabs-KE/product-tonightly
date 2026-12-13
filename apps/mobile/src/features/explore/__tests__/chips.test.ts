import { SearchQuery } from "@tonightly/contracts";
import { describe, expect, it } from "vitest";
import { filterCount } from "../components/FiltersSheet";
import { anyQuick, clearQuick, isOn, toggleQuick } from "../components/QuickChips";
import { basicCanApply, searchQuery, type Filters } from "../hub/feeds";

/** pt26: Explore's one-tap chips, as the query GET /search gets. */
const where = { lat: -1.26, lng: 36.8, pointFrom: "area" as const };

describe("quick chips", () => {
  it("each chip adds its own filter to the search", () => {
    const q = (f: Filters) => searchQuery("", f, where);
    expect(q(toggleQuick({}, "open"))).toMatchObject({ openNow: true });
    expect(q(toggleQuick({}, "near"))).toMatchObject({ radiusKm: 2 });
    expect(q(toggleQuick({}, "price"))).toMatchObject({ maxPriceMinor: 250_000 });
    expect(q(toggleQuick({}, "rated"))).toMatchObject({ minRating: 4 });
    expect(q(toggleQuick({}, { vibe: "chill" }))).toMatchObject({ vibes: "chill" });
  });

  it("two or more chips go in one search, so they mean all of them", () => {
    let f: Filters = {};
    for (const k of ["open", "near", "price", "rated"] as const) f = toggleQuick(f, k);
    f = toggleQuick(toggleQuick(f, { vibe: "quick-bite" }), { vibe: "good-for-dates" });
    const q = searchQuery("", f, where);
    expect(q).toMatchObject({ openNow: true, radiusKm: 2, maxPriceMinor: 250_000, minRating: 4, vibes: "good-for-dates,quick-bite" });
    const parsed = SearchQuery.parse(Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])));
    expect(parsed).toMatchObject({ openNow: true, radiusKm: 2, minRating: 4, vibes: ["good-for-dates", "quick-bite"] });
  });

  it("a second tap turns a chip off; Clear takes every chip off and keeps the rest", () => {
    const on = toggleQuick(toggleQuick({ categories: ["food"], diets: ["vegan"] }, "open"), { vibe: "chill" });
    expect(isOn(on, "open") && isOn(on, { vibe: "chill" })).toBe(true);
    expect(isOn(toggleQuick(on, "open"), "open")).toBe(false);
    expect(toggleQuick(on, { vibe: "chill" }).vibes).toBeUndefined();
    const cleared = clearQuick(on);
    expect(anyQuick(cleared)).toBe(false);
    expect(cleared).toMatchObject({ categories: ["food"], diets: ["vegan"] });
  });

  it("counts on the Filters button and need the full search", () => {
    const f = toggleQuick(toggleQuick({}, "near"), { vibe: "chill" });
    expect(filterCount(f)).toBe(2);
    expect(basicCanApply(f)).toBe(false);
    expect(basicCanApply({})).toBe(true);
  });
});

describe("going-out places only", () => {
  it("with no kind of night picked, asks the server to leave everyday places out (no category list)", () => {
    expect(searchQuery("", {}, where)).toMatchObject({ categories: undefined, goingOut: "true" });
    expect(searchQuery("nightlife", toggleQuick({}, "open"), where)).toMatchObject({ categories: undefined, goingOut: "true" });
    expect(SearchQuery.parse(searchQuery("", {}, where)).goingOut).toBe(true);
    expect(searchQuery("", { categories: ["drinks"] }, where)).toMatchObject({ categories: "drinks", goingOut: undefined });
  });

  it("no new filter sent when no chip is on", () => {
    const q = searchQuery("x", {}, where);
    expect(q.radiusKm).toBeUndefined();
    expect(q.vibes).toBeUndefined();
  });
});

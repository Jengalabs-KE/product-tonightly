import { describe, expect, it } from "vitest";
import { FIRST_CATEGORIES, isDrinksOffer, isNightlife, isNightlifeRow, NIGHTLIFE_CATEGORIES, planAsksNightlife, tagsAskNightlife } from "../src/index";
import { GOING_OUT } from "../src/engine/index";

describe("what is a bar, a club or a drinks offer", () => {
  it("puts every going-out category in exactly one list, so a new one is a choice", () => {
    expect([...FIRST_CATEGORIES, ...NIGHTLIFE_CATEGORIES].sort()).toEqual([...GOING_OUT].sort());
  });

  it.each([
    [{ kind: "place", category: "drinks" }, true],
    [{ kind: "place", category: "nightlife", subcategory: "live-music" }, true],
    [{ kind: "place", category: "hospitality", subcategory: "Wine Bar" }, true],
    [{ kind: "place", category: "food", subcategory: "restaurant" }, false],
    [{ kind: "event", category: "nightlife", tags: ["nightlife-comedy"] }, false],
    [{ kind: "event", category: "nightlife", tags: ["live-music", "club"] }, true],
    [{ kind: "event", category: "nightlife" }, true],
    [{ kind: "event", category: "events", tags: ["theatre"] }, false],
  ])("%j is nightlife: %s", (x, want) => expect(isNightlife(x)).toBe(want));

  it("reads a row of the ranking SQL, and leaves other kinds alone", () => {
    expect(isNightlifeRow({ kind: "event", display: { category: "nightlife", subcategories: ["jazz"] } })).toBe(false);
    expect(isNightlifeRow({ kind: "place", display: { category: "drinks" } })).toBe(true);
    expect(isNightlifeRow({ kind: "take", display: { category: "drinks" } })).toBe(false);
  });

  it("takes only drinks and a night out as asking", () => {
    expect(["drinks", "night_out"].every(planAsksNightlife)).toBe(true);
    for (const o of ["dinner", "birthday", "other", null, undefined]) expect(planAsksNightlife(o)).toBe(false);
  });

  it("a tag filter asks only when the tag names a night out", () => {
    for (const t of ["rooftop", "live-music", "late-night", "good-cocktails"]) expect(tagsAskNightlife([t]), t).toBe(true);
    for (const t of ["good-for-dates", "big-groups", "with-friends", "outdoor", "brunch", "vegan"]) expect(tagsAskNightlife([t]), t).toBe(false);
    expect(tagsAskNightlife(["big-groups", "rooftop"])).toBe(true);
    expect(tagsAskNightlife(undefined)).toBe(false);
  });

  it.each([
    ["Happy hour, 5 to 7", true], ["Free glass of wine with dinner", true], ["Tusker bucket", true], ["Bottomless brunch", true],
    ["Free soft drink with lunch", false], ["Alcohol-free cocktails, half price", false], ["Ginger chicken, half price", false], ["Two pizzas for one", false],
  ])("%s is a drinks offer: %s", (title, want) => expect(isDrinksOffer({ category: "food", title })).toBe(want));
});

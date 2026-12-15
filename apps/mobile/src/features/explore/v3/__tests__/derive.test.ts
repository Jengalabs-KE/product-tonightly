/** pb3c, phone: what each v3 screen shows is worked out from the state, the same way the web does it. */
import { EXPLORE_PLACES, parseV3, type V3State } from "@tonightly/contracts";
import { describe, expect, it } from "vitest";
import { areaPlaces, effectiveScreen, exploreV3From, pointerFor, visible, withoutLooking } from "../derive";

const at = (o: Partial<V3State>): V3State => ({ ...parseV3({}), ...o });

describe("visible and areaPlaces", () => {
  it("filters by the chips and puts unknown hours last, best match first", () => {
    const west = areaPlaces("Westlands", []);
    expect(west.map((p) => p.id)).toEqual(["p-sky", "p-acacia", "p-jazz", "p-old", "p-nohrs"]);
    expect(areaPlaces("Westlands", ["Open now"]).some((p) => p.openUntil === null)).toBe(false);
  });
  it("all areas when the area is null, and chips narrow the list", () => {
    expect(visible(null, [])).toHaveLength(EXPLORE_PLACES.length);
    expect(visible(null, ["Rooftop"]).map((p) => p.id)).toEqual(["p-sky"]);
  });
});

describe("pointerFor", () => {
  it("names the other area with the most matches, from data and the chip words", () => {
    expect(pointerFor("Karen", ["Live music"])?.text).toBe("Westlands has 2 places with live music open now.");
  });
  it("is null when no other area has a match", () => {
    expect(pointerFor("Karen", ["Choma", "Rooftop"])).toBeNull();
  });
});

describe("effectiveScreen", () => {
  it("shows the empty screens when nothing matches", () => {
    expect(effectiveScreen(at({ screen: "explore-area", area: "Karen", chips: ["Live music"] }))).toBe("explore-empty");
    expect(effectiveScreen(at({ screen: "explore-filtered", chips: ["Choma", "Rooftop"] }))).toBe("explore-empty");
    expect(effectiveScreen(at({ screen: "explore-map", area: "Karen", chips: ["Live music"] }))).toBe("explore-map-empty");
    expect(effectiveScreen(at({ screen: "explore-area", area: "Kileleshwa" }))).toBe("explore-empty");
  });
  it("leaves screens with matches alone", () => {
    expect(effectiveScreen(at({ screen: "explore-area", area: "Westlands" }))).toBe("explore-area");
    expect(effectiveScreen(at({ screen: "explore-map", area: "Westlands", chips: ["Open now"] }))).toBe("explore-map");
  });
  it("a search with words and no match is the empty search", () => {
    expect(effectiveScreen(at({ screen: "search", q: "zzzz" }))).toBe("search-empty");
    expect(effectiveScreen(at({ screen: "search", q: "rooftop" }))).toBe("search");
  });
});

describe("withoutLooking", () => {
  it("removes the words behind one Looking-for chip and keeps the rest", () => {
    expect(withoutLooking("live music westlands", "Live music")).toBe("westlands");
    expect(withoutLooking("rooftop jazz", "Rooftop")).toBe("jazz");
  });
});

describe("the setting", () => {
  it("is on only for 1", () => {
    expect(exploreV3From("1")).toBe(true);
    expect(exploreV3From(" 1 ")).toBe(true);
    expect(exploreV3From("0")).toBe(false);
    expect(exploreV3From(undefined)).toBe(false);
  });
});

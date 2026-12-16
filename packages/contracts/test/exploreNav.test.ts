// Explore v3 taps: each screen's taps are actions; `step` says where an action goes. The journeys of
// the brief (section 3, "Taps that must work") are walked here, and every screen has a way out.
import { describe, expect, it } from "vitest";
import { EXITS, SCREENS, hrefV3, parseV3, screenWhenOffline, step, type Action, type V3State } from "../src/exploreNav";

const start: V3State = { screen: "explore", area: "Westlands", chips: [], located: false, lowData: false };
const walk = (s: V3State, ...a: Action[]) => a.reduce(step, s);

describe("taps that must work", () => {
  it("explore -> area card -> area -> map -> pin -> place page", () => {
    const area = walk(start, { type: "area", area: "Kilimani" });
    expect(area).toMatchObject({ screen: "explore-area", area: "Kilimani" });
    expect(walk(area, { type: "map" }).screen).toBe("explore-map");
    const pin = walk(area, { type: "map" }, { type: "pin", id: "p-sky" });
    expect(pin).toMatchObject({ screen: "explore-map-pin", pin: "p-sky" });
    expect(walk(pin, { type: "open-place" }).screen).toBe("place");
  });
  it("explore -> map card -> map", () => expect(walk(start, { type: "map" }).screen).toBe("explore-map"));
  it("explore -> chip -> filtered -> Reset -> explore", () => {
    const f = walk(start, { type: "chip", chip: "Live music" });
    expect(f).toMatchObject({ screen: "explore-filtered", chips: ["Live music"] });
    expect(walk(f, { type: "reset" })).toMatchObject({ screen: "explore", chips: [] });
  });
  it("explore -> search -> Cancel -> explore", () => {
    const s = walk(start, { type: "search" });
    expect(s.screen).toBe("search");
    expect(walk(s, { type: "back" }).screen).toBe("explore");
  });
  it("area chip switches area", () => {
    expect(walk(start, { type: "area", area: "Kilimani" }, { type: "area", area: "CBD" })).toMatchObject({ screen: "explore-area", area: "CBD" });
  });
  it("empty: Drop Open now keeps the other chips, shows the area list", () => {
    const e: V3State = { ...start, screen: "explore-empty", area: "Karen", chips: ["Open now", "Live music"] };
    expect(walk(e, { type: "drop", chip: "Open now" })).toMatchObject({ screen: "explore-area", area: "Karen", chips: ["Live music"] });
    expect(walk(e, { type: "show-area", area: "Westlands" })).toMatchObject({ screen: "explore-area", area: "Westlands" });
    expect(walk(e, { type: "map" }).screen).toBe("explore-map-empty");
    expect(walk(walk(e, { type: "map" }), { type: "show-area-map", area: "Westlands" })).toMatchObject({ screen: "explore-map", area: "Westlands", chips: ["Open now", "Live music"] });
  });
  it("offline -> map button -> map offline -> Try again -> map", () => {
    const o: V3State = { ...start, screen: "explore-offline" };
    const m = walk(o, { type: "map" });
    expect(m.screen).toBe("explore-map-offline");
    expect(walk(m, { type: "retry" }).screen).toBe("explore-map");
  });
  it("error -> Try again -> area list; Back to all areas -> explore", () => {
    const e: V3State = { ...start, screen: "explore-error", area: "Kilimani" };
    expect(walk(e, { type: "retry" })).toMatchObject({ screen: "explore-area", area: "Kilimani" });
    expect(walk(e, { type: "all-areas" }).screen).toBe("explore");
  });
  it("locate asks consent first, and Not now keeps location off", () => {
    const m: V3State = { ...start, screen: "explore-map" };
    const c = walk(m, { type: "locate" });
    expect(c.screen).toBe("location-consent");
    expect(walk(c, { type: "not-now" })).toMatchObject({ screen: "explore-map", located: false });
    expect(walk(c, { type: "allow-location" })).toMatchObject({ screen: "explore-map", located: true });
  });
  it("low data: Change opens the Me setting", () => {
    expect(walk({ ...start, screen: "low-data", lowData: true }, { type: "change-low-data" }).screen).toBe("me-low-data");
  });
});

describe("filters and search", () => {
  it("filters sheet applies chips, and none returns home", () => {
    expect(walk(start, { type: "filters" }).screen).toBe("filters");
    expect(walk(start, { type: "filters" }, { type: "set-chips", chips: ["Rooftop", "Bogus"] })).toMatchObject({ screen: "explore-filtered", chips: ["Rooftop"] });
    expect(walk(start, { type: "filters" }, { type: "set-chips", chips: [] }).screen).toBe("explore");
  });
  it("a filter row toggles in place", () => {
    const f = walk(start, { type: "filters" }, { type: "toggle-filter", chip: "Rooftop" });
    expect(f).toMatchObject({ screen: "filters", chips: ["Rooftop"] });
    expect(walk(f, { type: "toggle-filter", chip: "Rooftop" }).chips).toEqual([]);
  });
  it("search with a hit stays on search, with none goes to search-empty, and the words ride in the address", () => {
    const hit = walk(start, { type: "search" }, { type: "search-submit", q: "rooftop" });
    expect(hit).toMatchObject({ screen: "search", q: "rooftop" });
    const none = walk(start, { type: "search" }, { type: "search-submit", q: "zzzz" });
    expect(none).toMatchObject({ screen: "search-empty", q: "zzzz" });
    expect(parseV3(Object.fromEntries(new URL(`http://x${hrefV3(none)}`).searchParams)).q).toBe("zzzz");
  });
});

describe("every screen has a way out", () => {
  for (const s of SCREENS) it(s, () => expect(EXITS[s].length).toBeGreaterThan(0));
});

describe("the address holds the state", () => {
  it("round trips", () => {
    const s: V3State = { screen: "explore-area", area: "Karen", chips: ["Open now", "Live music"], located: true, lowData: false, pin: "p-sky" };
    // Location is never in the address: a shared link cannot switch distances on.
    expect(parseV3(Object.fromEntries(new URL(`http://x${hrefV3(s)}`).searchParams))).toEqual({ ...s, located: false });
    expect(hrefV3(s)).not.toContain("located");
  });
  it("drops what it does not know", () => {
    expect(parseV3({ screen: "nope", area: "Atlantis", chips: "Open now,Bogus", located: "1" })).toEqual({ screen: "explore", area: "Westlands", chips: ["Open now"], located: false, lowData: false });
  });
  it("low data and the chips ride along on every tap", () => {
    const s: V3State = { screen: "explore-area", area: "Karen", chips: ["Tonight"], located: false, lowData: true };
    expect(parseV3(Object.fromEntries(new URL(`http://x${hrefV3(s)}`).searchParams))).toEqual(s);
    expect(step(s, { type: "map" })).toMatchObject({ lowData: true, chips: ["Tonight"] });
  });
  it("home is a bare address", () => expect(hrefV3(start)).toBe("/explore"));
});

describe("no internet (pb3d)", () => {
  it("online changes nothing, for every screen", () => {
    for (const sc of SCREENS) expect(screenWhenOffline(sc, false)).toBe(sc);
  });
  it("offline: lists become the offline list, the map becomes the offline map, the rest stay", () => {
    for (const sc of ["explore", "explore-area", "explore-filtered", "explore-empty", "low-data", "explore-error"] as const) expect(screenWhenOffline(sc, true)).toBe("explore-offline");
    for (const sc of ["explore-map", "explore-map-pin", "explore-map-empty"] as const) expect(screenWhenOffline(sc, true)).toBe("explore-map-offline");
    for (const sc of ["search", "search-empty", "filters", "location-consent", "place", "me-low-data", "explore-offline", "explore-map-offline"] as const) expect(screenWhenOffline(sc, true)).toBe(sc);
  });
  it("every offline screen it can return has a way out", () => {
    for (const sc of SCREENS) expect(EXITS[screenWhenOffline(sc, true)].length).toBeGreaterThan(0);
  });
  it("Try again on the offline map goes back to the map, not the list", () => {
    expect(step({ ...start, screen: "explore-map" }, { type: "retry" }).screen).toBe("explore-map");
    expect(step({ ...start, screen: "explore-map-offline" }, { type: "retry" }).screen).toBe("explore-map");
    expect(step({ ...start, screen: "explore-error" }, { type: "retry" }).screen).toBe("explore-area");
  });
});

describe("Back remembers where you came from (pb3d)", () => {
  const area = step(start, { type: "area", area: "Kilimani" });
  it("home -> area -> map -> Back is the area, then the home", () => {
    const map = step(area, { type: "map" });
    const b1 = step(map, { type: "back" });
    expect(b1).toMatchObject({ screen: "explore-area", area: "Kilimani" });
    expect(step(b1, { type: "back" }).screen).toBe("explore");
  });
  it("home -> map -> Back is the home", () => {
    expect(step(step(start, { type: "map" }), { type: "back" }).screen).toBe("explore");
  });
  it("area -> search -> Back is the area (it used to be the home)", () => {
    expect(step(step(area, { type: "search" }), { type: "back" }).screen).toBe("explore-area");
  });
  it("filtered list from the home chips -> map -> Back is the filtered list, chips kept", () => {
    const f = step(start, { type: "chip", chip: "Rooftop" });
    const b = step(step(f, { type: "map" }), { type: "back" });
    expect(b).toMatchObject({ screen: "explore-filtered", chips: ["Rooftop"] });
  });
  it("map and List do not trap Back in a loop: area -> map -> List -> Back is the home", () => {
    const l = step(step(area, { type: "map" }), { type: "list" });
    expect(l.screen).toBe("explore-area");
    expect(step(l, { type: "back" }).screen).toBe("explore");
  });
  it("a pin and the location ask sit on top of the map and come back to it; the map then returns where it came from", () => {
    const map = step(area, { type: "map" });
    const pin = step(map, { type: "pin", id: "p-sky" });
    const b = step(pin, { type: "back" });
    expect(b.screen).toBe("explore-map");
    const consent = step(b, { type: "locate" });
    expect(step(consent, { type: "back" }).screen).toBe("explore-map");
    expect(step(step(consent, { type: "not-now" }), { type: "back" }).screen).toBe("explore-area");
  });
  it("switching area on the area screen keeps the page we came from", () => {
    const k = step(step(start, { type: "chip", chip: "Rooftop" }), { type: "area", area: "Karen" });
    expect(k.from).toBe("explore-filtered");
    expect(step(step(k, { type: "area", area: "CBD" }), { type: "back" }).screen).toBe("explore-filtered");
  });
  it("the address keeps it (from=), drops anything that is not a real page, and a stale from never traps Back", () => {
    expect(parseV3({ screen: "explore-map", from: "explore-area" }).from).toBe("explore-area");
    expect(parseV3({ screen: "explore-map", from: "place" }).from).toBeUndefined();
    expect(parseV3({ from: "nonsense" }).from).toBeUndefined();
    expect(hrefV3({ ...start, screen: "explore-map", from: "explore-area" })).toContain("from=explore-area");
    expect(step({ ...start, screen: "explore-map", from: "explore-map" }, { type: "back" }).screen).toBe("explore");
  });
  it("a search with no match keeps the page before it: area -> search -> no match -> Back is the area", () => {
    const empty = step(step(area, { type: "search" }), { type: "search-submit", q: "zzzz" });
    expect(empty.screen).toBe("search-empty");
    expect(empty.from).toBe("explore-area");
    expect(step(empty, { type: "back" }).screen).toBe("explore-area");
  });
  it("chips dropped while away: a Back to the filtered page with no chips is the home", () => {
    const filtered = step(start, { type: "chip", chip: "Live music" });
    const dropped = step(step(filtered, { type: "area", area: "Karen" }), { type: "drop", chip: "Live music" });
    expect(dropped.chips).toEqual([]);
    expect(step(dropped, { type: "back" }).screen).toBe("explore");
  });
  it("the filters sheet goes back to the page that opened it", () => {
    expect(step(step(area, { type: "filters" }), { type: "back" }).screen).toBe("explore-area");
    expect(step(step(start, { type: "filters" }), { type: "back" }).screen).toBe("explore");
  });
});

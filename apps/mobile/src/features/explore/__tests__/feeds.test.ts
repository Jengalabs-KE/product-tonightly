import { describe, expect, it } from "vitest";
import { FEEDS } from "../../../../../../packages/ranking/src/types";
import { takeRoutes } from "../../../../../api/src/modules/takes/contract";
import { makeClient } from "@/src/shell/api";
import { makeHubCaller } from "../hub/call";
import { fromContractPlace, fromRanking, type HubItem } from "../hub/cards";
import { loadFeed, search, type HubSource } from "../hub/feeds";
import { FEED_NAMES, hubRoutes } from "../hub/routes";
import { hubFake, type Mount } from "./hubFake";

const NOW = new Date("2026-11-30T15:30:00Z");

function source(mount: Mount = {}) {
  const fake = hubFake({ mount, now: NOW });
  const session = { getAccessToken: async () => null, invalidateAccess: () => undefined, getState: () => ({ status: "signedOut" as const }) };
  const deps = { deviceId: "device-abc-123", fetch: fake.fetch, baseUrl: "http://api.test" };
  const src: HubSource = { api: makeClient(() => null, { ...deps, validate: true }), hub: makeHubCaller({ ...deps, session }), now: () => NOW };
  return { src, fake };
}

/** B13 "done": every card shows its source and when it was checked. */
function hasProof(i: HubItem) {
  expect(i.source.length).toBeGreaterThan(0);
  expect(i.checked.text.length).toBeGreaterThan(0);
}

describe("routes not in packages/contracts yet", () => {
  it("match B30's contract", () => {
    for (const name of ["getPlaceRatings", "listPlaceTakes", "listEventTakes", "createReport"] as const) {
      expect({ method: hubRoutes[name].method, path: hubRoutes[name].path }).toEqual({ method: takeRoutes[name].method, path: takeRoutes[name].path });
    }
  });
  it("name B25's twelve feeds", () => {
    expect([...FEED_NAMES].sort()).toEqual([...FEEDS].sort());
  });
});

describe("feeds", () => {
  it("uses B25's ranked feed when the API has it, with words for every flag", async () => {
    const { src } = source();
    const r = await loadFeed(src, "for_you", { lat: -1.26, lng: 36.8 });
    expect(r.mode).toBe("ranked");
    expect(r.items.length).toBe(8);
    r.items.forEach(hasProof);
    expect(r.items[0]!.badges.map((b) => b.text)).toContain("Peanut allergy: not confirmed");
    expect(r.items[1]!.badges.map((b) => b.text)).toEqual(["18+", "Hours not checked yet"]);
    expect(r.items[0]!.source).toBe("Plansy checks");
  });

  it("falls back to the contracts routes when the feed route is missing, and asks only once", async () => {
    const { src, fake } = source({ feeds: false });
    const r = await loadFeed(src, "events_tonight", {});
    expect(r.mode).toBe("basic");
    expect(r.items.every((i) => i.kind === "event")).toBe(true);
    r.items.forEach(hasProof);
    await loadFeed(src, "nearby", {});
    expect(fake.hits.filter((h) => h.includes("/feeds/")).length).toBe(1);
    // Nearby with no location measures from the city centre.
    expect(fake.hits.some((h) => h.startsWith("GET /places?near=-1.28200%2C36.80000"))).toBe(true);
  });

  it("Right Now's basic list says hours and space are not known", async () => {
    const { src } = source({ feeds: false });
    const r = await loadFeed(src, "right_now", { lat: -1.2635, lng: 36.803 });
    expect(r.items.length).toBeGreaterThan(0);
    for (const i of r.items) {
      expect(i.kind === "place" && i.noLiveInfo).toBe(true);
      expect(i.badges.map((b) => b.text)).toContain("Hours not checked yet");
    }
  });

  it("feeds with no basic version say so instead of guessing", async () => {
    const { src } = source({ feeds: false });
    expect((await loadFeed(src, "new_this_week", {})).mode).toBe("none");
    expect((await loadFeed(src, "deals", {})).mode).toBe("none");
  });

  it("passes other errors on", async () => {
    const { src } = source();
    src.hub = async () => {
      throw Object.assign(new Error("boom"), { status: 500 });
    };
    await expect(loadFeed(src, "for_you", {})).rejects.toThrow("boom");
  });
});

describe("search", () => {
  it("shows what the words were read as", async () => {
    const { src } = source();
    const name = hubFake({ now: NOW }).places[0]!.name.split(" ")[0]!;
    const r = await search(src, `${name} westlands`, {}, {});
    expect(r.mode).toBe("ranked");
    expect(r.items.length).toBeGreaterThan(0);
    expect(r.understood?.areas).toEqual(["Westlands"]);
  });

  it("sends filters and an area word in the proposed query", async () => {
    const { src, fake } = source();
    await search(src, "pizza", { kinds: ["place"], diets: ["vegetarian", "halal"], openNow: true, areas: ["Kilimani"] }, { lat: -1.3, lng: 36.79 });
    const hit = fake.hits.find((h) => h.startsWith("GET /search"))!;
    const q = new URL(`http://x${hit.slice(4)}`).searchParams;
    expect(q.get("q")).toBe("pizza Kilimani");
    expect(q.get("kinds")).toBe("place");
    expect(q.get("diets")).toBe("vegetarian,halal");
    expect(q.get("openNow")).toBe("true");
    expect(q.get("lat")).toBe("-1.3");
  });

  it("basic Events chip lists upcoming events; a place category leaves events out", async () => {
    const { src, fake } = source({ feeds: false });
    const events = await search(src, "", { kinds: ["event"] }, {});
    expect(events.items.length).toBeGreaterThan(0);
    expect(events.items.every((i) => i.kind === "event")).toBe(true);
    const word = fake.events[0]!.title.split(" ")[0]!;
    const food = await search(src, word, { categories: ["food"] }, {});
    expect(food.items.every((i) => i.kind === "place")).toBe(true);
  });

  it("basic search refuses filters it can't apply", async () => {
    const { src } = source({ feeds: false });
    expect((await search(src, "pizza", { allergenFree: ["peanut", "tree_nut"] }, {})).filtersNotApplied).toBe(true);
  });

  it("falls back to names when the search route is missing", async () => {
    const { src, fake } = source({ feeds: false });
    const place = fake.places[3]!;
    const r = await search(src, place.name.slice(0, 6), {}, {});
    expect(r.mode).toBe("basic");
    expect(r.items.some((i) => i.id === place.id)).toBe(true);
  });
});

describe("cards", () => {
  it("a contracts place card says it has not been checked and has no recorded source", () => {
    const i = fromContractPlace({ id: "a", name: "X", category: "food", subcategory: "cafe", location: { lat: 0, lng: 0 }, areaId: null, priceBand: 2, pricePerHeadMinor: null, currency: "KES", status: "open", isClaimed: false, distanceM: null }, NOW);
    expect(i.checked).toEqual({ text: "Not checked yet", stale: true });
    expect(i.source).toBe("Source not recorded");
  });
  it("reads deals, lists and Takes from feeds, and drops unknown kinds", () => {
    const deal = fromRanking({ kind: "deal", id: "d", score: 1, parts: {}, flags: ["offer", "on_today"], display: { name: "Acacia", deal_title: "Two-for-one cocktails", place_id: "p", valid_to: "2026-12-18", checked_at: NOW.toISOString(), source: "Tonightly checks" } } as never, NOW);
    expect(deal).toMatchObject({ kind: "deal", placeId: "p", title: "Two-for-one cocktails", meta: "Acacia", until: "2026-12-18" });
    expect(deal!.badges.map((b) => b.text)).toEqual(["Offer", "On today"]);
    const list = fromRanking({ kind: "list", id: "l", score: 1, parts: {}, flags: [], display: { kind: "curated", title: "Late night eats", places: 11, occasion: "late-night" } } as never, NOW);
    expect(list).toMatchObject({ kind: "list", title: "Late night eats", count: 11, source: "Picked by the Plansy team" });
    const take = fromRanking({ kind: "take", id: "t", score: 1, parts: {}, flags: [], display: { author: "Njeri", place: "Copper Bean", place_id: "p", overall: 4, text: "Lovely", verification: "v1", posted_at: NOW.toISOString() } } as never, NOW);
    expect(take).toMatchObject({ kind: "take", author: "Njeri", verified: true, placeId: "p", source: "A friend's Take" });
    const local = fromRanking({ kind: "take", id: "t2", score: 1, parts: {}, flags: [], reason: { why: "people_with_your_taste" }, display: { author: "Amina", place: "X", place_id: "p", posted_at: NOW.toISOString() } } as never, NOW);
    expect(local!.source).toBe("A trusted local's Take");
    // A deal with no place has nowhere to go.
    const orphan = fromRanking({ kind: "deal", id: "d2", score: 1, parts: {}, flags: [], display: { deal_title: "X" } } as never, NOW);
    expect(orphan).toMatchObject({ placeId: null });
    expect(fromRanking({ kind: "something_new", id: "x", score: 1, parts: {}, flags: [], display: {} } as never, NOW)).toBeNull();
  });
});

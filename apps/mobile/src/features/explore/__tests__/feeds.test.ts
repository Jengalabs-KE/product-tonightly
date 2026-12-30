import { describe, expect, it } from "vitest";
import { FEEDS } from "../../../../../../packages/ranking/src/types";
import { takeRoutes } from "../../../../../api/src/modules/takes/contract";
import { makeClient } from "@/src/shell/api";
import { makeHubCaller } from "../hub/call";
import { fromContractPlace, fromRanking, type HubItem } from "../hub/cards";
import { feedQuery, loadFeed, search, searchQuery, type HubSource } from "../hub/feeds";
import { FEED_NAMES, hubRoutes } from "../hub/routes";
import { hubFake, type Mount } from "./hubFake";

const NOW = new Date("2026-11-30T15:30:00Z");

function source(mount: Mount = {}) {
  const fake = hubFake({ mount, now: NOW });
  const session = { getAccessToken: async () => null, invalidateAccess: () => undefined, getState: () => ({ status: "signedOut" as const }), accountId: () => null };
  const deps = { deviceId: "device-abc-123", fetch: fake.fetch, baseUrl: "http://api.test" };
  const src: HubSource = { api: makeClient(() => null, { ...deps, validate: true }), hub: makeHubCaller({ ...deps, session }), now: () => NOW };
  return { src, fake };
}

describe("point marker (pex31)", () => {
  const point = { lat: -1.26, lng: 36.8 };
  it("feedQuery and searchQuery mark a device reading `device` and a picked area `area`", () => {
    expect(feedQuery({ ...point, pointFrom: "device" })).toMatchObject({ ...point, pointFrom: "device" });
    expect(feedQuery({ ...point, areaName: "Westlands", pointFrom: "area" })).toMatchObject({ ...point, pointFrom: "area" });
    expect(searchQuery("", {}, { ...point, pointFrom: "device" })).toMatchObject({ ...point, pointFrom: "device" });
    expect(searchQuery("", {}, { ...point, areaName: "Westlands", pointFrom: "area" })).toMatchObject({ ...point, pointFrom: "area" });
  });
  it("an unmarked point is sent as `device` (fail closed); no point sends no marker", () => {
    expect(feedQuery(point).pointFrom).toBe("device");
    expect(searchQuery("x", {}, point).pointFrom).toBe("device");
    expect(feedQuery({}).pointFrom).toBeUndefined();
    expect(searchQuery("x", {}, {}).pointFrom).toBeUndefined();
  });
  it("the contract accepts what the client sends", async () => {
    const { FeedQuery, SearchQuery } = await import("@tonightly/contracts");
    for (const pointFrom of ["device", "area"] as const) {
      const w = { ...point, pointFrom };
      expect(FeedQuery.safeParse(feedQuery(w)).success).toBe(true);
      expect(SearchQuery.safeParse(searchQuery("x", {}, w)).success).toBe(true);
    }
  });
});

/** B13 "done": every card shows its source and when it was checked. */
function hasProof(i: HubItem) {
  expect(i.source.length).toBeGreaterThan(0);
  expect(i.checked.text.length).toBeGreaterThan(0);
}

describe("routes not in packages/contracts yet", () => {
  it("match B30's contract", () => {
    for (const name of ["getPlaceRatings", "listPlaceTakes", "listEventTakes"] as const) {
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
    expect(r.items[1]!.badges.map((b) => b.text)).toEqual(["18+, bring ID", "Hours not checked yet"]);
    expect(r.items[0]!.source).toBe("Plansy checks");
  });

  it("reads a feed through the typed client from GET /feeds/:feed, with the page and collection in the query", async () => {
    const { src, fake } = source();
    await loadFeed(src, "collections", { lat: -1.26, lng: 36.8 }, { page: 1, pageSize: 5, collectionId: "5c0ffee0-0000-4000-8000-000000000001" });
    const hit = fake.hits.find((h) => h.startsWith("GET /feeds/collections"))!;
    const q = new URL(hit.slice(4), "http://x").searchParams;
    expect([q.get("page"), q.get("pageSize"), q.get("collectionId"), q.get("lat")]).toEqual(["1", "5", "5c0ffee0-0000-4000-8000-000000000001", "-1.26"]);
  });

  it("when the feed route is missing, every feed says none (nothing is built from places or events), and it asks only once", async () => {
    const { src, fake } = source({ feeds: false });
    for (const f of ["events_tonight", "right_now", "new_this_week", "this_weekend", "friends", "collections"] as const) {
      const r = await loadFeed(src, f, { lat: -1.26, lng: 36.8 });
      expect(r).toMatchObject({ items: [], hasMore: false, mode: "none" });
    }
    expect(fake.hits.filter((h) => h.includes("/feeds/")).length).toBe(1);
    expect(fake.hits.some((h) => h.startsWith("GET /places") || h.startsWith("GET /events"))).toBe(false);
  });

  it("the friends feed with nobody followed carries its cold start", async () => {
    const { src, fake } = source();
    fake.friends.trusted = true; // the route's own cold start comes with trusted locals' Takes
    const r = await loadFeed(src, "friends", {});
    expect(r).toMatchObject({ mode: "ranked", coldStart: "no_follows", prompt: "start_plan" });
  });

  it("follows nobody and no trusted Takes: the route sends no cold start, and the phone asks who is followed", async () => {
    const { src, fake } = source();
    const r = await loadFeed(src, "friends", {});
    expect(r.items).toEqual([]);
    expect(r.coldStart).toBe("no_follows");
    expect(fake.hits.some((h) => h.startsWith("GET /me/following"))).toBe(true);
  });

  it("follows someone but nothing is posted: no cold start; and a failed follow check is not read as nobody", async () => {
    const a = source();
    a.fake.friends.follows = true;
    a.fake.feedState.friends = "empty";
    expect((await loadFeed(a.src, "friends", {})).coldStart).toBeUndefined();
    const b = source();
    b.fake.friends.followsError = true;
    expect((await loadFeed(b.src, "friends", {})).coldStart).toBeUndefined();
  });

  it("leaves out a collection the route marks unpublished or empty", async () => {
    const { src, fake } = source();
    fake.leaks.unpublished = true;
    fake.leaks.empty = true;
    const r = await loadFeed(src, "collections", {});
    expect(r.items.map((i) => i.kind === "list" && i.title)).not.toContain("Not published yet");
    expect(r.items.map((i) => i.kind === "list" && i.title)).not.toContain("Emptied collection");
    // The four place collections and the event one (places: 0, events: 4).
    expect(r.items.length).toBe(5);
    expect(r.items.find((i) => i.kind === "list" && i.title === "Live music this week")).toMatchObject({ count: 0, events: 4 });
  });

  it("passes other errors on", async () => {
    const { src } = source();
    src.api = {
      call: async () => {
        throw Object.assign(new Error("boom"), { status: 500 });
      },
    };
    await expect(loadFeed(src, "for_you", {})).rejects.toThrow("boom");
  });

  it("a failed feed is thrown, and an outage is not mistaken for a missing route", async () => {
    const { src, fake } = source();
    fake.feedState.right_now = "error";
    await expect(loadFeed(src, "right_now", {})).rejects.toMatchObject({ status: 503 });
    fake.feedState.right_now = "ok";
    expect((await loadFeed(src, "right_now", {})).mode).toBe("ranked");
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
  it("a contracts place card says it has not been checked, and names no source when none is recorded (F8)", () => {
    const i = fromContractPlace({ id: "a", name: "X", category: "food", subcategory: "cafe", location: { lat: 0, lng: 0 }, areaId: null, priceBand: 2, pricePerHeadMinor: null, currency: "KES", status: "open", isClaimed: false, distanceM: null }, NOW);
    expect(i.checked).toEqual({ text: "Not checked yet", stale: true });
    expect(i.source).toBe("");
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

describe("the plain place list that search falls back to", () => {
  const point = { lat: -1.26, lng: 36.8 };
  const listed = async (q: string, where: Parameters<typeof search>[3]) => {
    const { src, fake } = source({ feeds: false });
    await search(src, q, { kinds: ["place"] }, where);
    const hit = fake.hits.find((h) => h.startsWith("GET /places"))!;
    const sent = new URL(hit.slice(4), "http://x").searchParams;
    return [sent.has("near"), sent.get("pointFrom")];
  };

  it.each([["places near", ""], ["words", "sushi"]])("%s: says where the point is from", async (_what, q) => {
    expect(await listed(q, { ...point, pointFrom: "device" })).toEqual([true, "device"]);
    expect(await listed(q, point)).toEqual([true, "device"]);
    expect(await listed(q, { ...point, areaName: "Westlands", pointFrom: "area" })).toEqual([true, "area"]);
  });

  it("without a point of the person's it says nothing: the city centre is nobody's place", async () => {
    expect(await listed("", {})).toEqual([true, null]);
    expect(await listed("sushi", {})).toEqual([false, null]);
  });
});

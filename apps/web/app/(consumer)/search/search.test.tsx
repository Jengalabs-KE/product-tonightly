import type { Client } from "@tonightly/contracts";
import { ActivityCardList, ActivityListQuery, SearchQuery } from "@tonightly/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// The map itself is MapLibre in the browser; here its pins are checked as data.
const mapPins = vi.hoisted(() => ({ last: [] as Array<{ id: string }> }));
vi.mock("@/src/consumer/components/ExploreMapLoader", () => ({
  ExploreMapLoader: ({ pins }: { pins: Array<{ id: string }> }) => {
    mapPins.last = pins;
    return null;
  },
}));

const { EMPTY, RIGHT_NOW_TRAVEL_MIN, filterCount, flagWords, href, isBlank, parse, splitForMap, toCard, toQuery, toThingsQuery } = await import("./model");
const { loadSearch } = await import("./load");
const { SearchView } = await import("./SearchView");
const { default: MapPage } = await import("../map/page");
const { default: SearchLoading } = await import("./loading");
type SearchState = import("./model").SearchState;

// A made-up Nairobi (no real places or people) and the same filters the ranking SQL applies.
type Row = { id: string; kind: "place" | "event"; name: string; category: string; tags: string[]; open: boolean; band: number; rating: number | null; book: boolean; travel: number; lat: number | null; lng: number | null };
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ROWS: Row[] = [
  { id: id(1), kind: "place", name: "Skyline Test Bar", category: "drinks", tags: ["rooftop", "good-cocktails"], open: true, band: 3, rating: 4.6, book: true, travel: 12, lat: -1.268, lng: 36.81 },
  { id: id(2), kind: "place", name: "Mama Test Kitchen", category: "food", tags: ["with-friends"], open: true, band: 1, rating: 4.2, book: false, travel: 8, lat: -1.29, lng: 36.79 },
  { id: id(3), kind: "place", name: "Late Test Lounge", category: "nightlife", tags: ["live-music"], open: false, band: 2, rating: null, book: true, travel: 40, lat: -1.3, lng: 36.78 },
  { id: id(4), kind: "place", name: "Garden Test Cafe", category: "food", tags: ["outdoor"], open: true, band: 2, rating: 4.8, book: true, travel: 45, lat: -1.26, lng: 36.8 },
  { id: id(5), kind: "place", name: "Rooftop Test Grill", category: "food", tags: ["rooftop"], open: false, band: 4, rating: 3.9, book: false, travel: 20, lat: -1.28, lng: 36.82 },
  { id: id(6), kind: "event", name: "Test Jazz Night", category: "nightlife", tags: ["live-music"], open: true, band: 2, rating: null, book: false, travel: 15, lat: null, lng: null },
];

function fakeApi(o: { down?: boolean } = {}) {
  const calls: Array<Record<string, unknown>> = [];
  const api: Pick<Client, "call"> = {
    call: (async (name: string, req: { query: Record<string, unknown> }) => {
      if (name !== "search") throw new Error(`unexpected route ${name}`);
      const parsed = SearchQuery.parse(req.query); // the route's own contract
      calls.push(req.query);
      if (o.down) throw new Error("unavailable");
      const words = parsed.q?.toLowerCase() ?? "";
      const rows = ROWS.filter((r) => (!words || r.name.toLowerCase().includes(words))
        && (!parsed.kinds || parsed.kinds.includes(r.kind))
        && (!parsed.categories || parsed.categories.includes(r.category))
        && (parsed.tags ?? []).every((t) => r.tags.includes(t))
        && (!parsed.openNow || r.open)
        && (parsed.maxTravelMin === undefined || r.travel <= parsed.maxTravelMin)
        && (parsed.maxPriceBand === undefined || r.band <= parsed.maxPriceBand)
        && (parsed.minRating === undefined || (r.rating ?? 0) >= parsed.minRating)
        && (!parsed.bookable || r.book));
      const checked = new Date(Date.now() - 2 * 86_400_000).toISOString();
      return {
        results: rows.map((r) => ({
          kind: r.kind, id: r.id, score: 1, relevance: null, parts: {}, flags: r.kind === "event" ? ["18+"] : [],
          display: r.kind === "place"
            ? { name: r.name, category: r.category, area: "Westlands", lat: r.lat, lng: r.lng, travel_min: r.travel, price_band: r.band, open_now: r.open, checked_at: checked, source: "Plansy checks" }
            : { title: r.name, starts_at: new Date(Date.now() + 3_600_000).toISOString(), venue: "Test Venue", area: "Westlands", checked_at: checked, organiser: "Made-up Events (fixture)" },
        })),
        understood: { text: words, areaIds: [], areas: [], categories: [], boostCategories: [], subcategories: [], tags: words.includes("rooftop") ? ["rooftop"] : [], diets: [], corrections: [] },
        hasMore: false,
        tookMs: 1,
      };
    }) as unknown as Client["call"],
  };
  return { api, calls };
}

const s = (patch: Partial<SearchState>): SearchState => ({ ...EMPTY, ...patch });
const ids = (html: string, attr: string) => [...html.matchAll(new RegExp(`${attr}="([^"]+)"`, "g"))].map((m) => m[1]!);

async function page(state: SearchState, o: { down?: boolean } = {}) {
  const { api, calls } = fakeApi(o);
  const data = await loadSearch(api, state);
  return { html: renderToStaticMarkup(<SearchView s={state} data={data} />), data, calls };
}

describe("search address and query", () => {
  it("reads the address, drops unknown chips and odd values", () => {
    const st = parse({ q: " rooftop ", now: "1", cat: "food,bogus,food", tags: "rooftop,nope", kind: "event", open: "1", price: "2", rating: "4.5", book: "true", area: "Westlands", view: "map" });
    expect(st).toMatchObject({ q: "rooftop", rightNow: true, categories: ["food"], tags: ["rooftop"], kind: "event", openNow: true, maxPriceBand: 2, minRating: 4.5, bookable: true, area: "Westlands", view: "map" });
    expect(parse({ price: "9", rating: "2", kind: "x", area: "Atlantis" })).toMatchObject({ maxPriceBand: 0, minRating: 0, kind: null, area: null });
  });

  it("the address and the state go both ways", () => {
    const st = s({ q: "jazz", rightNow: true, categories: ["food", "drinks"], tags: ["rooftop"], kind: "place", openNow: true, maxPriceBand: 2, minRating: 4, bookable: true, area: "Westlands", view: "map" });
    const back = parse(Object.fromEntries(new URL(href(st), "http://x").searchParams));
    expect(back).toEqual(st);
    expect(href(st, {}, "/map")).not.toContain("view=");
  });

  it("every query passes the route's contract, and each chip and filter adds a condition", () => {
    const st = s({ q: "x", categories: ["food", "drinks"], tags: ["rooftop", "live-music"], kind: "event", openNow: true, maxPriceBand: 2, minRating: 4.5, bookable: true, area: "Westlands" });
    const q = toQuery(st);
    expect(SearchQuery.safeParse(q).success).toBe(true);
    expect(q).toMatchObject({ city: "nairobi", categories: "food,drinks", tags: "rooftop,live-music", kinds: "event", openNow: "true", maxPriceBand: 2, minRating: 4.5, bookable: "true", radiusKm: 3 });
    expect(q.lat).toBeTypeOf("number");
  });

  it("Right Now asks for places open now within 30 minutes", () => {
    expect(toQuery(s({ rightNow: true, kind: "event" }))).toMatchObject({ kinds: "place", openNow: "true", maxTravelMin: RIGHT_NOW_TRAVEL_MIN });
  });

  it("blank and the filter count", () => {
    expect(isBlank(EMPTY)).toBe(true);
    expect(isBlank(s({ tags: ["rooftop"] }))).toBe(false);
    expect(filterCount(s({ kind: "place", openNow: true, maxPriceBand: 1, minRating: 4, bookable: true }))).toBe(5);
  });

  it("cards carry source and checked; flags are in words, unknown ones kept", () => {
    const c = toCard({ kind: "place", id: id(1), score: 1, relevance: null, parts: {}, flags: ["hours_unknown", "mystery_flag"], display: { name: "A", category: "food" } });
    // A source nobody recorded is left out, not announced (F8).
    expect(c.proof).toBe("Not checked yet");
    expect(c.flags).toEqual(["Hours not checked yet", "Mystery flag"]);
    expect([flagWords("adults_only"), flagWords("age_limit:21")]).toEqual(["18+, bring ID", "21+, bring ID"]);
    expect(flagWords("unconfirmed:diet:vegetarian")).toBe("Not confirmed vegetarian");
  });

  it("a stored source name with the working name is shown with the brand", () => {
    const c = toCard({ kind: "place", id: id(1), score: 1, relevance: null, parts: {}, flags: [], display: { name: "A", source: "Sent in by Tonightly users" } });
    expect(c.proof).toBe("Not checked yet · Sent in by Plansy users");
  });
});

describe("travel wording", () => {
  const row = (from: string) => ({ kind: "place" as const, id: id(1), score: 1, relevance: null, parts: {}, flags: [], display: { name: "A", category: "food", travel_min: 8, from } });
  it("says where travel is measured from", () => {
    expect(toCard(row("city")).meta).toContain("about 8 min from the city centre");
    expect(toCard(row("city")).meta).not.toContain("away");
    expect(toCard(row("device"), new Date(), "Westlands").meta).toContain("about 8 min from Westlands");
  });
});

describe("search page on GET /search", () => {
  it("chips and filters narrow results", async () => {
    const all = await page(s({ q: "test" }));
    const food = await page(s({ q: "test", categories: ["food"] }));
    const rooftop = await page(s({ q: "test", categories: ["food"], tags: ["rooftop"] }));
    const open = await page(s({ q: "test", categories: ["food"], openNow: true }));
    const filtered = await page(s({ q: "test", kind: "place", bookable: true, minRating: 4.5 }));
    const n = (h: string) => ids(h, "data-result").length;
    expect(n(all.html)).toBe(6);
    expect(n(food.html)).toBe(3);
    expect(n(rooftop.html)).toBe(1);
    expect(n(open.html)).toBe(2);
    expect(ids(filtered.html, "data-result").sort()).toEqual([id(1), id(4)]);
    expect(food.calls[0]).toMatchObject({ categories: "food" });
    expect(rooftop.calls[0]).toMatchObject({ categories: "food", tags: "rooftop" });
  });

  it("Right Now narrows to open places nearby and says how far that is known", async () => {
    const r = await page(s({ rightNow: true }));
    expect(ids(r.html, "data-result").sort()).toEqual([id(1), id(2)]);
    expect(r.html).toContain('data-testid="right-now-note"');
    expect(r.html).toContain("Open now where we hold the hours, near the city centre. Call ahead for big groups.");
    expect(r.calls[0]).toMatchObject({ kinds: "place", openNow: "true", maxTravelMin: 30 });
  });

  it("selected chips link to the search without them, and other chips add to it", async () => {
    const r = await page(s({ q: "test", categories: ["food"] }));
    expect(r.html).toContain('href="/search?q=test"');
    expect(r.html).toContain('href="/search?q=test&amp;cat=food%2Cdrinks"');
    expect(r.html).toContain('href="/search?q=test&amp;cat=food&amp;tags=rooftop"');
  });

  it("the map shows the same results as the list", async () => {
    const list = await page(s({ q: "test" }));
    const map = await page(s({ q: "test", view: "map" }));
    const listIds = ids(list.html, "data-result").sort();
    const pinIds = ids(map.html, "data-pin");
    const offMap = ids(map.html, "data-result");
    expect([...pinIds, ...offMap].sort()).toEqual(listIds);
    expect(mapPins.last.map((p) => p.id)).toEqual(pinIds);
    expect(offMap).toEqual([id(6)]);
    expect(map.html).toContain("Not on the map");
  });

  it("the map follows chips too: narrowed list, narrowed pins", async () => {
    const map = await page(s({ q: "test", categories: ["food"], view: "map" }));
    expect(ids(map.html, "data-pin").sort()).toEqual([id(2), id(4), id(5)]);
  });

  it("/map with no address shows Right Now on the map", async () => {
    // The page calls the real client; point it at the fake for this render.
    vi.resetModules();
    const { api, calls } = fakeApi();
    vi.doMock("@/src/consumer/lib/server-api", () => ({ serverApi: () => api }));
    const { default: Map2 } = await import("../map/page");
    const html = renderToStaticMarkup(await Map2({ searchParams: Promise.resolve({}) }));
    expect(calls[0]).toMatchObject({ openNow: "true", kinds: "place" });
    expect(html).toContain('data-testid="results-map"');
    vi.doUnmock("@/src/consumer/lib/server-api");
    expect(MapPage).toBeTypeOf("function");
  });

  it("blank state: no call, an invitation", async () => {
    const r = await page(EMPTY);
    expect(r.calls).toHaveLength(0);
    expect(r.html).toContain("What are you after?");
  });

  it("empty state: nothing matches, offers to clear", async () => {
    const r = await page(s({ q: "nothing like this" }));
    expect(r.html).toContain('data-testid="search-empty"');
    expect(r.html).toContain("Clear all");
  });

  it("error state: the route is down, the page says so and offers to try again", async () => {
    const r = await page(s({ q: "test" }), { down: true });
    expect(r.data.status).toBe("failed");
    expect(r.html).toContain('data-testid="search-error"');
    expect(r.html).toContain("Try again");
  });

  it("loading state", () => {
    expect(renderToStaticMarkup(<SearchLoading />)).toContain('aria-busy="true"');
  });

  it("shows what the words were read as and every card's proof line", async () => {
    const r = await page(s({ q: "rooftop" }));
    expect(r.html).toContain("Read as: Rooftop");
    expect(r.html).toContain("Plansy checks");
  });

  it("filters form keeps the rest of the search in hidden fields", async () => {
    const r = await page(s({ q: "test", categories: ["food"], tags: ["rooftop"], openNow: true }));
    expect(r.html).toContain('<input type="hidden" name="cat" value="food"/>');
    expect(r.html).toContain('<input type="hidden" name="tags" value="rooftop"/>');
    // The tags are behind the same button, so it counts them too: open now and rooftop.
    expect(r.html).toContain('aria-label="Filters (2)"');
  });

  it("splitForMap keeps every result", () => {
    const { pinned, offMap } = splitForMap([{ lat: 1, lng: 1 }, { lat: null, lng: null }]);
    expect(pinned.length + offMap.length).toBe(2);
  });
});

describe("things to do in search", () => {
  const thing = ActivityCardList.parse({
    activities: [{ id: id(20), title: "Test Forest Walk", kind: "outdoors", kindName: "Outdoors", areaName: "Gigiri", placeName: null, priceMinMinor: null, priceMaxMinor: null, currency: null, checkedAt: null }],
  });
  function both(o: { thingsDown?: boolean } = {}) {
    const places = fakeApi();
    const asked: Array<Record<string, unknown>> = [];
    const api: Pick<Client, "call"> = {
      call: (async (name: string, req: { query: Record<string, unknown> }) => {
        if (name !== "listActivities") return places.api.call("search", req as never);
        ActivityListQuery.parse(req.query);
        asked.push(req.query);
        if (o.thingsDown) throw new Error("unavailable");
        return thing;
      }) as unknown as Client["call"],
    };
    return { api, asked, places: places.calls };
  }
  const show = async (state: SearchState, o: { thingsDown?: boolean } = {}) => {
    const f = both(o);
    const data = await loadSearch(f.api, state);
    return { ...f, html: renderToStaticMarkup(<SearchView s={state} data={data} />) };
  };

  it("reads the thing filters only when showing things to do, and keeps them in the address", () => {
    const raw = { kind: "activity", do: "outdoors,bogus", free: "1", head: "1000", group: "4", kids: "1", age: "6", setting: "outdoor", book: "1", cat: "food", tags: "rooftop", open: "1", rating: "4", price: "2", now: "1" };
    const st = parse(raw);
    expect(st).toMatchObject({ kind: "activity", thingKinds: ["outdoors"], free: true, maxHead: 1000, group: 4, kids: true, age: 6, setting: "outdoor", bookable: true, categories: [], tags: [], openNow: false, minRating: 0, maxPriceBand: 0, rightNow: false });
    expect(parse(Object.fromEntries(new URL(href(st), "http://x").searchParams))).toEqual(st);
    expect(parse({ ...raw, kind: "place" })).toMatchObject({ thingKinds: [], free: false, maxHead: 0, group: 0, kids: false, age: null, setting: null });
    expect(filterCount(st)).toBe(8);
  });

  it("every filter goes to the list route and passes its contract", () => {
    const q = toThingsQuery(s({ kind: "activity", q: "walk", thingKinds: ["outdoors", "wildlife"], free: true, maxHead: 1000, group: 4, kids: true, age: 0, setting: "indoor", bookable: true, area: "Westlands" }))!;
    expect(ActivityListQuery.safeParse(q).success).toBe(true);
    expect(q).toMatchObject({ q: "walk", categories: "outdoors,wildlife", free: "true", maxPriceMinor: 100_000, groupSize: 4, kids: "true", minAge: 0, setting: "indoor", bookable: "true", radiusKm: 3 });
  });

  it("asks for things beside places and events only when every condition applies to them", () => {
    expect(toThingsQuery(s({ q: "walk", area: "Westlands" }))).toMatchObject({ q: "walk", radiusKm: 3 });
    for (const patch of [{ categories: ["food"] }, { tags: ["rooftop"] }, { openNow: true }, { rightNow: true }, { maxPriceBand: 1 }, { minRating: 4 }, { bookable: true }, { kind: "place" as const }, { q: "" }]) {
      expect(toThingsQuery(s({ q: "walk", ...patch }))).toBeNull();
    }
  });

  it("Things to do shows only things, linked to their pages", async () => {
    const r = await show(s({ kind: "activity" }));
    expect(r.places).toHaveLength(0);
    expect(ids(r.html, "data-result")).toEqual([id(20)]);
    expect(r.html).toContain(`href="/activities/${id(20)}"`);
    expect(r.html).toContain("Price not stated");
    expect(r.html).toContain('data-testid="chips-things"');
    expect(r.html).not.toContain('data-testid="chips-tags"');
  });

  it("words find things under their own heading, even when nothing else matches", async () => {
    const r = await show(s({ q: "nothing like this" }));
    expect(r.html).toContain('data-testid="things-results"');
    expect(ids(r.html, "data-result")).toEqual([id(20)]);
    expect(r.html).not.toContain('data-testid="search-empty"');
  });

  it("a failed things call keeps places and events; alone, it says search failed", async () => {
    const mixed = await show(s({ q: "test" }), { thingsDown: true });
    expect(ids(mixed.html, "data-result")).toHaveLength(6);
    const only = await show(s({ kind: "activity" }), { thingsDown: true });
    expect(only.html).toContain('data-testid="search-error"');
  });
});

describe("the map when nothing is open", () => {
  // Late at night: the search answers every "open now" call with nothing, and everything else as usual.
  async function map(address: Record<string, string>) {
    vi.resetModules();
    const { api } = fakeApi();
    const late: Pick<Client, "call"> = {
      call: (async (name: string, req: { query: Record<string, unknown> }) => {
        const r = (await api.call(name as "search", req as never)) as { results: unknown[] };
        return req.query.openNow ? { ...r, results: [] } : r;
      }) as unknown as Client["call"],
    };
    vi.doMock("@/src/consumer/lib/server-api", () => ({ serverApi: () => late }));
    const { default: Map2 } = await import("../map/page");
    const html = renderToStaticMarkup(await Map2({ searchParams: Promise.resolve(address) }));
    vi.doUnmock("@/src/consumer/lib/server-api");
    return html;
  }
  const linkTo = (html: string, words: string) => html.match(new RegExp(`<a[^>]*href="([^"]+)"[^>]*>(?:<[^>]+>)*${words}<`))?.[1]?.replace(/&amp;/g, "&");
  const follow = (to: string) => map(Object.fromEntries(new URL(to, "http://x").searchParams));

  it("still shows the map, says nothing is open and offers every place", async () => {
    for (const address of [{}, { now: "1" }] as Array<Record<string, string>>) {
      const html = await map(address);
      expect(html).toContain('data-testid="results-map"');
      expect(html).toContain("Nothing we know is open right now");
      expect(html).not.toContain("Try fewer chips");
      const all = await follow(linkTo(html, "See all places")!);
      expect(ids(all, "data-pin")).toContain(id(1));
      expect(ids(all, "data-pin")).toContain(id(3));
    }
  });

  it("Clear all leads to every place, not back to the same empty page", async () => {
    const html = await map({ now: "1", cat: "food" });
    expect(html).toContain('data-testid="search-empty"');
    const all = await follow(linkTo(html, "Clear all")!);
    expect(ids(all, "data-pin")).toContain(id(1));
  });

  it("tapping the lit Right Now chip turns it off", async () => {
    const html = await map({});
    const off = await follow(linkTo(html, "Right Now")!);
    expect(off).not.toContain('data-testid="right-now-note"');
    expect(ids(off, "data-pin")).toContain(id(3));
  });
});

describe("events on the map", () => {
  it("pins an event that has a spot, as an event", () => {
    const card = toCard({ kind: "event", id: id(30), score: 1, relevance: null, parts: {}, flags: [], display: { title: "Test Quiz", venue: "Test Venue", lat: -1.2641, lng: 36.8032 } } as never);
    const html = renderToStaticMarkup(<SearchView s={s({ kind: "event", view: "map" })} data={{ status: "ready", cards: [card], things: [], hasMore: false, understood: [], wordsNotMatched: false }} base="/map" />);
    expect(ids(html, "data-pin")).toEqual([id(30)]);
    expect(html).not.toContain('data-testid="off-map"');
    expect(mapPins.last).toMatchObject([{ id: id(30), kind: "event", lat: -1.2641, lng: 36.8032 }]);
  });
});

describe("a place's check date on a card (screen claim U30)", () => {
  const at = new Date("2026-12-10T12:00:00Z");
  const proof = (display: Record<string, unknown>) => toCard({ kind: "place", id: id(1), score: 1, relevance: null, parts: {}, flags: [], display: { name: "A", ...display } }, at).proof;
  it("says Checked only for a real check, and dates an import as an import", () => {
    expect(proof({ checked_at: "2026-12-10T10:00:00Z", verified_at: "2026-12-10T10:00:00Z" })).toMatch(/^Checked /);
    expect(proof({ checked_at: "2026-12-03T10:00:00Z" })).toContain("Not checked yet, seen in a source 3 Dec");
    expect(proof({})).toContain("Not checked yet");
  });
});

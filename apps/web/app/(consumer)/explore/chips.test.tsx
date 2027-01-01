// pt26: the Explore quick chips on the web. Open now, distance, price, rating and the vibe tags: each
// narrows the search on the server, together they mean all of them, they show as selected, clear in one
// tap and survive a reload through the address. Made-up places only, no real venue or person.
import { SearchQuery } from "@tonightly/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { chipFields, chipQuery, fromRanked, NO_CHIPS, parseChips, toggled } from "./chips";

vi.mock("@/src/consumer/components/ExploreMapLoader", () => ({ ExploreMapLoader: () => <div data-testid="map" /> }));

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const api = vi.hoisted(() => ({ calls: [] as Array<{ name: string; query: Record<string, unknown> }>, results: [] as unknown[], down: false }));
const ROW = (n: number, name: string, category = "food") => ({
  kind: "place", id: id(n), score: 0.9, relevance: null, parts: {}, flags: [],
  display: { name, category, lat: -1.27, lng: 36.81, distance_km: 1.2, price_per_head_minor: 150000, currency: "KES", status: "open", is_claimed: false },
});
vi.mock("@/src/consumer/lib/server-api", async (original) => {
  const real = await original<typeof import("@/src/consumer/lib/server-api")>();
  return {
    ...real,
    serverApi: () => ({
      call: async (name: string, req: { query: Record<string, unknown> }) => {
        api.calls.push({ name, query: req.query });
        if (api.down) throw new Error("unavailable");
        if (name === "search") return { results: api.results, understood: {}, hasMore: false, tookMs: 1 };
        if (name === "searchPlaces") return { places: [] };
        if (name === "getTrending") return { kind: "event", cityId: id(0), items: [] };
        throw new Error(`unexpected route ${name}`);
      },
    }),
  };
});

const { PlacesExplore, placesMetadata } = await import("./places-explore");
async function page(raw: Record<string, string>) {
  api.calls.length = 0;
  return renderToStaticMarkup(await PlacesExplore({ raw }));
}
const searchCall = () => api.calls.find((c) => c.name === "search");

beforeEach(() => {
  api.results = [ROW(1, "Test Chill Grill")];
  api.down = false;
});

describe("chips in the address", () => {
  it("reads each chip, keeps known vibes in the list's order, and writes them back the same", () => {
    const c = parseChips({ open: "1", near: "1", price: "1", rated: "1", vibe: "quick-bite,romantic,chill" });
    expect(c).toEqual({ open: true, near: true, price: true, rated: true, vibes: ["chill", "quick-bite"] });
    expect(chipFields(c)).toEqual({ open: "1", near: "1", price: "1", rated: "1", vibe: "chill,quick-bite" });
    // A reload reads the same chips back.
    expect(parseChips(chipFields(c) as Record<string, string>)).toEqual(c);
    expect(parseChips({})).toEqual(NO_CHIPS);
  });

  it("one tap turns a chip on or off", () => {
    expect(toggled(NO_CHIPS, "open").open).toBe(true);
    expect(toggled(toggled(NO_CHIPS, "open"), "open").open).toBe(false);
    expect(toggled(toggled(NO_CHIPS, { vibe: "with-friends" }), { vibe: "chill" }).vibes).toEqual(["chill", "with-friends"]);
    expect(toggled({ ...NO_CHIPS, vibes: ["chill"] }, { vibe: "chill" }).vibes).toEqual([]);
  });
});

describe("the search a chip asks for", () => {
  const base = { centre: { lat: -1.2864, lng: 36.8172 }, areaPicked: false, city: "nairobi" };

  it("each chip adds its own filter, and the API accepts it", () => {
    const one = (k: "open" | "near" | "price" | "rated") => chipQuery({ ...base, chips: { ...NO_CHIPS, [k]: true } });
    expect(one("open")).toMatchObject({ openNow: "true" });
    expect(one("near")).toMatchObject({ radiusKm: 2 });
    expect(one("price")).toMatchObject({ maxPriceMinor: 250_000 });
    expect(one("rated")).toMatchObject({ minRating: 4 });
    expect(chipQuery({ ...base, chips: { ...NO_CHIPS, vibes: ["chill"] } })).toMatchObject({ vibes: "chill" });
    for (const k of ["open", "near", "price", "rated"] as const) expect(SearchQuery.safeParse(one(k)).success).toBe(true);
  });

  it("two or more chips go in one search, so they mean all of them", () => {
    const q = chipQuery({ ...base, chips: { open: true, near: true, price: true, rated: true, vibes: ["chill", "good-for-dates"] } });
    expect(q).toMatchObject({ openNow: "true", radiusKm: 2, maxPriceMinor: 250_000, minRating: 4, vibes: "chill,good-for-dates", kinds: "place" });
    expect(SearchQuery.parse(q)).toMatchObject({ openNow: true, radiusKm: 2, vibes: ["chill", "good-for-dates"] });
  });

  it("asks for going-out places only unless a kind is picked, from the area's centre, never the person's position", () => {
    const q = chipQuery({ ...base, chips: { ...NO_CHIPS, open: true } });
    // The going-out rule is the server's (goingOut), never a list sent as categories: a typed
    // "nightlife" still narrows to nightlife.
    expect(q.categories).toBeUndefined();
    expect(q.goingOut).toBe("true");
    expect(SearchQuery.parse(q).goingOut).toBe(true);
    expect(q.pointFrom).toBe("area");
    const picked = chipQuery({ ...base, category: "drinks", chips: { ...NO_CHIPS, open: true } });
    expect(picked.categories).toBe("drinks");
    expect(picked.goingOut).toBeUndefined();
    expect(chipQuery({ ...base, areaPicked: true, chips: { ...NO_CHIPS, open: true } }).radiusKm).toBe(3);
  });

  it("reads a search row as a place tile, dropping rows it can't place", () => {
    expect(fromRanked(ROW(1, "Test Chill Grill") as never)).toMatchObject({ id: id(1), name: "Test Chill Grill", distanceM: 1200, pricePerHeadMinor: 150000 });
    expect(fromRanked({ ...ROW(2, "x"), display: { name: "No point" } } as never)).toBeNull();
    expect(fromRanked({ ...ROW(3, "x"), kind: "event" } as never)).toBeNull();
  });
});

describe("/explore with chips", () => {
  it("with no chip, asks GET /places as before and shows every chip unselected", async () => {
    const html = await page({});
    expect(api.calls.map((c) => c.name)).not.toContain("search");
    expect(html).toContain('data-testid="quick-chips"');
    expect(html).not.toMatch(/data-selected="true" href="[^"]*">(Open now|Within 2 km of the centre|Under KSh 2,500|Rated 4\+|Date night|Chill|With friends|Quick bite)</);
    expect(html).not.toContain("Clear filter");
  });

  it("a chip on asks the server to filter, shows as selected and keeps the other chips in its links", async () => {
    const html = await page({ open: "1", vibe: "chill", area: "Westlands" });
    expect(searchCall()?.query).toMatchObject({ openNow: "true", vibes: "chill", radiusKm: 3, kinds: "place" });
    expect(api.calls.map((c) => c.name)).not.toContain("searchPlaces");
    expect(html).toMatch(/data-selected="true" href="[^"]*">(?:<span class="tn-icon.*?<\/span>)?Open now</);
    expect(html).toMatch(/data-selected="true" href="[^"]*">Chill</);
    expect(html).not.toMatch(/data-selected="true" href="[^"]*">Rated 4\+</);
    expect(html).toContain("1 place matches, best first");
    // Tapping Rated 4+ keeps open and chill on (and the area).
    expect(html).toContain('href="/explore?area=Westlands&amp;open=1&amp;rated=1&amp;vibe=chill"');
    // Tapping Chill again turns it off.
    expect(html).toContain('href="/explore?area=Westlands&amp;open=1">Chill<');
    expect(html).toContain("Test Chill Grill");
    expect(html).not.toContain("Trending now");
  });

  it("clears every chip in one tap, keeping the kind, area and words", async () => {
    const html = await page({ q: "grill", category: "food", near: "1", price: "1", vibe: "chill,quick-bite" });
    expect(html).toContain('href="/explore?q=grill&amp;category=food">');
    expect(html).toContain("Clear filters");
    // The search box carries the chips, so a new search keeps them.
    expect(html).toContain('<input type="hidden" name="vibe" value="chill,quick-bite"/>');
  });

  it("no match shows an empty state with a one-tap clear", async () => {
    api.results = [];
    const html = await page({ rated: "1", vibe: "good-for-dates" });
    expect(html).toContain('data-testid="chips-empty"');
    expect(html).toContain("Nothing matches all of that.");
    expect(html).toMatch(/<a[^>]*href="\/explore"[^>]*>.*Clear filters/);
  });

  it("says so when the listings are down", async () => {
    api.down = true;
    expect(await page({ open: "1" })).toContain("We couldn&#x27;t load the places");
  });

  it("a page with chips is not indexed", () => {
    expect(placesMetadata({ open: "1" }).robots).toEqual({ index: false, follow: true });
    expect(placesMetadata({}).robots).toBeUndefined();
  });
});

describe("going-out places only", () => {
  it("browsing with no kind picked asks the server to leave everyday places out; the page filters nothing", async () => {
    api.results = [ROW(1, "Test Chill Grill")];
    const html = await page({ open: "1" });
    expect(html).toContain("Test Chill Grill");
    expect(searchCall()?.query).toMatchObject({ goingOut: "true" });
    expect(searchCall()?.query.categories).toBeUndefined();
  });

  it("a kind the person picked is sent as the category, with no goingOut", async () => {
    api.results = [ROW(1, "Test Chill Grill")];
    await page({ open: "1", category: "drinks" });
    expect(searchCall()?.query).toMatchObject({ categories: "drinks" });
    expect(searchCall()?.query.goingOut).toBeUndefined();
  });
});

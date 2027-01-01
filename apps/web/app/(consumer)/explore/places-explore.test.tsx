// With the Explore setting unset, /explore is the page it was before the new Explore: the place search.
// The saved markup under __snapshots__ was written from that page as it stood on main (761daea1), before the
// setting check went in, with this same faked API. The saved markup was rewritten for two changes made on
// purpose: the added "Everyday" chip, and the quick chip row (open now, distance, price, rating, vibes)
// under the search box; and for the repair of the page after the design review (two rows of controls, twelve cards at
// a time, no empty blocks). So a pass here means a visitor sees no other change. Chip tests: chips.test.tsx.
import { ApiCallError } from "@tonightly/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { prerender } from "react-dom/static";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The made-up screens show only where the server says it is local, a test or staging (madeUpAllowed).
process.env.TONIGHTLY_ENV = "test";

// The map itself is MapLibre in the browser; here its pins are written into the markup as data.
vi.mock("@/src/consumer/components/ExploreMapLoader", () => ({
  ExploreMapLoader: ({ pins, centre }: { pins: unknown[]; centre: unknown }) => <div data-testid="map" data-pins={JSON.stringify(pins)} data-centre={JSON.stringify(centre)} />,
}));

const api = vi.hoisted(() => ({
  calls: [] as Array<{ name: string; query: Record<string, unknown> }>,
  down: false,
  none: false,
  // Trending now: "off" = the API does not serve the route yet (the section shows nothing).
  trending: "items" as "off" | "empty" | "items",
}));
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
// Made-up places: no real venue, person or contact.
const PLACES = [
  { id: id(1), name: "Skyline Test Bar", category: "drinks", subcategory: "rooftop-bar", location: { lat: -1.268, lng: 36.81 }, areaId: null, priceBand: 3, pricePerHeadMinor: null, currency: null, status: "open", isClaimed: true, distanceM: 420 },
  { id: id(2), name: "Mama Test Kitchen", category: "food", subcategory: null, location: { lat: -1.29, lng: 36.79 }, areaId: null, priceBand: null, pricePerHeadMinor: 180000, currency: "KES", status: "unverified", isClaimed: false, distanceM: 2300 },
  { id: id(3), name: "Shut Test Lounge", category: "nightlife", subcategory: "club", location: { lat: -1.3, lng: 36.78 }, areaId: null, priceBand: 2, pricePerHeadMinor: null, currency: null, status: "closed_permanently", isClaimed: false, distanceM: null },
  { id: id(4), name: "Soon Test Cafe", category: "food", subcategory: "cafe", location: { lat: -1.26, lng: 36.8 }, areaId: null, priceBand: 1, pricePerHeadMinor: null, currency: null, status: "opening_soon", isClaimed: false, distanceM: 900 },
];
// Made-up trending items (one event, one place), as GET /trending returns them.
const TRENDING = {
  event: [{
    kind: "event", rank: 1, isNew: true, reasons: [{ signal: "rsvp", count: 12 }],
    place: null,
    event: { id: id(91), title: "Test Night One", category: "events", startsAt: "2026-12-04T18:00:00Z", endsAt: "2026-12-04T23:00:00Z", placeId: null, venueText: "Test Hall", priceFromMinor: 100000, currency: "KES", status: "scheduled", label: "found", lastChecked: "2026-12-04T10:00:00Z" },
  }],
  place: [{ kind: "place", rank: 1, isNew: false, reasons: [{ signal: "save", count: 5 }], place: PLACES[0], event: null }],
};
vi.mock("@/src/consumer/lib/server-api", async (original) => {
  const real = await original<typeof import("@/src/consumer/lib/server-api")>();
  return {
    ...real,
    serverApi: () => ({
      call: async (name: string, req: { query: Record<string, unknown> }) => {
        api.calls.push({ name, query: req.query });
        if (name === "getTrending") {
          if (api.trending === "off") throw new ApiCallError(404, "not_found", "No such endpoint.");
          const kind = req.query.kind as "event" | "place";
          return { kind, cityId: id(0), items: api.trending === "empty" ? [] : TRENDING[kind] };
        }
        if (name === "listActivities") return { activities: [] };
        if (name !== "searchPlaces") throw new Error(`unexpected route ${name}`);
        if (api.down) throw new Error("unavailable");
        const category = req.query.category as string | undefined;
        return { places: api.none ? [] : PLACES.filter((p) => !category || p.category === category) };
      },
    }),
  };
});

const { default: ExplorePage, generateMetadata } = await import("./page");

async function page(sp: Record<string, string>) {
  api.calls.length = 0;
  return renderToStaticMarkup(await ExplorePage({ searchParams: Promise.resolve(sp) }));
}
// renderToStaticMarkup cannot wait for a Suspense boundary, so a page with Trending now saves the section's
// loading state. This helper waits for everything, as the real server does, to check what the section shows.
async function resolved(sp: Record<string, string>) {
  api.calls.length = 0;
  const { prelude } = await prerender(await ExplorePage({ searchParams: Promise.resolve(sp) }));
  return await new Response(prelude).text();
}
const saved = (name: string) => `./__snapshots__/explore-before-${name}.html`;

beforeEach(() => {
  delete process.env.TONIGHTLY_EXPLORE;
  api.down = false;
  api.none = false;
  api.trending = "items";
});

describe("/explore with the setting unset renders what it rendered before", () => {
  it("the list", async () => {
    await expect(await page({})).toMatchFileSnapshot(saved("list"));
    expect(api.calls.filter((c) => c.name === "searchPlaces")).toEqual([{ name: "searchPlaces", query: { q: undefined, category: undefined, near: "-1.2864,36.8172", radiusM: 12_000, limit: 48 } }]);
  });

  it("never sends goingOut to GET /places: the server leaves everyday places out unless category is other", async () => {
    const sent = () => api.calls.filter((c) => c.name === "searchPlaces").at(-1)?.query;
    await page({});
    expect(sent()).not.toHaveProperty("goingOut");
    await page({ category: "food" });
    expect(sent()).toMatchObject({ category: "food" });
    expect(sent()).not.toHaveProperty("goingOut");
    await page({ category: "other" });
    expect(sent()).toMatchObject({ category: "other" });
    expect(sent()).not.toHaveProperty("goingOut");
    await page({ q: "test" });
    expect(sent()).toMatchObject({ q: "test" });
    expect(sent()).not.toHaveProperty("goingOut");
  });

  it("is drawn with no v2 root (.p2) anywhere", async () => {
    const addresses: Array<Record<string, string>> = [{}, { q: "test" }, { view: "map" }];
    for (const sp of addresses) {
      const html = await page(sp);
      expect(html).not.toMatch(/class="[^"]*\bp2\b/);
      expect(html).not.toContain("xpl-");
    }
  });

  it("a kind and an area", async () => {
    await expect(await page({ category: "food", area: "Westlands" })).toMatchFileSnapshot(saved("food-westlands"));
    expect(api.calls[0]?.query).toMatchObject({ category: "food", radiusM: 3000 });
  });

  it("the map", async () => {
    await expect(await page({ view: "map" })).toMatchFileSnapshot(saved("map"));
  });

  it("a search by name", async () => {
    await expect(await page({ q: "test" })).toMatchFileSnapshot(saved("search"));
  });

  it("nothing found, and the listings down", async () => {
    api.none = true;
    await expect(await page({ category: "wellness" })).toMatchFileSnapshot(saved("empty"));
    api.none = false;
    api.down = true;
    await expect(await page({})).toMatchFileSnapshot(saved("down"));
  });

  it("the new Explore's address fields change nothing", async () => {
    await expect(await page({ when: "tonight", kinds: "outdoors", date: "2026-12-05" })).toMatchFileSnapshot(saved("list"));
  });

  it("any value but the one that turns the new Explore on keeps this page", async () => {
    for (const value of ["", "1", "true", "on", "FIXTURES", "fixtures "]) {
      process.env.TONIGHTLY_EXPLORE = value;
      await expect(await page({})).toMatchFileSnapshot(saved("list"));
    }
  });

  it("a filtered, searched or map page does not ask for Trending now", async () => {
    const filtered: Array<Record<string, string>> = [{ category: "food" }, { area: "Westlands" }, { q: "test" }, { view: "map" }];
    for (const sp of filtered) {
      const html = await page(sp);
      expect(html).not.toContain("Trending now");
      expect(api.calls.map((c) => c.name)).toEqual(["searchPlaces"]);
    }
  });
});

describe("/explore, the Everyday filter", () => {
  const chip = (html: string) => html.match(/<a[^>]*href="\/explore\?category=other"[^>]*>.*?<\/a>/)?.[0] ?? "";

  it("is offered and off by default: the search asks for no category", async () => {
    const html = await page({});
    expect(chip(html)).toContain("Everyday");
    expect(chip(html)).not.toMatch(/aria-current|data-selected/);
    expect(api.calls.find((c) => c.name === "searchPlaces")?.query.category).toBeUndefined();
  });

  it("picked, it asks for everyday places and is not indexed", async () => {
    await page({ category: "other" });
    expect(api.calls[0]?.query).toMatchObject({ category: "other" });
    expect(await generateMetadata({ searchParams: Promise.resolve({ category: "other" }) })).toMatchObject({
      title: "Everyday, Nairobi",
      robots: { index: false, follow: true },
    });
  });
});

describe("/explore, the unfiltered list, shows Trending now", () => {
  it("events first, asking for the launch city", async () => {
    const html = await resolved({});
    expect(html).toContain('data-testid="trending-now"');
    expect(html).toContain("Test Night One");
    expect(html).toContain("#1 · New · 12 going");
    expect(api.calls.map((c) => c.name).sort()).toEqual(["getTrending", "listActivities", "searchPlaces"]);
    expect(api.calls.find((c) => c.name === "getTrending")?.query).toMatchObject({ city: "nairobi", kind: "event" });
  });

  it("?trend=place shows the Places tab", async () => {
    const html = await resolved({ trend: "place" });
    expect(html).toContain("Skyline Test Bar");
    expect(html).toMatch(/<a[^>]*aria-current="page"[^>]*>Places<\/a>/);
    expect(api.calls.find((c) => c.name === "getTrending")?.query).toMatchObject({ kind: "place" });
  });

  it("a cold start and an API without the route show nothing", async () => {
    api.trending = "empty";
    expect(await resolved({})).not.toContain("Trending now");
    api.trending = "off";
    expect(await resolved({})).not.toContain("Trending now");
  });
});

describe("/explore metadata", () => {
  it("the page's title and canonical are as before", async () => {
    expect(await generateMetadata({ searchParams: Promise.resolve({}) })).toEqual({
      title: "Explore Nairobi",
      description: "Every place in Nairobi, each with its source. Search by name, kind of place and area.",
      alternates: { canonical: "/explore" },
      robots: undefined,
    });
    expect(await generateMetadata({ searchParams: Promise.resolve({ category: "food", area: "Westlands", view: "map" }) })).toEqual({
      title: "Food in Westlands, Nairobi",
      description: "Food in Westlands, Nairobi, each with its source. Search by name, kind of place and area.",
      alternates: { canonical: "/explore?category=food&area=Westlands" },
      robots: { index: false, follow: true },
    });
  });

  it("with trend set the page is noindex, and the title and canonical stay", async () => {
    expect(await generateMetadata({ searchParams: Promise.resolve({ trend: "place" }) })).toEqual({
      title: "Explore Nairobi",
      description: "Every place in Nairobi, each with its source. Search by name, kind of place and area.",
      alternates: { canonical: "/explore" },
      robots: { index: false, follow: true },
    });
  });
});

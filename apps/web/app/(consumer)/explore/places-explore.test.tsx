// With the Explore setting unset, /explore is the page it was before the new Explore: the place search.
// The saved markup under __snapshots__ was written from that page as it stood on main (761daea1), before the
// setting check went in, with this same faked API. So a pass here means a visitor sees no change.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The map itself is MapLibre in the browser; here its pins are written into the markup as data.
vi.mock("@/src/consumer/components/ExploreMapLoader", () => ({
  ExploreMapLoader: ({ pins, centre }: { pins: unknown[]; centre: unknown }) => <div data-testid="map" data-pins={JSON.stringify(pins)} data-centre={JSON.stringify(centre)} />,
}));

const api = vi.hoisted(() => ({ calls: [] as Array<{ name: string; query: Record<string, unknown> }>, down: false, none: false }));
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
// Made-up places: no real venue, person or contact.
const PLACES = [
  { id: id(1), name: "Skyline Test Bar", category: "drinks", subcategory: "rooftop-bar", location: { lat: -1.268, lng: 36.81 }, areaId: null, priceBand: 3, pricePerHeadMinor: null, currency: null, status: "open", isClaimed: true, distanceM: 420 },
  { id: id(2), name: "Mama Test Kitchen", category: "food", subcategory: null, location: { lat: -1.29, lng: 36.79 }, areaId: null, priceBand: null, pricePerHeadMinor: 180000, currency: "KES", status: "unverified", isClaimed: false, distanceM: 2300 },
  { id: id(3), name: "Shut Test Lounge", category: "nightlife", subcategory: "club", location: { lat: -1.3, lng: 36.78 }, areaId: null, priceBand: 2, pricePerHeadMinor: null, currency: null, status: "closed_permanently", isClaimed: false, distanceM: null },
  { id: id(4), name: "Soon Test Cafe", category: "food", subcategory: "cafe", location: { lat: -1.26, lng: 36.8 }, areaId: null, priceBand: 1, pricePerHeadMinor: null, currency: null, status: "opening_soon", isClaimed: false, distanceM: 900 },
];
vi.mock("@/src/consumer/lib/server-api", async (original) => {
  const real = await original<typeof import("@/src/consumer/lib/server-api")>();
  return {
    ...real,
    serverApi: () => ({
      call: async (name: string, req: { query: Record<string, unknown> }) => {
        api.calls.push({ name, query: req.query });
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
const saved = (name: string) => `./__snapshots__/explore-before-${name}.html`;

beforeEach(() => {
  delete process.env.TONIGHTLY_EXPLORE;
  api.down = false;
  api.none = false;
});

describe("/explore with the setting unset renders what it rendered before", () => {
  it("the list", async () => {
    await expect(await page({})).toMatchFileSnapshot(saved("list"));
    expect(api.calls).toEqual([{ name: "searchPlaces", query: { q: undefined, category: undefined, near: "-1.2864,36.8172", radiusM: 12_000, limit: 48 } }]);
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
});

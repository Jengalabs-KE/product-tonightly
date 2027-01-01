// F9: Explore starts with its places: two rows of controls, twelve cards at a time, nothing empty above them.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/src/consumer/components/ExploreMapLoader", () => ({ ExploreMapLoader: () => null }));
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
// Made-up places, as many as one call gives.
const PLACES = Array.from({ length: 48 }, (_, i) => ({ id: id(i + 1), name: `Test Place ${i + 1}`, category: "food", subcategory: null, location: { lat: -1.28, lng: 36.81 }, areaId: null, priceBand: null, pricePerHeadMinor: null, currency: null, status: i === 0 ? "unverified" : "open", isClaimed: true, distanceM: null }));
vi.mock("@/src/consumer/lib/server-api", async (original) => ({
  ...(await original<typeof import("@/src/consumer/lib/server-api")>()),
  serverApi: () => ({ call: async (name: string) => (name === "searchPlaces" ? { places: PLACES } : name === "getTrending" ? { kind: "event", cityId: id(0), items: [] } : { activities: [] }) }),
}));
const { PlacesExplore, shownOf } = await import("./places-explore");
const page = async (raw: Record<string, string> = {}) => renderToStaticMarkup(await PlacesExplore({ raw }));
const tiles = (html: string) => new Set(html.match(/href="\/places\/[^"]+/g)).size;

describe("Explore's first screen (F9)", () => {
  it("has the search field and one row of kinds, and the rest behind Filters", async () => {
    const html = await page();
    const list = html.indexOf("Results</h2>");
    // Rows of chips over the list and outside the two menus.
    const over = html.slice(0, list).replace(/<details.*?<\/details>/gs, "");
    expect(over.match(/class="tn-chips/g)).toHaveLength(1);
    expect(over).toContain("Open now");
    expect(over).not.toContain("Trending");
    expect(over).not.toContain("Bars and nightlife have their own filters");
    for (const kept of ["Rated 4+", "Chill", "Westlands"]) expect(html).toContain(kept);
  });

  it("no button here is filled: the page has no main action to compete with the places", async () => {
    expect(await page()).not.toMatch(/class="tn-btn(?: tn-btn-(?:sm|md|full))*"/);
  });

  it("draws twelve places, then twelve more in place, and at the end says how to see others", async () => {
    const first = await page();
    expect(tiles(first)).toBe(12);
    expect(first).toContain('href="/explore?n=24"');
    expect(first).toContain("Show more");
    const last = await page({ n: "48" });
    expect(tiles(last)).toBe(48);
    expect(last).not.toContain("Show more");
    expect(last).toContain("These are the first 48. Pick an area or a kind of place to see others.");
  });

  it("offers only what is not picked yet as the way to others", async () => {
    const last = async (raw: Record<string, string>) => (await page({ n: "48", ...raw })).match(/These are the first 48\.[^<]*/)?.[0];
    expect(await last({ category: "food" })).toBe("These are the first 48. Pick an area to see others.");
    expect(await last({ area: "Westlands" })).toBe("These are the first 48. Pick a kind of place to see others.");
    expect(await last({ category: "food", area: "Westlands" })).toBe("These are the first 48. Pick another area or kind of place to see others.");
  });

  it("says how many of them are drawn", async () => {
    expect(await page()).toContain('role="status">12 of 48+ places shown');
    expect(await page({ n: "48" })).toContain('role="status">48 of 48+ places shown');
  });

  it("reads the number in whole steps, whatever the address says", () => {
    expect(["", "x", "-5", "12", "13", "24", "9999"].map((n) => shownOf(n))).toEqual([12, 12, 12, 12, 24, 24, 48]);
  });

  it("another pick starts again at the first twelve", async () => {
    expect(await page({ n: "36" })).toContain('href="/explore?category=food"');
  });

  it("the map holds every place, as a list too, with a warning where there is one", async () => {
    const html = await page({ view: "map" });
    expect(html.match(/data-pin="/g)).toHaveLength(48);
    expect(html.match(/Unconfirmed/g)).toHaveLength(1);
  });
});

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OCCASIONS } from "../src/consumer/lib/collections";
import CollectionPage from "../app/(consumer)/collections/[id]/page";
import HomePage from "../app/(consumer)/page";
import { ASK_EXAMPLES } from "../src/consumer/lib/ask";

/**
 * The home page's collection tiles and the page each one opens, with and without published
 * collections. The API is faked; apps/api/test/contract/collections-feed.test.ts and
 * collections-web.test.ts run the same calls against a real database.
 */
(globalThis as { React?: unknown }).React = React;
vi.mock("../src/consumer/plan/MyPlansStrip", () => ({ MyPlansStrip: () => null }));
vi.mock("../src/consumer/components/AskForm", () => ({ AskForm: () => null }));

const LIST = "11111111-1111-4111-8111-111111111111";
const EVENTS_LIST = "22222222-2222-4222-8222-222222222222";
const PLACE = "33333333-3333-4333-8333-333333333333";
const GIG = "44444444-4444-4444-8444-444444444444";

const row = (kind: string, id: string, display: object) => ({ kind, id, score: 1, parts: {}, flags: [], display, relevance: null, reason: {}, mix: {} });
const placeRow = row("place", PLACE, { name: "Fixture Roof", category: "drinks", status: "open", area: "Westlands" });
const gigRow = row("event", GIG, { title: "Fixture Jazz Night", category: "nightlife", status: "scheduled", label: "found", venue: "Fixture Hall", starts_at: "2027-01-08T17:00:00Z" });

const world = {
  published: [] as unknown[],
  inCollection: {} as Record<string, unknown[]>,
  search: (_q: URLSearchParams): unknown[] => [],
  business: [] as unknown[],
  down: false,
};
const calls: URL[] = [];

beforeEach(() => {
  world.published = [];
  world.inCollection = {};
  world.search = () => [];
  world.business = [];
  world.down = false;
  calls.length = 0;
  vi.stubGlobal("fetch", async (input: string | URL) => {
    const url = new URL(String(input));
    calls.push(url);
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    if (world.down) return new Response(JSON.stringify({ error: { code: "internal", message: "down" } }), { status: 500, headers: { "content-type": "application/json" } });
    const understood = { text: "", areaIds: [], areas: [], categories: [], boostCategories: [], subcategories: [], tags: [], diets: [], corrections: [] };
    const feed = (name: string, items: unknown[]) => json({ feed: name, items, page: 0, hasMore: false, tookMs: 1 });
    if (url.pathname.endsWith("/feeds/collections")) {
      const id = url.searchParams.get("collectionId");
      return feed("collections", id ? (world.inCollection[id] ?? []) : world.published);
    }
    if (url.pathname.endsWith("/feeds/business_this_month")) return feed("business_this_month", world.business);
    if (url.pathname.endsWith("/search")) return json({ results: world.search(url.searchParams), understood, hasMore: false, tookMs: 1 });
    if (url.pathname.endsWith("/events")) return json({ events: [], nextCursor: null });
    if (url.pathname.endsWith("/places")) return json({ places: [], nextCursor: null });
    return new Response("{}", { status: 404 });
  });
});
afterEach(() => vi.unstubAllGlobals());

const home = async () => renderToStaticMarkup(await HomePage());
const open = async (id: string) => renderToStaticMarkup(await CollectionPage({ params: Promise.resolve({ id }) }));

it("the examples for Tilly on the first page carry a number, never their words", async () => {
  const to = [...(await home()).matchAll(/href="(\/ask\?[^"]*)"/g)].map((m) => m[1]);
  expect(to).toEqual(ASK_EXAMPLES.map((_, i) => `/ask?eg=${i}`));
});
const tiles = (html: string) => [...html.matchAll(/<a[^>]*class="c-collection"[^>]*>.*?<span class="c-collection-label">([^<]+)<\/span>/gs)].map((m) => m[1]);
const hrefs = (html: string) => [...html.matchAll(/<a[^>]*href="(\/collections\/[^"]+)"/g)].map((m) => m[1]!);

const publish = () => {
  world.published = [
    row("list", LIST, { title: "After-work drinks", kind: "curated", places: 1 }),
    row("list", EVENTS_LIST, { title: "Live music this week", kind: "curated", places: 0, events: 1 }),
  ];
  world.inCollection = { [LIST]: [placeRow], [EVENTS_LIST]: [gigRow] };
};

describe("home, with published collections", () => {
  it("shows those collections, each opening its own page, and none of the built-in tiles", async () => {
    publish();
    const html = await home();
    expect(tiles(html)).toEqual(["After-work drinks", "Live music this week"]);
    expect(hrefs(html)).toEqual([`/collections/${LIST}`, `/collections/${EVENTS_LIST}`]);
    expect(html).not.toContain("/ask?q=rooftop");
  });

  it("a collection of places opens and lists them under its title", async () => {
    publish();
    const html = await open(LIST);
    expect(html).toContain(">After-work drinks</h1>");
    expect(html).toContain("Fixture Roof");
    expect(html).toContain(`href="/places/${PLACE}/fixture-roof"`);
    expect(html).toContain("Westlands");
  });

  it("a collection of events opens and lists them with their venue", async () => {
    publish();
    const html = await open(EVENTS_LIST);
    expect(html).toContain(">Live music this week</h1>");
    expect(html).toContain("Fixture Jazz Night");
    expect(html).toContain("Fixture Hall");
    expect(html).toContain(`href="/events/${GIG}/fixture-jazz-night"`);
  });
});

describe("home, with nothing published", () => {
  it("shows only the occasions that have something in them, and each opens on its own title", async () => {
    world.search = (q) => (q.get("tags") === "rooftop" ? [placeRow] : q.get("kinds") === "event" ? [gigRow] : []);
    const html = await home();
    expect(tiles(html)).toEqual(["Live music", "Rooftops"]);
    for (const href of hrefs(html)) {
      const page = await open(href.split("/").pop()!);
      expect(page).not.toContain("isn&#x27;t available");
      expect(page).toMatch(/Fixture (Roof|Jazz Night)/);
    }
    expect(await open("rooftops")).toContain(">Rooftops</h1>");
    expect(await open("rooftops")).not.toContain("Fixture Jazz Night");
  });

  it("shows all six when all six have something", async () => {
    world.search = () => [placeRow];
    world.business = [gigRow];
    expect(tiles(await home())).toEqual(OCCASIONS.map((o) => o.title));
  });

  it("leaves the whole section out when none has anything", async () => {
    const html = await home();
    expect(tiles(html)).toEqual([]);
    expect(html).not.toContain("Collections for every occasion");
  });

  it("asks with filters only, never free words, so an answer cannot be about something else", async () => {
    await home();
    const searches = calls.filter((u) => u.pathname.endsWith("/search"));
    expect(searches.length).toBeGreaterThan(0);
    expect(searches.every((u) => !u.searchParams.has("q") && (u.searchParams.has("tags") || u.searchParams.has("subcategories")))).toBe(true);
  });
});

describe("a collection that cannot be shown", () => {
  const KIND = "This collection isn&#x27;t available right now";

  it("unknown, unpublished or emptied says so kindly, with a way on", async () => {
    publish();
    expect(await open("55555555-5555-4555-8555-555555555555")).toContain(KIND);
    world.inCollection[LIST] = [];
    const emptied = await open(LIST);
    expect(emptied).toContain(KIND);
    expect(emptied).toContain('href="/explore"');
    world.published = [];
    expect(await open(EVENTS_LIST)).toContain(KIND);
  });

  it("a made-up address, or an occasion with nothing in it, says the same", async () => {
    expect(await open("not-a-collection")).toContain(KIND);
    expect(await open("rooftops")).toContain(KIND);
  });

  it("when the listings cannot be reached it says that, not that the collection is gone", async () => {
    world.down = true;
    for (const id of [LIST, "rooftops"]) {
      const html = await open(id);
      expect(html).toContain("We can&#x27;t reach our listings");
      expect(html).not.toContain(KIND);
    }
    expect(tiles(await home())).toEqual([]);
  });
});

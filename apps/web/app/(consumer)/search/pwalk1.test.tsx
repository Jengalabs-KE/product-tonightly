// pwalk1 m1 to m5: the search page's small findings. Every row below is made up.
import type { Client } from "@tonightly/contracts";
import { SearchQuery } from "@tonightly/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/src/consumer/components/ExploreMapLoader", () => ({ ExploreMapLoader: () => null }));

const { EMPTY, MAX_PAGE, href, parse, toCard, toQuery } = await import("./model");
const { loadSearch } = await import("./load");
const { SearchView } = await import("./SearchView");
type SearchState = import("./model").SearchState;
type Loaded = import("./SearchView").Loaded;

const s = (patch: Partial<SearchState>): SearchState => ({ ...EMPTY, ...patch });
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const eventRow = (from: number | null, n = 1) =>
  ({ kind: "event", id: id(n), score: 1, relevance: null, parts: {}, flags: [], display: { title: "Test Night", price_from_minor: from, currency: "KES" } }) as never;
const cards = (n: number) => Array.from({ length: n }, (_, i) => toCard(eventRow(null, i + 1)));
const ready = (patch: Partial<Extract<Loaded, { status: "ready" }>> = {}): Loaded =>
  ({ status: "ready", cards: cards(1), things: [], hasMore: false, understood: [], wordsNotMatched: false, ...patch });
const draw = (state: SearchState, data: Loaded, base: "/search" | "/map" = "/search") => renderToStaticMarkup(<SearchView s={state} data={data} base={base} />);
const linkTo = (html: string, words: string) => html.match(new RegExp(`<a[^>]*href="([^"]+)"[^>]*>${words}<`))?.[1]?.replace(/&amp;/g, "&");

function fakeApi() {
  const calls: Array<{ name: string; query: Record<string, unknown> }> = [];
  const api: Pick<Client, "call"> = {
    call: (async (name: string, req: { query: Record<string, unknown> }) => {
      calls.push({ name, query: req.query });
      if (name === "listActivities") return { activities: [] };
      SearchQuery.parse(req.query);
      return { results: [eventRow(null)], understood: { text: "", areaIds: [], areas: [], categories: [], boostCategories: [], subcategories: [], tags: [], diets: [], corrections: [] }, hasMore: false, tookMs: 1 };
    }) as unknown as Client["call"],
  };
  return { api, calls };
}

describe("words the search cannot read (m1)", () => {
  for (const q of ["🍕", "!!!", "مطعم"]) {
    it(`"${q}" alone finds nothing, and the whole city is not listed`, async () => {
      const { api, calls } = fakeApi();
      const data = await loadSearch(api, s({ q }));
      expect(calls).toEqual([]);
      const html = draw(s({ q }), data);
      expect(html).toContain('data-testid="search-empty"');
      expect(html).not.toContain("result<");
    });
  }

  it("with a chip on, the chip's results show and say the words were not matched; words it can read are sent", async () => {
    const { api, calls } = fakeApi();
    const state = s({ q: "🍕", categories: ["food"] });
    const html = draw(state, await loadSearch(api, state));
    expect(calls.map((c) => c.name)).toEqual(["search"]);
    expect(calls[0]!.query.q).toBeUndefined();
    expect(html).toContain("Your words didn&#x27;t match any place or event");
    for (const q of ["café", "Open 24"]) {
      const plain = fakeApi();
      await loadSearch(plain.api, s({ q }));
      expect(plain.calls.find((c) => c.name === "search")!.query.q).toBe(q);
    }
  });
});

describe("a very long word (m2)", () => {
  it("may break anywhere in the heading", () => {
    expect(draw(s({ q: "x".repeat(120) }), ready())).toMatch(/<h1 style="overflow-wrap:anywhere"/);
  });
});

describe("a free event (m3)", () => {
  it("says Free entry, not From KSh 0", () => {
    expect(toCard(eventRow(0)).meta).toContain("Free entry");
    expect(toCard(eventRow(0)).meta).not.toContain("KSh 0");
    expect(toCard(eventRow(150_000)).meta).toContain("From KSh 1,500");
    expect(toCard(eventRow(null)).meta).not.toContain("Free");
  });
});

describe("more than one screenful (m4)", () => {
  it("reads the page from the address, keeps it in range and asks for the rows after", () => {
    expect(parse({ page: "3" }).page).toBe(3);
    expect(parse({ page: "99" }).page).toBe(MAX_PAGE);
    for (const page of ["0", "-1", "2.5", "x"]) expect(parse({ page }).page).toBe(1);
    expect(href(s({ q: "a", page: 2 }))).toBe("/search?q=a&page=2");
    expect(toQuery(s({ q: "a" })).offset).toBeUndefined();
    expect(toQuery(s({ q: "a", page: 2 })).offset).toBe(48);
    // The last screenful is still one the route accepts.
    expect(() => SearchQuery.parse(toQuery(s({ q: "a", page: MAX_PAGE })))).not.toThrow();
  });

  it("offers the next and the earlier results, on the list and on the map", () => {
    const first = draw(s({ kind: "event" }), ready({ cards: cards(48), hasMore: true }));
    expect(first).toContain("48+ results");
    expect(linkTo(first, "Show more results")).toBe("/search?kind=event&page=2");
    expect(first).not.toContain("Show earlier results");
    const second = draw(s({ kind: "event", page: 2, view: "map" }), ready({ cards: cards(3) }), "/map");
    expect(second).toContain("Results 49 to 51");
    expect(linkTo(second, "Show earlier results")).toBe("/map?kind=event");
    expect(second).not.toContain("Show more results");
    // A chip starts again at the first screenful.
    const hrefs = [...draw(s({ kind: "event", page: 3 }), ready()).matchAll(/href="(\/search\?[^"]+)"/g)].map((m) => m[1]!);
    const chips = hrefs.filter((h) => h.includes("area=") || h.includes("cat="));
    expect(chips.length).toBeGreaterThan(5);
    expect(chips.filter((h) => h.includes("page="))).toEqual([]);
  });

  it("past the end of the list it leads back, and does not say nothing matches", () => {
    const html = draw(s({ kind: "event", page: 4 }), ready({ cards: [] }));
    expect(html).toContain("There are no more results.");
    expect(linkTo(html, "Back to the first results")).toBe("/search?kind=event");
    expect(html).not.toContain('data-testid="search-empty"');
  });

  it("things to do are asked for with the first screenful only", async () => {
    const { api, calls } = fakeApi();
    await loadSearch(api, s({ q: "walk", page: 2 }));
    expect(calls.map((c) => c.name)).toEqual(["search"]);
  });
});

describe("how a count and a price are written (m5)", () => {
  it("says 1 result, and 2 results", () => {
    expect(draw(s({ q: "a" }), ready())).toContain(">1 result<");
    expect(draw(s({ q: "a" }), ready({ cards: cards(2) }))).toContain(">2 results<");
  });

  it("writes the price filter as KSh, like the rest of the site", () => {
    const html = draw(s({ kind: "activity" }), ready({ cards: [] }));
    expect(html).toContain(">KSh 500<");
    expect(html).not.toContain("KES ");
  });
});

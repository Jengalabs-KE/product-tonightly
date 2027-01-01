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
    expect(draw(s({ q: "x".repeat(120) }), ready())).toMatch(/<h1 [^>]*style="overflow-wrap:anywhere"/);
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
    expect(second).toContain("Page 2: 3 results");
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

describe("screenfuls the server has shortened (round 1, major 1)", () => {
  // The server takes 48 rows and may drop some after, so only its `hasMore` says whether it has more.
  const picked: Array<[string, Record<string, string>]> = [
    ["an area", { kind: "event", area: "Westlands" }],
    ["a chip", { cat: "food" }],
    ["the bookable filter", { book: "1" }],
  ];
  const screen = async (raw: Record<string, string>, page: number, rows: number, hasMore: boolean) => {
    const state = parse({ ...raw, page: String(page) });
    const api: Pick<Client, "call"> = {
      call: (async (name: string, req: { query: Record<string, unknown> }) => {
        if (name === "listActivities") return { activities: [] };
        SearchQuery.parse(req.query);
        return { results: Array.from({ length: rows }, (_, i) => eventRow(null, i + 1)), understood: undefined, hasMore, tookMs: 1 };
      }) as unknown as Client["call"],
    };
    const html = draw(state, await loadSearch(api, state));
    const count = html.match(/data-testid="search-count" role="status"><p[^>]*>([^<]*)</)?.[1];
    const link = (words: string) => linkTo(html, words);
    return { html, count, more: link("Show more results"), earlier: link("Show earlier results"), at: (n: number) => href(state, { page: n }) };
  };
  const OVER = "There are no more results.";

  for (const [name, raw] of picked) {
    it(`with ${name}: a full one, a short one, an empty one with more behind, the last and one past the end`, async () => {
      const full = await screen(raw, 1, 48, true);
      expect(full.count).toBe("48+ results");
      expect(full.more).toBe(full.at(2));

      const short = await screen(raw, 2, 39, true);
      expect(short.count).toBe("Page 2: 39 results");
      expect(short.more).toBe(short.at(3));
      expect(short.earlier).toBe(short.at(1));

      for (const page of [1, 3]) {
        const empty = await screen(raw, page, 0, true);
        expect(empty.count).toBe(`Page ${page}: nothing to show`);
        expect(empty.html).toContain("Nothing to show on this page. There may be more on the next one.");
        expect(empty.more).toBe(empty.at(page + 1));
        expect(empty.earlier).toBe(page > 1 ? empty.at(page - 1) : undefined);
        expect(empty.html).not.toContain(OVER);
        expect(empty.html).not.toContain('data-testid="search-empty"');
      }

      const last = await screen(raw, 4, 1, false);
      expect(last.count).toBe("Page 4: 1 result");
      expect(last.more).toBeUndefined();
      expect(last.earlier).toBe(last.at(3));
      expect(last.html).not.toContain(OVER);

      const past = await screen(raw, 5, 0, false);
      expect(past.html).toContain(OVER);
      expect(past.more).toBeUndefined();
      expect(past.earlier).toBeUndefined();

      for (const x of [full, short, last]) expect(x.html).not.toMatch(/Results \d+ to|There are more results|There may be more|goes no further/);
    });

    it(`with ${name}: the last page the server can be asked for does not say the list is over`, async () => {
      for (const rows of [48, 12, 0]) {
        const cut = await screen(raw, MAX_PAGE, rows, true);
        expect(cut.html).toContain("The list goes no further than this page. Narrow your search to see if there is more.");
        expect(cut.html).not.toContain(OVER);
        expect(cut.html).not.toContain("There are more results");
        expect(cut.html).not.toContain("There may be more on the next one");
        expect(cut.more).toBeUndefined();
        expect(cut.earlier).toBe(cut.at(MAX_PAGE - 1));
      }
      expect((await screen(raw, MAX_PAGE, 12, false)).html).not.toContain("goes no further");
    });
  }
});

describe("the later pages' small findings (round 1)", () => {
  it("has only one screenful of things to do, whatever the address says (minor 1)", () => {
    const state = parse({ kind: "activity", page: "2" });
    expect(state.page).toBe(1);
    expect(href(state)).toBe("/search?kind=activity");
    expect(parse({ kind: "event", page: "2" }).page).toBe(2);
  });

  it("makes the two links as tall as the other controls (minor 2)", () => {
    const html = draw(s({ kind: "event", page: 2 }), ready({ hasMore: true }));
    for (const words of ["Show earlier results", "Show more results"])
      expect(html).toMatch(new RegExp(`<a[^>]*style="[^"]*min-height:44px[^"]*"[^>]*>${words}<`));
  });

  it("has one status line for the count, so a later page is told once (minor 3)", () => {
    const html = draw(s({ kind: "event", page: 2 }), ready({ hasMore: true }));
    expect(html.match(/role="status"/g)).toHaveLength(1);
    expect(html).toContain('data-testid="search-count" role="status"');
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

// The stand-in answers as the server does: with a filter only places have it leaves events out and
// skips the earlier rows itself; asked for places and events together, the server then skips again.
describe("a filter only places have (round 2, major A)", () => {
  const TOTAL = 151;
  const places = Array.from({ length: TOTAL }, (_, i) =>
    ({ kind: "place", id: id(i + 1), score: 1, relevance: null, parts: {}, flags: [], display: { name: `Test Place ${i + 1}` } }) as never);
  const server: Pick<Client, "call"> = {
    call: (async (name: string, req: { query: Record<string, unknown> }) => {
      if (name === "listActivities") return { activities: [] };
      const q = SearchQuery.parse(req.query);
      const skip = q.offset ?? 0;
      const limit = q.limit ?? 20;
      let rows = places.slice(skip, skip + limit + 1);
      if (String(req.query.kinds ?? "place,event") !== "place") rows = rows.slice(skip, skip + limit + 1);
      return { results: rows.slice(0, limit), understood: undefined, hasMore: rows.length > limit, tookMs: 1 };
    }) as unknown as Client["call"],
  };
  const filters: Array<[string, Record<string, string>]> = [
    ["can book", { book: "1" }],
    ["a price", { price: "2" }],
    ["a rating", { rating: "4" }],
    ["a tag", { tags: "outdoor" }],
  ];

  for (const [name, raw] of filters) {
    it(`with ${name}: every place once, and the end said only at the end`, async () => {
      const seen: string[] = [];
      let next: string | undefined = `/search?${new URLSearchParams(raw)}`;
      for (let page = 1; next && page <= MAX_PAGE; page++) {
        const state = parse(Object.fromEntries(new URL(next, "http://site.test").searchParams));
        const html = draw(state, await loadSearch(server, state));
        seen.push(...[...html.matchAll(/data-result="([^"]+)"/g)].map((m) => m[1]!));
        next = linkTo(html, "Show more results");
        expect(html).not.toContain("There are no more results.");
        if (next) expect(seen.length).toBe(page * 48);
      }
      expect(next).toBeUndefined();
      expect(seen).toHaveLength(TOTAL);
      expect(new Set(seen).size).toBe(TOTAL);
    });
  }
});

describe("things to do cut at 48 (round 2, minor D)", () => {
  const thing = (n: number) =>
    ({ id: id(1000 + n), title: "Test Walk", kindName: "Outdoors", placeName: null, areaName: null, priceMinMinor: null, priceMaxMinor: null, currency: null, checkedAt: null, location: null });
  const counted = async (raw: Record<string, string>, things: number, rows: number, hasMore?: boolean) => {
    const state = parse(raw);
    const api: Pick<Client, "call"> = {
      call: (async (name: string) =>
        name === "listActivities"
          ? { activities: Array.from({ length: things }, (_, i) => thing(i)), hasMore }
          : { results: Array.from({ length: rows }, (_, i) => eventRow(null, i + 1)), understood: undefined, hasMore: false, tookMs: 1 }) as unknown as Client["call"],
    };
    return draw(state, await loadSearch(api, state)).match(/data-testid="search-count" role="status"><p[^>]*>([^<]*)</)?.[1];
  };

  it("does not give a cut sum as a whole number, beside places and events or alone", async () => {
    expect(await counted({ q: "walk" }, 48, 15)).toBe("63+ results");
    expect(await counted({ q: "walk" }, 47, 15)).toBe("62 results");
    expect(await counted({ kind: "activity" }, 48, 0)).toBe("48+ results");
    expect(await counted({ kind: "activity" }, 47, 0)).toBe("47 results");
  });

  it("goes by what the server says, when it says it: a row in a hidden area is left out after the cut", async () => {
    expect(await counted({ q: "walk" }, 47, 15, true)).toBe("62+ results");
    expect(await counted({ q: "walk" }, 48, 15, false)).toBe("63 results");
    expect(await counted({ kind: "activity" }, 47, 0, true)).toBe("47+ results");
    expect(await counted({ kind: "activity" }, 48, 0, false)).toBe("48 results");
  });
});

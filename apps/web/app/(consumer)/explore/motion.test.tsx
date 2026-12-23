// Premium feel, web Today, Ask, Explore and place pages (design/MOTION.md): M4-07, M5-10, M6-11 and M9-10.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { loadU1, scenarioOf } from "../_lib/u1/load";
import MapLoading from "../map/loading";
import SearchLoading from "../search/loading";
import { SearchView, type Loaded } from "../search/SearchView";
import { parse } from "../search/model";
import { TrendWhyView } from "../trending/TrendWhyView";
import { TrendingView } from "../trending/TrendingView";
import { EventPageView, EventsView } from "../u1/EventsDataView";
import { PlacePageView, PlacePhotosView } from "../u1/PlaceDataView";

const NOW = new Date("2026-12-11T15:00:00Z");
const file = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const css = file("./motion.css");
const data = () => loadU1(scenarioOf("ok"), NOW);

/** Every link in the markup, as its opening tag and everything inside it. */
const links = (html: string) => [...html.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/g)].map((m) => m[0]);
const rowsOf = (html: string) => links(html).filter((a) => /class="[^"]*\bc-rowlink\b/.test(a));

describe("M4-07: the whole row is the link, and it presses", () => {
  it("trending: rank, name and counts are all inside the link", async () => {
    const rows = rowsOf(renderToStaticMarkup(<TrendingView data={await data()} area={null} now={NOW} />));
    expect(rows.length).toBeGreaterThan(2);
    expect(rows[0]).toMatch(/href="\/trending\/u1-stage-nine"[\s\S]*>1<[\s\S]*Stage Nine Bar[\s\S]*posts this week/);
  });

  it("why it's trending: the place card is the link", async () => {
    const rows = rowsOf(renderToStaticMarkup(<TrendWhyView data={await data()} placeId="u1-stage-nine" now={NOW} />));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toContain('class="tn-card c-rowlink c-grow-to"');
    expect(rows[0]).toMatch(/Stage Nine Bar[\s\S]*Westlands/);
  });

  it("events on full data: time, name and venue are all inside the link", async () => {
    const rows = rowsOf(renderToStaticMarkup(<EventsView data={await data()} chip="next14" now={NOW} />));
    expect(rows.length).toBeGreaterThan(1);
    for (const r of rows) expect(r).toMatch(/href="\/u1\/events\/[^"]+"[\s\S]*(am|pm|Time)[\s\S]*·/);
  });

  it("event and place on full data: the venue, what's on and about rows are links", async () => {
    const d = await data();
    const event = rowsOf(renderToStaticMarkup(<EventPageView data={d} eventId="u1-sundowner" now={NOW} />));
    expect(event.join("")).toMatch(/Venue[\s\S]*Mlima|Venue[\s\S]*Sauti/);
    const place = rowsOf(renderToStaticMarkup(<PlacePageView data={d} placeId="u1-mlima" now={NOW} alert={null} />));
    expect(place.some((r) => r.includes('href="/u1/events/'))).toBe(true);
    expect(place.filter((r) => r.includes("c-rowlink-words"))).toHaveLength(2);
  });

  it("search: the whole result card is the title's link, so it presses as one", () => {
    const loaded: Loaded = {
      status: "ready", hasMore: false, understood: [], wordsNotMatched: false, things: [],
      cards: [{ kind: "place", id: "p1", title: "Made-up Cafe", href: "/places/p1", meta: "Cafe", proof: "Checked today", status: null, flags: [], lat: null, lng: null }],
    } as unknown as Loaded;
    const html = renderToStaticMarkup(<SearchView s={parse({ q: "cafe" }, "list")} data={loaded} />);
    expect(html).toMatch(/<li data-result="p1" class="tn-card" style="[^"]*position:relative[^"]*">/);
    expect(html).toMatch(/<h3[^>]*><a class="tn-stretch" href="\/places\/p1">Made-up Cafe<\/a><\/h3>/);
  });

  it("rows highlight without scaling; a choice and the Filters line scale; Reduce Motion drops the scale", () => {
    expect(css).toMatch(/a\.c-rowlink:active \{ background-color: var\(--surface-2\);/);
    expect(css).not.toMatch(/c-rowlink[^{]*:active \{[^}]*transform/);
    expect(css).toMatch(/\.c-pick:active, \.c-filters > summary:active \{ transform: scale\(0\.97\); opacity: 0\.85;/);
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{\s*\.c-pick:active, \.c-filters > summary:active \{ transform: none; \}/);
    // The save-link choices carry the class (they show only after a search in the browser).
    expect(file("../save-link/SaveLink.tsx")).toContain('className="c-panel-flat c-pick"');
  });

  it("a map pin darkens: the map owns its transform and opacity", () => {
    expect(css).toMatch(/\.c-pin:active \{ filter: brightness\(0\.8\); \}/);
    expect(file("../../../src/consumer/components/ExploreMap.tsx")).toContain('import "../../../app/(consumer)/explore/motion.css";');
  });
});

describe("M5-10: cards far down a long page are laid out only when near", () => {
  it("skips from the thirteenth card on, at one card's height", () => {
    expect(css).toMatch(/\.c-far > :nth-child\(n\+13\) \{ content-visibility: auto; contain-intrinsic-size: auto var\(--c-below, 13\.3125rem\); \}/);
    expect(css).toMatch(/\.c-far-events \{ --c-below: 15\.625rem; \}/);
    expect(css).toMatch(/\.c-far-results \{ --c-below: 4\.375rem; \}/);
  });

  it("What's on, Explore and search mark their long grid or list", () => {
    expect(file("../events/page.tsx")).toContain('className="c-grid c-far c-far-events"');
    expect(file("./places-explore.tsx")).toContain('className="c-grid c-far"');
  });

  const card = (id: string, kind = "place") => ({ kind, id, title: id, href: `/places/${id}`, meta: "", proof: "Checked today", status: null, flags: [], lat: null, lng: null });
  const search = (cards: number, over: Record<string, unknown> = {}) => {
    const loaded = {
      status: "ready", hasMore: false, understood: [], wordsNotMatched: false,
      cards: Array.from({ length: cards }, (_, i) => card(`p${i}`)), things: [card("t1", "activity")], ...over,
    } as unknown as Loaded;
    return renderToStaticMarkup(<SearchView s={parse({ q: "cafe" }, "list")} data={loaded} />);
  };

  it("search: the list is marked, and Things to do under a long list is skipped as a block", () => {
    const html = search(14);
    expect(html).toContain('class="c-list c-far c-far-results"');
    expect(html).toMatch(/data-testid="things-results" class="c-below" style="--c-below:10\.5rem"/);
  });

  it("never skips what shows without scrolling", () => {
    expect(search(3)).toContain('<section data-testid="things-results"><');
    expect(search(14, { wordsNotMatched: true })).toContain('<section data-testid="things-results"><');
  });
});

describe("M6-11: a card grows into its page's heading", () => {
  const block = css.match(/@media \(prefers-reduced-motion: no-preference\) \{\n([\s\S]*?)\n\}/)?.[1] ?? "";

  it("the heading is named only when motion is allowed, and the move takes the slow time", () => {
    expect(block).toContain(".c-grow-to { view-transition-name: plansy-card; }");
    expect(block).toContain("::view-transition-group(plansy-card) { animation-duration: var(--motion-duration-slow); }");
    expect(css).not.toMatch(/::view-transition-(old|new)/);
    expect(css.replace(block, "")).not.toContain("view-transition-name:");
  });
  it("each page a card opens has one heading to grow into", async () => {
    for (const page of ["../places/[placeId]/[[...slug]]/page.tsx", "../events/[eventId]/[[...slug]]/page.tsx", "../activities/[activityId]/page.tsx"]) {
      expect(file(page).match(/<h1 className="c-title c-grow-to"/g), page).toHaveLength(1);
      expect(file(page), page).toMatch(/import "[./]*\/explore\/motion\.css"|from "[./]*\/explore\/CardGrow"|import "[./]*\/explore\/CardGrow"/);
    }
    const u1 = await data();
    const pages = [
      renderToStaticMarkup(<PlacePageView data={u1} placeId="u1-mlima" now={NOW} alert={null} />),
      renderToStaticMarkup(<EventPageView data={u1} eventId="u1-sundowner" now={NOW} />),
      renderToStaticMarkup(<TrendWhyView data={u1} placeId="u1-mlima" now={NOW} />),
    ];
    for (const html of pages) expect(html.match(/c-grow-to/g)).toHaveLength(1);
  });
  it("every list of cards listens for the tap", () => {
    for (const list of [
      "../../../src/consumer/components/TodayRows.tsx", "../../../src/consumer/components/CollectionRows.tsx", "../events/page.tsx",
      "./places-explore.tsx", "./v3/ExploreV3.tsx", "../trending/TrendingView.tsx", "../trending/TrendWhyView.tsx",
      "../u1/EventsDataView.tsx", "../u1/PlaceDataView.tsx", "../search/SearchView.tsx", "../places/[placeId]/[[...slug]]/page.tsx",
    ]) expect(file(list), list).toContain("<CardGrow />");
  });
});

describe("M9-10: something in the shape of what is coming while it loads", () => {
  it("search waits as a box, three rows of chips and four result cards, and still says it is searching", () => {
    const html = renderToStaticMarkup(<SearchLoading />);
    expect(html).toContain('data-testid="search-loading"');
    expect(html).toContain('<p role="status" class="tn-sr">Searching…</p>');
    expect(html.match(/<li class="tn-card"/g)).toHaveLength(4);
    expect(html.match(/tn-skel/g)!.length).toBe(6 + 4 * 3);
  });
  it("the empty map box has a still drawing under it, wherever the box appears", () => {
    expect(css).toMatch(/\.c-map \{\s*background-image: url\("data:image\/svg\+xml,/);
    expect(renderToStaticMarkup(<MapLoading />)).toContain('class="c-map"');
    for (const where of ["../map/loading.tsx", "../../../src/consumer/components/ExploreMapLoader.tsx", "../../../src/consumer/components/ExploreMap.tsx"]) {
      expect(file(where), where).toMatch(/import "[^"]*explore\/motion\.css"/);
    }
  });
  it("photos fade with the state token, and a waiting one does not fade out first", () => {
    expect(css).toContain(".c-photo { transition: opacity var(--motion-duration-state) var(--motion-easing-standard); }");
    expect(css).toContain(".c-photo[data-waiting] { opacity: 0; transition: none; }");
  });
  it("every photo on these pages has a width and a height", async () => {
    const u1 = await data();
    for (const html of [
      renderToStaticMarkup(<PlacePageView data={u1} placeId="u1-mlima" now={NOW} alert={null} />),
      renderToStaticMarkup(<PlacePhotosView data={u1} placeId="u1-mlima" now={NOW} />),
    ]) {
      const photos = html.match(/<img[^>]*>/g)!;
      expect(photos.length).toBeGreaterThan(0);
      for (const p of photos) expect(p).toMatch(/width="1200" height="900"/);
    }
    const place = file("../places/[placeId]/[[...slug]]/page.tsx");
    expect(place).not.toContain("<img");
    expect(place).toMatch(/<Photo [^\n]*width=\{1200\} height=\{900\}/);
  });
});

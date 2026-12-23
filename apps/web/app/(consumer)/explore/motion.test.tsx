// Premium feel, web Today, Ask, Explore and place pages (design/MOTION.md): M4-07, M5-10, M6-11 and M9-10.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { loadU1, scenarioOf } from "../_lib/u1/load";
import { SearchView, type Loaded } from "../search/SearchView";
import { parse } from "../search/model";
import { TrendWhyView } from "../trending/TrendWhyView";
import { TrendingView } from "../trending/TrendingView";
import { EventPageView, EventsView } from "../u1/EventsDataView";
import { PlacePageView } from "../u1/PlaceDataView";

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
    expect(rows[0]).toContain('class="tn-card c-rowlink"');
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

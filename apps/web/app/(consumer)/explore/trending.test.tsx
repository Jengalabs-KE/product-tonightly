// Trending now on the web Explore page. apps/web/vitest.config.ts runs app/(consumer)/**/*.test.tsx.
import { ApiCallError, type Client } from "@tonightly/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { loadTrending, trendingNow, trendKind, trendLine, type TrendingItem } from "./trending";
import { TrendingSection } from "./TrendingSection";

const CITY = "00000000-0000-4000-8000-000000000001";
const NOW = new Date("2026-12-04T15:00:00Z");
const event = (n: number) => ({
  id: `00000000-0000-4000-8000-0000000000e${n}`, title: `Test Night ${n}`, category: "events", startsAt: "2026-12-04T18:00:00Z",
  endsAt: "2026-12-04T23:00:00Z", placeId: null, venueText: "Test Hall", priceFromMinor: 100000, currency: "KES", status: "scheduled",
  label: "found" as const, lastChecked: "2026-12-04T10:00:00Z",
});
const place = (n: number) => ({
  id: `00000000-0000-4000-8000-0000000000a${n}`, name: `Test Bar ${n}`, category: "drinks", subcategory: null, location: { lat: -1.264, lng: 36.803 },
  areaId: null, priceBand: 2, pricePerHeadMinor: 150000, currency: "KES", status: "open", isClaimed: false, distanceM: null,
});

/** A contract client that answers GET /trending only. */
function fakeApi(answer: (q: { city?: string; kind: string }) => Promise<unknown>): Client {
  return { call: (name: string, req: { query: { city?: string; kind: string } }) => {
    if (name !== "getTrending") throw new Error(`unexpected ${name}`);
    return answer(req.query);
  } } as unknown as Client;
}
const published = (kind: "event" | "place", n: number): TrendingItem[] =>
  Array.from({ length: n }, (_, i) => ({
    kind, rank: i + 1, isNew: kind === "event" && i === 0, reasons: [{ signal: "rsvp" as const, count: 12 }, { signal: "save" as const, count: 5 }],
    place: kind === "place" ? place(i + 1) : null, event: kind === "event" ? event(i + 1) : null,
  }));
const hrefFor = (k: string) => (k === "event" ? "/explore" : "/explore?trend=place");

describe("Trending now: loading the list", () => {
  it("asks for the launch city and the kind, and keeps the rank order", async () => {
    const asked: unknown[] = [];
    const api = fakeApi(async (q) => {
      asked.push(q);
      return { kind: q.kind, cityId: CITY, items: published("event", 3).reverse() };
    });
    const r = await loadTrending(api, "nairobi", "event");
    expect(asked).toEqual([{ city: "nairobi", kind: "event", limit: 12 }]);
    expect(r.state === "ready" && r.items.map((i) => i.rank)).toEqual([1, 2, 3]);
  });

  it("a cold start is an empty list, not an error", async () => {
    const r = await loadTrending(fakeApi(async () => ({ kind: "place", cityId: CITY, items: [] })), "nairobi", "place");
    expect(r).toEqual({ state: "ready", kind: "place", items: [], countedAt: null });
  });

  it("a failed call is an error; a route the API does not serve yet shows nothing", async () => {
    expect(await loadTrending(fakeApi(async () => { throw new ApiCallError(503, "unavailable", "Down"); }), "nairobi", "event")).toEqual({ state: "error", kind: "event" });
    expect(await loadTrending(fakeApi(async () => { throw new ApiCallError(404, "not_found", "No such endpoint."); }), "nairobi", "event")).toEqual({ state: "off", kind: "event" });
  });

  it("reads the kind from the address, events first", () => {
    expect(trendKind(undefined)).toBe("event");
    expect(trendKind("place")).toBe("place");
    expect(trendKind("party")).toBe("event");
  });

  it("words the rank and the top two real counts", () => {
    expect(trendLine({ rank: 1, isNew: true, reasons: [{ signal: "rsvp", count: 12 }, { signal: "save", count: 5 }, { signal: "take", count: 1 }] })).toBe("#1 · New · 12 going · 5 saves");
    expect(trendLine({ rank: 4, isNew: false, reasons: [] })).toBe("#4");
  });
});

describe("Trending now: the section", () => {
  it("says when the counts were taken and that they cover 7 days; old counts are not called now", () => {
    const html = (countedAt: string) => renderToStaticMarkup(<TrendingSection data={{ state: "ready", kind: "event", items: published("event", 1), countedAt }} hrefFor={hrefFor} now={NOW} />);
    expect(html("2026-12-04T14:00:00Z")).toContain("Counted today at 5pm, from the last 7 days.");
    expect(html("2026-12-04T14:00:00Z")).toContain(">Trending now</");
    const old = html("2026-11-20T06:00:00Z");
    expect(old).toContain("Old counts, from 20 Nov at 9am. Each covers the 7 days before.");
    expect(old).not.toContain(">Trending now</");
  });

  it("a cold start draws nothing, never an empty block or made-up items (F9)", () => {
    expect(renderToStaticMarkup(<TrendingSection data={{ state: "ready", kind: "event", items: [] }} hrefFor={hrefFor} now={NOW} />)).toBe("");
    // Somebody picked Places on the switch: they are told, and the switch stays.
    const html = renderToStaticMarkup(<TrendingSection data={{ state: "ready", kind: "place", items: [] }} hrefFor={hrefFor} now={NOW} />);
    expect(html).toContain("No places are trending yet.");
    expect(html).toContain(">Events</a>");
    expect(html).not.toContain('data-testid="trending-item"');
  });

  it("with no event trending it shows the places that are, without a switch to an empty side", async () => {
    const api = fakeApi(async (q) => ({ kind: q.kind, cityId: CITY, items: q.kind === "place" ? published("place", 2) : [] }));
    const shown = await trendingNow(api, "nairobi", undefined);
    expect(shown).toMatchObject({ only: true, data: { kind: "place" } });
    const html = renderToStaticMarkup(<TrendingSection {...shown} hrefFor={hrefFor} now={NOW} />);
    expect(html).toContain("Test Bar 1");
    expect(html).not.toContain(">Events</a>");
    expect(await trendingNow(api, "nairobi", "place")).toMatchObject({ only: false });
  });

  it("a published event shows with its counts", () => {
    const html = renderToStaticMarkup(<TrendingSection data={{ state: "ready", kind: "event", items: published("event", 2) }} hrefFor={hrefFor} now={NOW} />);
    expect(html.match(/data-testid="trending-item"/g)).toHaveLength(2);
    expect(html).toContain("Test Night 1");
    expect(html).toContain("#1 · New · 12 going · 5 saves");
  });

  it("a published place shows on the Places tab", () => {
    const html = renderToStaticMarkup(<TrendingSection data={{ state: "ready", kind: "place", items: published("place", 1) }} hrefFor={hrefFor} now={NOW} />);
    expect(html).toContain("Test Bar 1");
    expect(html).toMatch(/<a[^>]*aria-current="page"[^>]*>Places<\/a>/);
    expect(html).toMatch(/<a[^>]*href="\/explore\?trend=place"[^>]*>Places<\/a>/);
  });

  it("an error says so; an API without the route shows nothing", () => {
    expect(renderToStaticMarkup(<TrendingSection data={{ state: "error", kind: "place" }} hrefFor={hrefFor} now={NOW} />)).toContain("couldn&#x27;t load what&#x27;s trending");
    expect(renderToStaticMarkup(<TrendingSection data={{ state: "off", kind: "place" }} hrefFor={hrefFor} now={NOW} />)).toBe("");
  });
});

describe("Trending now: a newer API", () => {
  it("leaves out a signal it has no words for", () => {
    const later = { signal: "later_signal", count: 9 } as unknown as TrendingItem["reasons"][number];
    expect(trendLine({ rank: 1, isNew: false, reasons: [later, { signal: "save", count: 2 }] })).toBe("#1 · 2 saves");
  });
});

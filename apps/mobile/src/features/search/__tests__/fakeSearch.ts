/**
 * A made-up `GET /search` for tests: a small Nairobi set (no real places or people) and the same
 * filters the ranking SQL applies, so a test can see each chip and filter narrow the results.
 */
import type { ActivityCard } from "@tonightly/contracts";
import type { SearchLoader, SearchResponse, ThingsLoader } from "../SearchScreen";
import type { SearchQueryIn, ThingsQueryIn } from "../model";

type Row = {
  id: string; kind: "place" | "event"; name: string; category: string; tags: string[]; openNow: boolean; band: number; rating: number | null;
  bookable: boolean; travel: number; lat: number | null; lng: number | null;
};

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const ROWS: Row[] = [
  { id: id(1), kind: "place", name: "Skyline Test Bar", category: "drinks", tags: ["rooftop", "good-cocktails"], openNow: true, band: 3, rating: 4.6, bookable: true, travel: 12, lat: -1.268, lng: 36.81 },
  { id: id(2), kind: "place", name: "Mama Test Kitchen", category: "food", tags: ["with-friends", "big-groups"], openNow: true, band: 1, rating: 4.2, bookable: false, travel: 8, lat: -1.29, lng: 36.79 },
  { id: id(3), kind: "place", name: "Late Test Lounge", category: "nightlife", tags: ["live-music", "late-night"], openNow: false, band: 2, rating: null, bookable: true, travel: 40, lat: -1.3, lng: 36.78 },
  { id: id(4), kind: "place", name: "Garden Test Cafe", category: "food", tags: ["outdoor", "good-for-dates"], openNow: true, band: 2, rating: 4.8, bookable: true, travel: 45, lat: -1.26, lng: 36.8 },
  { id: id(5), kind: "place", name: "Rooftop Test Grill", category: "food", tags: ["rooftop"], openNow: false, band: 4, rating: 3.9, bookable: false, travel: 20, lat: -1.28, lng: 36.82 },
  { id: id(6), kind: "event", name: "Test Jazz Night", category: "nightlife", tags: ["live-music"], openNow: true, band: 2, rating: null, bookable: false, travel: 15, lat: null, lng: null },
];

const list = (v: unknown) => (typeof v === "string" && v ? v.split(",") : []);
const bool = (v: unknown) => v === "true" || v === true;

export function applyQuery(q: SearchQueryIn): Row[] {
  const words = typeof q.q === "string" ? q.q.toLowerCase() : "";
  const kinds = list(q.kinds);
  const cats = list(q.categories);
  const tags = list(q.tags);
  return ROWS.filter((r) =>
    (!words || r.name.toLowerCase().includes(words))
    && (!kinds.length || kinds.includes(r.kind))
    && (!cats.length || cats.includes(r.category))
    && tags.every((t) => r.tags.includes(t))
    && (!bool(q.openNow) || r.openNow)
    && (q.maxTravelMin === undefined || r.travel <= Number(q.maxTravelMin))
    && (q.maxPriceBand === undefined || r.band <= Number(q.maxPriceBand))
    && (q.minRating === undefined || (r.rating ?? 0) >= Number(q.minRating))
    && (!bool(q.bookable) || r.bookable));
}

export function toResponse(rows: Row[], q: SearchQueryIn): SearchResponse {
  const offset = Number(q.offset ?? 0);
  const limit = Number(q.limit ?? 20);
  const now = new Date().toISOString();
  return {
    results: rows.slice(offset, offset + limit).map((r) => ({
      kind: r.kind, id: r.id, score: 1, relevance: null, parts: {}, flags: [],
      display: r.kind === "place"
        ? { name: r.name, category: r.category, area: "Westlands", lat: r.lat, lng: r.lng, travel_min: r.travel, from: "city", price_band: r.band, open_now: r.openNow, status: "open", take_count: 0, checked_at: now, source: "Plansy checks" }
        : { title: r.name, category: r.category, starts_at: new Date(Date.now() + 3_600_000).toISOString(), venue: "Test Venue", area: "Westlands", status: "scheduled", label: "verified", checked_at: now, time_zone: "Africa/Nairobi" },
    })),
    understood: { text: typeof q.q === "string" ? q.q : "", areaIds: [], areas: [], categories: [], boostCategories: [], subcategories: [], tags: [], diets: [], corrections: [] },
    hasMore: rows.length > offset + limit,
    tookMs: 1,
  };
}

/** A loader that records each query it was asked. */
export function fakeLoader(o: { fail?: () => boolean } = {}): SearchLoader & { calls: SearchQueryIn[] } {
  const calls: SearchQueryIn[] = [];
  const fn = (async (q: SearchQueryIn) => {
    calls.push(q);
    if (o.fail?.()) throw Object.assign(new Error("Search is down for a moment."), { status: 503, code: "unavailable" });
    return toResponse(applyQuery(q), q);
  }) as SearchLoader & { calls: SearchQueryIn[] };
  fn.calls = calls;
  return fn;
}

const thing = (n: number, title: string, kind: string, price: number | null): ActivityCard => ({
  id: id(100 + n), title, kind, kindName: kind, areaName: "Westlands", placeName: null, location: null,
  priceMinMinor: price, priceMaxMinor: price, currency: "KES", checkedAt: null,
});

export const THINGS: ActivityCard[] = [thing(1, "Test pottery class", "classes_and_making", 150000), thing(2, "Test forest walk", "outdoors", 0)];

/** A made-up `GET /activities` for tests: words and kinds narrow it; it records each query. */
export function fakeThings(o: { fail?: () => boolean } = {}): ThingsLoader & { calls: ThingsQueryIn[] } {
  const calls: ThingsQueryIn[] = [];
  const fn = (async (q: ThingsQueryIn) => {
    calls.push(q);
    if (o.fail?.()) throw Object.assign(new Error("Things are down for a moment."), { status: 503, code: "unavailable" });
    const words = typeof q.q === "string" ? q.q.toLowerCase() : "";
    const kinds = list(q.categories);
    return { activities: THINGS.filter((t) => (!words || t.title.toLowerCase().includes(words)) && (!kinds.length || kinds.includes(t.kind))) };
  }) as ThingsLoader & { calls: ThingsQueryIn[] };
  fn.calls = calls;
  return fn;
}

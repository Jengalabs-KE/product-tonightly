/**
 * Loading feeds and search. B25's ranked routes first; when the API has not mounted them yet
 * (404 "No such endpoint"), a basic version built from the contracts routes (GET /places,
 * GET /events), which says so on screen. Feeds with no basic version show an honest empty state.
 */
import type { Client } from "@tonightly/contracts";
import { isMissingRoute, type HubCaller } from "./call";
import { fromContractEvent, fromContractPlace, fromRanking, withDistance, type HubItem } from "./cards";
import type { FeedName } from "./routes";
import { addDays, cityParts, cityTime, nightOf } from "./time";

/** Nairobi city centre, for the basic feeds when there is no location (packages/geo NAIROBI_CENTER). */
export const CITY_CENTRE = { lat: -1.282, lng: 36.8 };

export type Where = {
  /** Device location, only with location consent. */
  lat?: number;
  lng?: number;
  /** Set when the person picked an area instead of sharing location. */
  areaName?: string;
};

export type Mode = "ranked" | "basic" | "none";

export type FeedPage = {
  items: HubItem[];
  hasMore: boolean;
  /** ranked: B25; basic: built from GET /places or /events; none: not available yet. */
  mode: Mode;
  coldStart?: "new_user" | "no_follows";
  prompt?: string;
};

export interface HubSource {
  api: Client;
  hub: HubCaller;
  now?: () => Date;
  /** Routes found missing this session, so we don't ask again on every scroll. */
  missing?: Set<string>;
}

export type FeedOptions = { page?: number; pageSize?: number; includeWeekend?: boolean; occasion?: string; collectionId?: string; planId?: string };

/** The proposed query for GET /feeds/:feed (B25's FeedRequest, flattened). */
export function feedQuery(where: Where, o: FeedOptions = {}) {
  return {
    lat: where.lat, lng: where.lng, page: o.page ?? 0, pageSize: o.pageSize, includeWeekend: o.includeWeekend,
    occasion: o.occasion, collectionId: o.collectionId, planId: o.planId,
  };
}

/** GET /places takes `near` as "lat,lng". */
const nearText = (p: { lat: number; lng: number }) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;

const missingSet = (s: HubSource) => (s.missing ??= new Set());

export async function loadFeed(s: HubSource, feed: FeedName, where: Where, o: FeedOptions = {}): Promise<FeedPage> {
  const now = s.now?.() ?? new Date();
  if (!missingSet(s).has("getFeed")) {
    try {
      const r = await s.hub("getFeed", { params: { feed }, query: feedQuery(where, o) });
      const items = r.items.map((i) => fromRanking(i, now)).filter((x): x is HubItem => !!x);
      return { items, hasMore: r.hasMore, mode: "ranked", coldStart: r.coldStart, prompt: r.prompt };
    } catch (e) {
      if (!isMissingRoute(e)) throw e;
      missingSet(s).add("getFeed");
    }
  }
  return basicFeed(s, feed, where, o, now);
}

/** Tonight runs until 5am; from 5am it is the next night. */
export function tonightWindow(now: Date): { from: Date; to: Date } {
  const night = nightOf(now);
  return { from: new Date(now.getTime() - 3 * 3600_000), to: cityTime(addDays(night, 1), 5) };
}

/** Friday 5pm to Monday 5am of this week (or the coming one from Monday). */
export function weekendWindow(now: Date): { from: Date; to: Date } {
  const p = cityParts(now);
  const toFriday = p.dow <= 4 ? 4 - p.dow : -(p.dow - 4); // Sat → -1, Sun → -2
  const friday = addDays(p.date, toFriday);
  const from = cityTime(friday, 17);
  return { from: from.getTime() < now.getTime() ? new Date(now.getTime() - 3 * 3600_000) : from, to: cityTime(addDays(friday, 3), 5) };
}

async function basicPlaces(s: HubSource, where: Where, radiusM: number, now: Date, limit = 20): Promise<HubItem[]> {
  const near = where.lat !== undefined && where.lng !== undefined ? { lat: where.lat, lng: where.lng } : CITY_CENTRE;
  const r = await s.api.call("searchPlaces", { query: { near: nearText(near), radiusM, limit } });
  // GET /places has no status filter: places that aren't open don't belong in "near you" lists.
  const fromCentre = near === CITY_CENTRE;
  return r.places.filter((p) => p.status === "open").map((p) => {
    const item = withDistance(fromContractPlace(p, now), p.distanceM);
    return fromCentre && item.travel ? { ...item, travel: `${item.travel} from the city centre` } : item;
  });
}

async function basicEvents(s: HubSource, from: Date, to: Date, now: Date, limit = 50): Promise<HubItem[]> {
  const r = await s.api.call("listEvents", { query: { from: from.toISOString(), to: to.toISOString(), limit } });
  return r.events.filter((e) => e.status !== "cancelled").map((e) => fromContractEvent(e, now));
}

async function basicFeed(s: HubSource, feed: FeedName, where: Where, o: FeedOptions, now: Date): Promise<FeedPage> {
  // The basic feeds have one page each.
  if ((o.page ?? 0) > 0) return { items: [], hasMore: false, mode: "basic" };
  switch (feed) {
    case "events_tonight": {
      const w = o.includeWeekend ? { from: tonightWindow(now).from, to: weekendWindow(now).to } : tonightWindow(now);
      return { items: await basicEvents(s, w.from, w.to, now), hasMore: false, mode: "basic" };
    }
    case "this_weekend": {
      const w = weekendWindow(now);
      return { items: await basicEvents(s, w.from, w.to, now), hasMore: false, mode: "basic" };
    }
    case "business_this_month": {
      const items = await basicEvents(s, now, new Date(now.getTime() + 30 * 86_400_000), now, 100);
      return { items: items.filter((i) => i.kind === "event" && /business|expo|tech|conference/i.test(i.title + i.art)), hasMore: false, mode: "basic" };
    }
    case "nearby":
      return { items: await basicPlaces(s, where, 3000, now), hasMore: false, mode: "basic" };
    case "right_now": {
      // GET /places has no hours: every card says hours and space are not known (B25 rule for unknown hours).
      const items = await basicPlaces(s, where, 5000, now);
      return {
        items: items.map((i) => (i.kind === "place" ? { ...i, noLiveInfo: true, flags: [...i.flags, "hours_unknown"], badges: [...i.badges, { text: "Hours not checked yet", tone: "warning" as const, icon: "clock" as const }] } : i)),
        hasMore: false,
        mode: "basic",
      };
    }
    case "for_you": {
      const [places, events] = await Promise.all([basicPlaces(s, where, 5000, now, 12), basicEvents(s, now, new Date(now.getTime() + 7 * 86_400_000), now, 6)]);
      const mixed: HubItem[] = [];
      for (let i = 0; i < Math.max(places.length, events.length); i++) {
        if (places[i]) mixed.push(places[i]!);
        if (i % 3 === 1 && events[Math.floor(i / 3)]) mixed.push(events[Math.floor(i / 3)]!);
      }
      return { items: mixed, hasMore: false, mode: "basic" };
    }
    default:
      return { items: [], hasMore: false, mode: "none" };
  }
}

// Search ---------------------------------------------------------------------------------------------

export type Filters = {
  kinds?: ("place" | "event")[];
  categories?: string[];
  openNow?: boolean;
  maxPriceMinor?: number;
  diets?: string[];
  allergenFree?: string[];
  bookable?: boolean;
  minRating?: number;
  /** Area names, read by the search words parser (no area IDs on the app yet: B09 listAreas). */
  areas?: string[];
};

/** Filters the basic search can apply (GET /places and /events have no others). */
export function basicCanApply(f: Filters): boolean {
  return !f.openNow && !f.maxPriceMinor && !f.diets?.length && !f.allergenFree?.length && !f.bookable && !f.minRating && !f.areas?.length && (f.categories?.length ?? 0) <= 1;
}

export type SearchPage = FeedPage & {
  /** Basic mode only: some filters can't be applied yet, so nothing is shown rather than an unfiltered list. */
  filtersNotApplied?: boolean; understood?: { areas: string[]; tags: string[]; diets: string[]; maxPriceMinor?: number; openNow?: boolean; corrections: { from: string; to: string }[] } };

/** The proposed query for GET /search (B25's SearchRequest, flattened). */
export function searchQuery(q: string, f: Filters, where: Where, offset = 0, limit = 20) {
  const words = [q.trim(), ...(f.areas ?? [])].filter(Boolean).join(" ");
  return {
    q: words || undefined, lat: where.lat, lng: where.lng, kinds: f.kinds, categories: f.categories, openNow: f.openNow || undefined,
    maxPriceMinor: f.maxPriceMinor, diets: f.diets, allergenFree: f.allergenFree, bookable: f.bookable || undefined,
    minRating: f.minRating, offset, limit,
  };
}

export async function search(s: HubSource, q: string, f: Filters, where: Where, offset = 0): Promise<SearchPage> {
  const now = s.now?.() ?? new Date();
  if (!missingSet(s).has("search")) {
    try {
      const r = await s.hub("search", { query: searchQuery(q, f, where, offset) });
      const items = r.results.map((x) => fromRanking(x, now)).filter((x): x is HubItem => !!x);
      return { items, hasMore: r.hasMore, mode: "ranked", understood: r.understood };
    } catch (e) {
      if (!isMissingRoute(e)) throw e;
      missingSet(s).add("search");
    }
  }
  if (offset > 0) return { items: [], hasMore: false, mode: "basic" };
  if (!basicCanApply(f)) return { items: [], hasMore: false, mode: "basic", filtersNotApplied: true };
  // Basic search: names of places, and titles of events in the next two weeks.
  const text = q.trim();
  const wantPlaces = !f.kinds || f.kinds.includes("place");
  const wantEvents = !f.kinds || f.kinds.includes("event");
  const near = where.lat !== undefined && where.lng !== undefined ? nearText({ lat: where.lat, lng: where.lng }) : undefined;
  const category = f.categories?.length === 1 ? f.categories[0] : undefined;
  // Events only, no words (the Events chip): upcoming events. Places only, no words: places near.
  const browseEvents = wantEvents && !wantPlaces && text.length < 2;
  if (wantPlaces && !wantEvents && text.length < 2 && !category) {
    return { items: await basicPlaces(s, where, 5000, now, 30), hasMore: false, mode: "basic" };
  }
  // Events with a place category: the basic search can't tell, so it says so.
  if (wantEvents && !wantPlaces && category) return { items: [], hasMore: false, mode: "basic", filtersNotApplied: true };
  const [places, events] = await Promise.all([
    wantPlaces && (text.length >= 2 || category)
      ? s.api.call("searchPlaces", { query: { q: text.length >= 2 ? text.slice(0, 80) : undefined, category, near, radiusM: near ? 50_000 : undefined, limit: 30 } })
      : Promise.resolve({ places: [] }),
    // A place category ("Food") says nothing about events: leave them out rather than mix them in.
    wantEvents && !category && (text.length >= 2 || browseEvents)
      ? s.api.call("listEvents", { query: { from: now.toISOString(), to: new Date(now.getTime() + 14 * 86_400_000).toISOString(), limit: 100 } })
      : Promise.resolve({ events: [] }),
  ]);
  const needle = text.toLowerCase();
  const items: HubItem[] = [
    ...places.places.map((p) => withDistance(fromContractPlace(p, now), p.distanceM)),
    ...events.events.filter((e) => e.status !== "cancelled" && (browseEvents || e.title.toLowerCase().includes(needle) || (e.venueText ?? "").toLowerCase().includes(needle))).map((e) => fromContractEvent(e, now)),
  ];
  return { items, hasMore: false, mode: "basic" };
}

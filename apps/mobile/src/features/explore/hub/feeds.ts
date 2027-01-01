/**
 * Loading feeds and search. Feeds come from `GET /feeds/:feed` through the shared typed client (B25's
 * ranking, mounted by B42), and nowhere else: a feed the route does not have shows its section's empty
 * state ("coming soon"), never a list built some other way. Search still has a basic version built from
 * the contracts routes (GET /places, GET /events) for when `GET /search` is not mounted.
 */
import { type Client } from "@tonightly/contracts";
import { isMissingRoute, type HubCaller } from "./call";
import { fromContractEvent, fromContractPlace, fromRanking, withDistance, type HubItem } from "./cards";
import type { FeedName } from "./routes";
import { PAGE } from "../../search/model";
import { addDays, cityParts, cityTime, nightOf } from "./time";

/** Event kinds that show when asked for, never in a list nobody filtered (founder, 23 Dec 2026). */
export const BAR_NIGHTS: readonly string[] = ["drinks", "nightlife"];

/** Nairobi city centre, for the basic feeds when there is no location (packages/geo NAIROBI_CENTER). */
export const CITY_CENTRE = { lat: -1.282, lng: 36.8 };

export type Where = {
  /** Device location, only with location consent. */
  lat?: number;
  lng?: number;
  /** Set when the person picked an area instead of sharing location. */
  areaName?: string;
  /**
   * Where `lat`/`lng` came from. The device reading is `device`; a picked area's centre is `area`.
   * The device position is never sent as anything else. Missing means `device`.
   */
  pointFrom?: "device" | "area";
};

/** The marker for a point: only `area` when the person picked the area, else `device` (fail closed). */
const markerOf = (where: Where) => (where.lat === undefined || where.lng === undefined ? undefined : where.pointFrom === "area" ? ("area" as const) : ("device" as const));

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

/** The shapes the route takes (contracts FeedQuery). */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OCCASION = /^[a-z0-9][a-z0-9_-]{0,39}$/;

/** The query for GET /feeds/:feed (B25's FeedRequest, flattened). The typed client leaves out what is undefined. */
export function feedQuery(where: Where, o: FeedOptions = {}) {
  return {
    lat: where.lat, lng: where.lng, pointFrom: markerOf(where), page: o.page ?? 0, pageSize: o.pageSize, includeWeekend: o.includeWeekend ? ("true" as const) : undefined,
    occasion: o.occasion, collectionId: o.collectionId, planId: o.planId,
  };
}

/** GET /places takes `near` as "lat,lng". */
const nearText = (p: { lat: number; lng: number }) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;

const missingSet = (s: HubSource) => (s.missing ??= new Set());

/**
 * One page of a feed. The route being missing (404 "No such endpoint") gives mode "none" so the screen
 * says the feed is coming; any other failure is thrown for the screen's error state and retry.
 * A collection that is not published or has nothing in it never comes through: the route leaves those out,
 * and a card that says so itself (no places or events, not published) is dropped here too.
 */
export async function loadFeed(s: HubSource, feed: FeedName, where: Where, o: FeedOptions = {}): Promise<FeedPage> {
  const now = s.now?.() ?? new Date();
  if (missingSet(s).has("getFeed")) return { items: [], hasMore: false, mode: "none" };
  // A mistyped or cut-off link names no collection. The route would refuse it as a bad request, which
  // the screen would show as an error; it is simply not there.
  if (feed === "collections" && ((o.collectionId !== undefined && !UUID.test(o.collectionId)) || (o.occasion !== undefined && !OCCASION.test(o.occasion)))) {
    return { items: [], hasMore: false, mode: "ranked" };
  }
  try {
    const r = await s.api.call("getFeed", { params: { feed }, query: feedQuery(where, o) });
    const rows = feed === "collections" ? r.items.filter((i) => !(i.kind === "list" && (i.display.published === false || (i.display.places === 0 && !i.display.events)))) : r.items;
    const items = rows.map((i) => fromRanking(i as never, now)).filter((x): x is HubItem => !!x);
    let coldStart = r.coldStart;
    // The route sets "no_follows" only when trusted locals' Takes come back. An empty friends feed with no
    // cold start may still be a person who follows nobody, so ask who they follow.
    if (feed === "friends" && !coldStart && (o.page ?? 0) === 0 && !items.length && (await followsNobody(s))) coldStart = "no_follows";
    return { items, hasMore: r.hasMore, mode: "ranked", coldStart, prompt: r.prompt };
  } catch (e) {
    if (!isMissingRoute(e)) throw e;
    missingSet(s).add("getFeed");
    return { items: [], hasMore: false, mode: "none" };
  }
}

/** True only when GET /me/following answers with nobody; a failed answer is not taken as "nobody". */
async function followsNobody(s: HubSource): Promise<boolean> {
  try {
    return (await s.api.call("listFollowing")).users.length === 0;
  } catch {
    return false;
  }
}

/** Tonight runs until 5am; from 5am it is the next night. */
export function tonightWindow(now: Date): { from: Date; to: Date } {
  const night = nightOf(now);
  return { from: new Date(now.getTime() - 3 * 3600_000), to: cityTime(addDays(night, 1), 5) };
}

/** Tomorrow's city day, 5am to 5am: the same window the website's Tomorrow asks for. */
export function tomorrowWindow(now: Date): { from: Date; to: Date } {
  const night = nightOf(now);
  return { from: cityTime(addDays(night, 1), 5), to: cityTime(addDays(night, 2), 5) };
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
  const r = await s.api.call("searchPlaces", { query: { near: nearText(near), pointFrom: markerOf(where), radiusM, limit } });
  // GET /places has no status filter: places that aren't open don't belong in "near you" lists.
  const fromCentre = near === CITY_CENTRE;
  return r.places.filter((p) => p.status === "open").map((p) => {
    const item = withDistance(fromContractPlace(p, now), p.distanceM);
    return fromCentre && item.travel ? { ...item, travel: `${item.travel} from the city centre` } : item;
  });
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
  /** pt26 distance chip: within this many km of the point in use. */
  radiusKm?: number;
  /** pt26 vibe chips: places whose live Takes carry every one of these (VIBE_TAGS slugs). */
  vibes?: string[];
};

/** Filters the basic search can apply (GET /places and /events have no others). */
export function basicCanApply(f: Filters): boolean {
  return !f.openNow && !f.maxPriceMinor && !f.diets?.length && !f.allergenFree?.length && !f.bookable && !f.minRating && !f.areas?.length
    && !f.radiusKm && !f.vibes?.length && (f.categories?.length ?? 0) <= 1;
}

export type SearchPage = FeedPage & {
  /** Basic mode only: some filters can't be applied yet, so nothing is shown rather than an unfiltered list. */
  filtersNotApplied?: boolean; understood?: { areas: string[]; tags: string[]; diets: string[]; maxPriceMinor?: number; openNow?: boolean; corrections: { from: string; to: string }[] } };

/**
 * The query for GET /search (B25's SearchRequest, flattened). Going-out places only (plan/17 F2): with
 * no kind of night picked it asks for every category but everyday, so no chip mix shows a shop or an
 * office. All filters go in one request, so together they mean all of them.
 */
export function searchQuery(q: string, f: Filters, where: Where, offset = 0, limit = PAGE) {
  const words = [q.trim(), ...(f.areas ?? [])].filter(Boolean).join(" ");
  return {
    q: words || undefined, lat: where.lat, lng: where.lng, pointFrom: markerOf(where), kinds: f.kinds,
    // A kind the person picked narrows to it; otherwise the server leaves everyday places out.
    categories: f.categories?.length ? f.categories.join(",") : undefined, goingOut: f.categories?.length ? undefined : "true",
    openNow: f.openNow || undefined,
    maxPriceMinor: f.maxPriceMinor, diets: f.diets, allergenFree: f.allergenFree, bookable: f.bookable || undefined,
    minRating: f.minRating, radiusKm: f.radiusKm, vibes: f.vibes?.length ? f.vibes.join(",") : undefined, offset, limit,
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
      ? s.api.call("searchPlaces", { query: { q: text.length >= 2 ? text.slice(0, 80) : undefined, category, near, pointFrom: near ? markerOf(where) : undefined, radiusM: near ? 50_000 : undefined, limit: 30 } })
      : Promise.resolve({ places: [] }),
    // A place category ("Food") says nothing about events: leave them out rather than mix them in.
    wantEvents && !category && (text.length >= 2 || browseEvents)
      ? s.api.call("listEvents", { query: { from: now.toISOString(), to: new Date(now.getTime() + 14 * 86_400_000).toISOString(), limit: 100 } })
      : Promise.resolve({ events: [] }),
  ]);
  const needle = text.toLowerCase();
  const items: HubItem[] = [
    ...places.places.map((p) => withDistance(fromContractPlace(p, now), p.distanceM)),
    ...events.events.filter((e) => e.status !== "cancelled" && ((browseEvents && !BAR_NIGHTS.includes(e.category)) || e.title.toLowerCase().includes(needle) || (e.venueText ?? "").toLowerCase().includes(needle))).map((e) => fromContractEvent(e, now)),
  ];
  return { items, hasMore: false, mode: "basic" };
}

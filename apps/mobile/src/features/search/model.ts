/**
 * Search (V26 "Find it fast"): the words, chips, tags, filters and Right Now a person picks, turned
 * into one call to the real search route (`GET /search`, contracts `search`). Pure, so tests can
 * check that every chip and filter narrows the query, and that the map and the list share one set.
 * Things to do come from their own list route (`GET /activities`), which searches and filters them.
 */
import type { RequestOf } from "@tonightly/contracts";

export type Kind = "place" | "event" | "activity";
export type View = "list" | "map";

export type SearchState = {
  q: string;
  /** Right Now (docs/product/05): open now, places only, reachable in about 30 minutes. */
  rightNow: boolean;
  /** Category chips (any of them). */
  categories: string[];
  /** Tag chips: a result must carry every one. */
  tags: string[];
  kinds: Kind[];
  openNow: boolean;
  /** 1 to 4; 0 is any price. */
  maxPriceBand: number;
  /** 0 is any rating. */
  minRating: number;
  bookable: boolean;
  /** The rest apply to things to do only (`kinds` ["activity"]). */
  thingKinds: string[];
  free: boolean;
  /** The most a head, in shillings; 0 is any. */
  maxHead: number;
  /** How many are going; 0 is any. */
  group: number;
  kids: boolean;
  /** The youngest going; null is not said. */
  age: number | null;
  setting: "indoor" | "outdoor" | null;
};

export const EMPTY: SearchState = { q: "", rightNow: false, categories: [], tags: [], kinds: [], openNow: false, maxPriceBand: 0, minRating: 0, bookable: false, thingKinds: [], free: false, maxHead: 0, group: 0, kids: false, age: null, setting: null };

export const HEAD_PRICES: readonly number[] = [500, 1000, 2500, 5000];
export const GROUP_SIZES: readonly number[] = [1, 2, 4, 6, 10, 20];

export const thingsOnly = (s: SearchState) => s.kinds.length === 1 && s.kinds[0] === "activity";

/** A search moved to another "Show" choice. Crossing between things and the rest keeps only what both can apply. */
export function forKinds(s: SearchState, kinds: Kind[]): SearchState {
  const next = { ...s, kinds };
  return thingsOnly(s) === thingsOnly(next) ? next : { ...EMPTY, q: s.q, bookable: s.bookable, kinds };
}

export const CATEGORY_CHIPS: ReadonlyArray<{ key: string; label: string }> = [
  { key: "food", label: "Food" },
  { key: "family", label: "Family" },
  { key: "culture", label: "Culture" },
  { key: "hospitality", label: "Brunch and stays" },
  { key: "wellness", label: "Wellness" },
  { key: "business", label: "Business" },
  { key: "drinks", label: "Drinks" },
  { key: "nightlife", label: "Nightlife" },
];

/** Tag slugs from the reference tags (supabase b08_10 seed); the label is what the chip says. */
export const TAG_CHIPS: ReadonlyArray<{ key: string; label: string }> = [
  { key: "outdoor", label: "Outdoor" },
  { key: "live-music", label: "Live music" },
  { key: "good-for-dates", label: "Good for dates" },
  { key: "with-friends", label: "With friends" },
  { key: "big-groups", label: "Big groups" },
  { key: "rooftop", label: "Rooftop" },
  { key: "late-night", label: "Late night" },
];

export const PRICE_BANDS: ReadonlyArray<{ band: number; label: string }> = [
  { band: 1, label: "KSh" },
  { band: 2, label: "KSh KSh" },
  { band: 3, label: "KSh KSh KSh" },
];

export const RATINGS: ReadonlyArray<{ min: number; label: string }> = [
  { min: 4, label: "4 and up" },
  { min: 4.5, label: "4.5 and up" },
];

/** Right Now's travel cap in minutes (docs/product/05: "travel under 30 minutes"). */
export const RIGHT_NOW_TRAVEL_MIN = 30;
export const PAGE = 20;
/** The furthest the search route skips; past it, it refuses. */
export const MAX_OFFSET = 500;
/** The website's words for a list that is cut there, without "page": the phone has one long list. */
export const CUT_WORDS = "This list goes no further. Narrow your search to see if there is more.";

export type Where = { lat?: number; lng?: number; city?: string; pointFrom?: "device" | "area" };
export type SearchQueryIn = NonNullable<RequestOf<"search">["query"]>;

const csv = (xs: readonly string[]) => (xs.length ? xs.join(",") : undefined);

/** Things to do come one answer at most: the list route cannot skip rows. The answer says whether there were more. */
export const THINGS_LIMIT = 48;
export const THINGS_FAILED = "Things to do didn't load, so they are not in these results.";

/** The query for `GET /search`. Every chip and filter that is on adds a condition; none removes one. */
export function toQuery(s: SearchState, where: Where = {}, offset = 0, limit = PAGE): SearchQueryIn {
  const q = s.q.trim().slice(0, 120);
  const kinds: Kind[] = s.rightNow ? ["place"] : s.kinds;
  const hasPoint = where.lat !== undefined && where.lng !== undefined;
  return strip({
    q: q || undefined,
    city: where.city,
    lat: hasPoint ? where.lat : undefined,
    lng: hasPoint ? where.lng : undefined,
    // Only a picked area is marked `area`; any other point is the device's and is marked so.
    pointFrom: hasPoint ? (where.pointFrom === "area" ? "area" : "device") : undefined,
    kinds: kinds.length === 1 ? kinds[0] : undefined,
    categories: csv(s.categories),
    tags: csv(s.tags),
    openNow: s.rightNow || s.openNow ? "true" : undefined,
    maxTravelMin: s.rightNow ? RIGHT_NOW_TRAVEL_MIN : undefined,
    maxPriceBand: s.maxPriceBand > 0 ? s.maxPriceBand : undefined,
    minRating: s.minRating > 0 ? s.minRating : undefined,
    bookable: s.bookable ? "true" : undefined,
    limit,
    offset: offset || undefined,
  }) as SearchQueryIn;
}

export type ThingsQueryIn = NonNullable<RequestOf<"listActivities">["query"]>;

/** How far around a picked area counts as in it. */
const AREA_RADIUS_KM = 3;

/**
 * The query for `GET /activities`, or null when this search cannot include things to do: places or
 * events were asked for, or a chip or filter is on that says nothing about a thing to do. Beside
 * places and events, only words bring things in.
 */
export function toThingsQuery(s: SearchState, where: Where = {}): ThingsQueryIn | null {
  const q = s.q.trim().slice(0, 120);
  const placeOnly = s.rightNow || s.categories.length > 0 || s.tags.length > 0 || s.openNow || s.maxPriceBand > 0 || s.minRating > 0;
  if (!thingsOnly(s) && (s.kinds.length === 1 || placeOnly || s.bookable || !q)) return null;
  const area = where.pointFrom === "area" && where.lat !== undefined && where.lng !== undefined;
  return strip({
    city: where.city ?? "nairobi",
    q: q || undefined,
    lat: area ? where.lat : undefined,
    lng: area ? where.lng : undefined,
    radiusKm: area ? AREA_RADIUS_KM : undefined,
    categories: csv(s.thingKinds),
    free: s.free ? "true" : undefined,
    maxPriceMinor: s.maxHead ? s.maxHead * 100 : undefined,
    groupSize: s.group || undefined,
    kids: s.kids ? "true" : undefined,
    minAge: s.age ?? undefined,
    setting: s.setting ?? undefined,
    bookable: s.bookable ? "true" : undefined,
    limit: THINGS_LIMIT,
  }) as ThingsQueryIn;
}

function strip<T extends Record<string, unknown>>(o: T): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined) out[k] = v;
  return out as Partial<T>;
}

/** One stable key per search, so a list only ever shows the answer to its own question. */
export function keyOf(s: SearchState, where: Where = {}): string {
  return JSON.stringify([toQuery(s, where, 0), toThingsQuery(s, where)]);
}

/** Nothing typed or picked: the screen invites a search instead of listing the whole city. */
export function isBlank(s: SearchState): boolean {
  return keyOf(s) === keyOf(EMPTY);
}

/** Filters in the sheet that are on (the chips row shows the rest), for the button's count. */
export function filterCount(s: SearchState): number {
  const things = [s.free, s.maxHead, s.group, s.kids, s.age !== null, s.setting].filter(Boolean).length;
  return (s.kinds.length === 1 ? 1 : 0) + (s.openNow ? 1 : 0) + (s.maxPriceBand ? 1 : 0) + (s.minRating ? 1 : 0) + (s.bookable ? 1 : 0) + things;
}

export const toggle = <T,>(list: readonly T[], x: T): T[] => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

/**
 * The map and the list show one set: every result is either a pin or, when it has no point (most
 * events carry their venue's name, not a point), listed under the map as "not on the map".
 */
export function splitForMap<T extends { id: string; lat: number | null; lng: number | null }>(items: readonly T[]): { pinned: T[]; offMap: T[] } {
  const pinned: T[] = [];
  const offMap: T[] = [];
  for (const i of items) (i.lat !== null && i.lng !== null ? pinned : offMap).push(i);
  return { pinned, offMap };
}

/** What the search words were read as, in words for chips ("Rooftop", "Open now", "Westlands"). */
export function understoodWords(u: { areas?: string[]; tags?: string[]; categories?: string[]; openNow?: boolean; tonight?: boolean; corrections?: { from: string; to: string }[] } | undefined): string[] {
  if (!u) return [];
  const tagLabel = (t: string) => TAG_CHIPS.find((c) => c.key === t)?.label ?? t.replace(/-/g, " ");
  const catLabel = (t: string) => CATEGORY_CHIPS.find((c) => c.key === t)?.label ?? t;
  return [
    ...(u.areas ?? []),
    ...(u.categories ?? []).map(catLabel),
    ...(u.tags ?? []).map(tagLabel),
    ...(u.openNow ? ["Open now"] : []),
    ...(u.tonight ? ["Tonight"] : []),
  ];
}

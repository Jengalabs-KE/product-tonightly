// Search on the web (V26 "Find it fast"): the page address holds the whole search (words, Right Now,
// chips, tags, filters, list or map), so every search is a link. This file turns that address into one
// call to the real search route (GET /search) and its rows into cards and map pins. Pure, for tests.
// Things to do come from their own list route (GET /activities), which searches and filters them.
import type { ArtKind } from "@tonightly/ui-web";
import { THING_KINDS, ageLabel, isPlaceStale, type ActivityCard, type RequestOf, type ResponseOf } from "@tonightly/contracts";
import { areaByName } from "@/src/consumer/lib/areas";
import { brandWords } from "@/src/consumer/lib/brandWords";
import { DEFAULT_CITY } from "@/src/consumer/lib/config";
import { listedLine, thingPrice } from "@/src/consumer/lib/things";
import { ago, artFor, categoryName, eventHref, joinMeta, money, placeHref, priceLine, sentence, whenLabel } from "@/src/consumer/lib/format";

export type View = "list" | "map";
export type Kind = "place" | "event" | "activity";

export type SearchState = {
  q: string;
  rightNow: boolean;
  categories: string[];
  tags: string[];
  kind: Kind | null;
  openNow: boolean;
  maxPriceBand: number;
  minRating: number;
  bookable: boolean;
  /** A launch area's name ("Westlands"); searched around its centre. */
  area: string | null;
  view: View;
  /** Which screenful of places and events, from 1. */
  page: number;
  /** The rest apply to things to do only (`kind` "activity"). */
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

export const EMPTY: SearchState = { q: "", rightNow: false, categories: [], tags: [], kind: null, openNow: false, maxPriceBand: 0, minRating: 0, bookable: false, area: null, view: "list", page: 1, thingKinds: [], free: false, maxHead: 0, group: 0, kids: false, age: null, setting: null };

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

/** Tag slugs from the reference tags (supabase b08_10 seed). */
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
  { band: 1, label: "$" },
  { band: 2, label: "$$" },
  { band: 3, label: "$$$" },
];
export const RATINGS: ReadonlyArray<{ min: number; label: string }> = [
  { min: 4, label: "4 and up" },
  { min: 4.5, label: "4.5 and up" },
];

export const HEAD_PRICES: readonly number[] = [500, 1000, 2500, 5000];
export const GROUP_SIZES: readonly number[] = [1, 2, 4, 6, 10, 20];

/** Right Now (docs/product/05): places open now, about 30 minutes away at most. */
export const RIGHT_NOW_TRAVEL_MIN = 30;
/** The route's page cap is 49; the map and the list show the same page. */
export const LIMIT = 48;
/** The route skips at most 500 rows, so the eleventh screenful (480 skipped) is the last. */
export const MAX_PAGE = 11;
const AREA_RADIUS_KM = 3;

type RawSP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : Array.isArray(v) ? v[0] : undefined);
const list = (v: string | undefined, allowed: ReadonlyArray<{ key: string }>) =>
  [...new Set((v ?? "").split(",").map((x) => x.trim()).filter((x) => allowed.some((a) => a.key === x)))];
const on = (v: string | undefined) => v === "1" || v === "true";

/** The address as a search. Unknown chips and odd values are dropped, never sent on. */
export function parse(raw: RawSP, forceView?: View): SearchState {
  const band = Number(one(raw.price));
  const rating = Number(one(raw.rating));
  const kind = one(raw.kind);
  const area = one(raw.area);
  const page = Number(one(raw.page));
  const shared = {
    q: (one(raw.q) ?? "").trim().slice(0, 120),
    bookable: on(one(raw.book)),
    area: area ? areaByName(area)?.name ?? null : null,
    view: forceView ?? (one(raw.view) === "map" ? ("map" as const) : ("list" as const)),
    // Things to do come as one screenful: their list route cannot skip rows.
    page: kind !== "activity" && Number.isInteger(page) && page > 1 ? Math.min(page, MAX_PAGE) : 1,
  };
  // Each side drops the other's chips and filters: none of them could be applied to it.
  if (kind === "activity") {
    const head = Number(one(raw.head));
    const group = Number(one(raw.group));
    const age = one(raw.age)?.trim() ? Number(one(raw.age)) : null;
    const setting = one(raw.setting);
    return {
      ...EMPTY,
      ...shared,
      kind,
      thingKinds: list(one(raw.do), THING_KINDS),
      free: on(one(raw.free)),
      maxHead: HEAD_PRICES.includes(head) ? head : 0,
      group: GROUP_SIZES.includes(group) ? group : 0,
      kids: on(one(raw.kids)),
      age: age !== null && Number.isInteger(age) && age >= 0 && age <= 99 ? age : null,
      setting: setting === "indoor" || setting === "outdoor" ? setting : null,
    };
  }
  return {
    ...EMPTY,
    ...shared,
    rightNow: on(one(raw.now)),
    categories: list(one(raw.cat), CATEGORY_CHIPS),
    tags: list(one(raw.tags), TAG_CHIPS),
    kind: kind === "place" || kind === "event" ? kind : null,
    openNow: on(one(raw.open)),
    maxPriceBand: PRICE_BANDS.some((p) => p.band === band) ? band : 0,
    minRating: RATINGS.some((r) => r.min === rating) ? rating : 0,
  };
}

/** The address for a search (the reverse of `parse`). `base` is /search or /map. */
export function href(s: SearchState, change: Partial<SearchState> = {}, base = "/search"): string {
  const n = { ...s, ...change };
  const qs = new URLSearchParams();
  if (n.q) qs.set("q", n.q);
  if (n.rightNow) qs.set("now", "1");
  if (n.categories.length) qs.set("cat", n.categories.join(","));
  if (n.tags.length) qs.set("tags", n.tags.join(","));
  if (n.kind) qs.set("kind", n.kind);
  if (n.openNow) qs.set("open", "1");
  if (n.maxPriceBand) qs.set("price", String(n.maxPriceBand));
  if (n.minRating) qs.set("rating", String(n.minRating));
  if (n.bookable) qs.set("book", "1");
  if (n.thingKinds.length) qs.set("do", n.thingKinds.join(","));
  if (n.free) qs.set("free", "1");
  if (n.maxHead) qs.set("head", String(n.maxHead));
  if (n.group) qs.set("group", String(n.group));
  if (n.kids) qs.set("kids", "1");
  if (n.age !== null) qs.set("age", String(n.age));
  if (n.setting) qs.set("setting", n.setting);
  if (n.area) qs.set("area", n.area);
  if (n.view === "map" && base === "/search") qs.set("view", "map");
  if (n.page > 1) qs.set("page", String(n.page));
  const str = qs.toString();
  return str ? `${base}?${str}` : base;
}

export const toggle = <T,>(xs: readonly T[], x: T): T[] => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);

export type SearchQueryIn = NonNullable<RequestOf<"search">["query"]>;

/** The query for GET /search. Every chip and filter that is on adds a condition; none removes one. */
export function toQuery(s: SearchState): SearchQueryIn {
  const area = s.area ? areaByName(s.area) : null;
  // With a filter only places have, places are asked for alone: asked for with events, the server skips
  // the earlier rows twice and later pages lose most places.
  const placesOnly = s.rightNow || (!s.kind && (s.bookable || s.maxPriceBand > 0 || s.minRating > 0 || s.tags.length > 0));
  const kind: Kind | null = placesOnly ? "place" : s.kind;
  const out: Record<string, unknown> = {
    city: DEFAULT_CITY.slug,
    q: s.q || undefined,
    lat: area?.centre.lat,
    lng: area?.centre.lng,
    radiusKm: area ? AREA_RADIUS_KM : undefined,
    pointFrom: area ? "area" : undefined,
    kinds: kind ?? undefined,
    categories: s.categories.length ? s.categories.join(",") : undefined,
    tags: s.tags.length ? s.tags.join(",") : undefined,
    openNow: s.rightNow || s.openNow ? "true" : undefined,
    maxTravelMin: s.rightNow ? RIGHT_NOW_TRAVEL_MIN : undefined,
    maxPriceBand: s.maxPriceBand || undefined,
    minRating: s.minRating || undefined,
    bookable: s.bookable ? "true" : undefined,
    limit: LIMIT,
    offset: s.page > 1 ? (s.page - 1) * LIMIT : undefined,
  };
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return out as SearchQueryIn;
}

export type ThingsQueryIn = NonNullable<RequestOf<"listActivities">["query"]>;

/**
 * The query for GET /activities, or null when this search cannot include things to do: places or
 * events were asked for, or a chip or filter is on that says nothing about a thing to do. Beside
 * places and events, only words (and an area) bring things in.
 */
export function toThingsQuery(s: SearchState): ThingsQueryIn | null {
  const placeOnly = s.rightNow || s.categories.length > 0 || s.tags.length > 0 || s.openNow || s.maxPriceBand > 0 || s.minRating > 0;
  if (s.kind !== "activity" && (s.kind !== null || placeOnly || s.bookable || !s.q)) return null;
  const area = s.area ? areaByName(s.area) : null;
  const out: Record<string, unknown> = {
    city: DEFAULT_CITY.slug,
    q: s.q || undefined,
    lat: area?.centre.lat,
    lng: area?.centre.lng,
    radiusKm: area ? AREA_RADIUS_KM : undefined,
    categories: s.thingKinds.length ? s.thingKinds.join(",") : undefined,
    free: s.free ? "true" : undefined,
    maxPriceMinor: s.maxHead ? s.maxHead * 100 : undefined,
    groupSize: s.group || undefined,
    kids: s.kids ? "true" : undefined,
    minAge: s.age ?? undefined,
    setting: s.setting ?? undefined,
    bookable: s.bookable ? "true" : undefined,
    limit: LIMIT,
  };
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return out as ThingsQueryIn;
}

/**
 * False for words the search cannot read at all (an emoji, "!!!", Arabic letters): the server keeps
 * only the letters a to z and digits (ranking.norm), so it would answer with the whole city.
 */
export const readableWords = (q: string): boolean => /[a-z0-9]/i.test(q.normalize("NFKD"));

/** Nothing typed or picked: the page invites a search rather than listing the whole city. */
export function isBlank(s: SearchState): boolean {
  return !s.q && !s.rightNow && !s.categories.length && !s.tags.length && !s.kind && !s.openNow && !s.maxPriceBand && !s.minRating && !s.bookable && !s.area;
}

export function filterCount(s: SearchState): number {
  const things = [s.free, s.maxHead, s.group, s.kids, s.age !== null, s.setting].filter(Boolean).length;
  return (s.kind ? 1 : 0) + (s.openNow ? 1 : 0) + (s.maxPriceBand ? 1 : 0) + (s.minRating ? 1 : 0) + (s.bookable ? 1 : 0) + things;
}

// Rows to cards ------------------------------------------------------------------------------------

export type SearchResponse = ResponseOf<"search">;

/** One result as the page shows it, in the list and on the map. */
export type Card = {
  id: string;
  kind: Kind;
  title: string;
  href: string;
  meta: string;
  /** "Open now", "Closed now", the event's time. */
  status: string | null;
  /** Source and when it was checked: on every card. */
  proof: string;
  /** The drawing that stands in for a picture. */
  art?: ArtKind;
  flags: string[];
  lat: number | null;
  lng: number | null;
};

const str = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

const FLAG_WORDS: Record<string, string> = {
  "18+": "18+, bring ID",
  adults_only: "18+, bring ID",
  sold_out: "Sold out",
  hours_unknown: "Hours not checked yet",
  closed_temporarily: "Closed for now",
  opening_soon: "Opening soon",
  date_may_change: "Date may change",
  words_not_matched: "Your words didn't match: showing what fits the filters",
  unconfirmed: "Not confirmed",
};

/** A flag in words; an unknown flag is shown, not dropped. */
export function flagWords(f: string): string {
  if (FLAG_WORDS[f]) return FLAG_WORDS[f];
  const m = f.match(/^unconfirmed:diet:(.+)$/);
  if (m) return `Not confirmed ${sentence(m[1] ?? "").toLowerCase()}`;
  const age = f.match(/^age_limit:(\d+)$/);
  if (age) return ageLabel(Number(age[1])) ?? "";
  return sentence(f.replace(/[:_]/g, " "));
}

/**
 * Travel is measured from where the search was centred, not from the person: the web never sends
 * their location. So say where from: the area picked, else the city centre.
 */
export function travelText(minutes: number | null, from: unknown, area: string | null = null): string | null {
  if (minutes === null) return null;
  if (area) return `about ${minutes} min from ${area}`;
  if (from === "city" || from === undefined || from === null || from === "device") return `about ${minutes} min from the city centre`;
  return `about ${minutes} min away`;
}

/**
 * The open word on a card. "Open now" only when a person or the venue checked the place in the last
 * 7 days (`verified_at`); older or never checked, the hours are only what the place usually does.
 */
export function openWords(d: Record<string, unknown>, now: Date): string | null {
  if (typeof d.open_now !== "boolean" || (d.status !== undefined && d.status !== "open")) return null;
  if (isPlaceStale(str(d.verified_at), now)) return d.open_now ? "Usually open now" : "Hours may have changed";
  return d.open_now ? "Open now" : "Closed now";
}

/**
 * U30: "Checked" only for a check by a person or the venue (`verified_at`). `checked_at` falls back to
 * the last time an import saw the row, which is said as that.
 */
export function placeCheck(d: Record<string, unknown>, now: Date): string {
  const verified = str(d.verified_at);
  if (verified) return `Checked ${ago(verified, now) ?? "recently"}`;
  const seen = str(d.checked_at);
  if (!seen || Number.isNaN(Date.parse(seen))) return "Not checked yet";
  return `Not checked yet, seen in a source ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Nairobi" }).format(new Date(seen))}`;
}

/** An event's lowest price; a price of 0 is said as on the event page. */
function fromPrice(minor: number | null, currency: string | null): string | null {
  if (minor === 0) return "Free entry";
  const m = money(minor, currency);
  return m ? `From ${m}` : null;
}

export function toCard(row: SearchResponse["results"][number], now: Date = new Date(), area: string | null = null): Card {
  const d = row.display as Record<string, unknown>;
  const checkedAt = str(d.checked_at);
  const checked = checkedAt ? `Checked ${ago(checkedAt, now) ?? "recently"}` : "Not checked yet";
  const travel = num(d.travel_min);
  const flags = row.flags.filter((f) => f !== "words_not_matched").map(flagWords);
  if (row.kind === "place") {
    const name = str(d.name) ?? "A place";
    const price = priceLine({ pricePerHeadMinor: num(d.price_per_head_minor), currency: str(d.currency), priceBand: num(d.price_band) });
    const rating = num(d.rating);
    return {
      id: row.id, kind: "place", title: name, href: placeHref({ id: row.id, name }),
      meta: joinMeta([str(d.subcategory) ? sentence(str(d.subcategory)!) : str(d.category) ? categoryName(str(d.category)!) : null, str(d.area), price, rating !== null ? `${rating} on Plansy` : null, travelText(travel, d.from, area)]),
      status: openWords(d, now),
      proof: joinMeta([placeCheck(d, now), str(d.source) ? brandWords(str(d.source)!) : null]),
      art: artFor(str(d.category) ?? "other", str(d.subcategory)),
      flags, lat: num(d.lat), lng: num(d.lng),
    };
  }
  const title = str(d.title) ?? "An event";
  const startsAt = str(d.starts_at);
  return {
    id: row.id, kind: "event", title, href: eventHref({ id: row.id, title }),
    meta: joinMeta([str(d.venue), str(d.area), fromPrice(num(d.price_from_minor), str(d.currency)), travelText(travel, d.from, area)]),
    status: startsAt ? whenLabel(startsAt, now) : null,
    // Who runs it, when we know. An event the organiser has not confirmed says so, whoever it names.
    proof: joinMeta([checked, str(d.organiser) ?? (d.label === "verified" ? "Verified" : null)]),
    art: artFor(str(d.category) ?? "events", null),
    flags: d.label === "unconfirmed" && !flags.includes("Not confirmed") ? [...flags, "Not confirmed"] : flags, lat: num(d.lat), lng: num(d.lng),
  };
}

export function toThingCard(a: ActivityCard): Card {
  return {
    id: a.id, kind: "activity", title: a.title, href: `/activities/${a.id}`,
    meta: joinMeta([a.kindName, a.placeName, a.areaName, thingPrice(a)]),
    status: null,
    proof: listedLine(a.checkedAt) ?? "Not checked yet",
    flags: a.advisory ? [a.advisory.message] : [],
    lat: a.location?.lat ?? null, lng: a.location?.lng ?? null,
  };
}

/**
 * The map and the list show one set: each result is a pin, or (when it has no exact spot) listed
 * under the map as "not on the map".
 */
export function splitForMap<T extends { lat: number | null; lng: number | null }>(cards: readonly T[]): { pinned: Array<T & { lat: number; lng: number }>; offMap: T[] } {
  const pinned: Array<T & { lat: number; lng: number }> = [];
  const offMap: T[] = [];
  for (const c of cards) {
    if (c.lat !== null && c.lng !== null) pinned.push(c as T & { lat: number; lng: number });
    else offMap.push(c);
  }
  return { pinned, offMap };
}

/** What the words were read as, for the "Read as" line. */
export function understoodWords(u: SearchResponse["understood"] | undefined): string[] {
  if (!u) return [];
  const tag = (t: string) => TAG_CHIPS.find((c) => c.key === t)?.label ?? t.replace(/-/g, " ");
  return [...u.areas, ...u.categories.map(categoryName), ...u.tags.map(tag), ...(u.openNow ? ["Open now"] : []), ...(u.tonight ? ["Tonight"] : [])];
}

export function centreFor(s: SearchState): { lat: number; lng: number } {
  return (s.area ? areaByName(s.area)?.centre : null) ?? DEFAULT_CITY.centre;
}

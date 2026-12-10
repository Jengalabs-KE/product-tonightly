// Search on the web (V26 "Find it fast"): the page address holds the whole search (words, Right Now,
// chips, tags, filters, list or map), so every search is a link. This file turns that address into one
// call to the real search route (GET /search) and its rows into cards and map pins. Pure, for tests.
import type { RequestOf, ResponseOf } from "@tonightly/contracts";
import { areaByName } from "@/src/consumer/lib/areas";
import { brandWords } from "@/src/consumer/lib/brandWords";
import { DEFAULT_CITY } from "@/src/consumer/lib/config";
import { ago, categoryName, eventHref, joinMeta, money, placeHref, priceLine, sentence, whenLabel } from "@/src/consumer/lib/format";

export type View = "list" | "map";
export type Kind = "place" | "event";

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
};

export const EMPTY: SearchState = { q: "", rightNow: false, categories: [], tags: [], kind: null, openNow: false, maxPriceBand: 0, minRating: 0, bookable: false, area: null, view: "list" };

export const CATEGORY_CHIPS: ReadonlyArray<{ key: string; label: string }> = [
  { key: "food", label: "Food" },
  { key: "drinks", label: "Drinks" },
  { key: "nightlife", label: "Nightlife" },
  { key: "culture", label: "Culture" },
  { key: "family", label: "Family" },
  { key: "hospitality", label: "Brunch and stays" },
  { key: "wellness", label: "Wellness" },
  { key: "business", label: "Business" },
];

/** Tag slugs from the reference tags (supabase b08_10 seed). */
export const TAG_CHIPS: ReadonlyArray<{ key: string; label: string }> = [
  { key: "rooftop", label: "Rooftop" },
  { key: "live-music", label: "Live music" },
  { key: "good-for-dates", label: "Good for dates" },
  { key: "with-friends", label: "With friends" },
  { key: "big-groups", label: "Big groups" },
  { key: "outdoor", label: "Outdoor" },
  { key: "late-night", label: "Late night" },
  { key: "good-cocktails", label: "Good cocktails" },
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

/** Right Now (docs/product/05): places open now, about 30 minutes away at most. */
export const RIGHT_NOW_TRAVEL_MIN = 30;
/** The route's page cap is 49; the map and the list show the same page. */
export const LIMIT = 48;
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
  return {
    q: (one(raw.q) ?? "").trim().slice(0, 120),
    rightNow: on(one(raw.now)),
    categories: list(one(raw.cat), CATEGORY_CHIPS),
    tags: list(one(raw.tags), TAG_CHIPS),
    kind: kind === "place" || kind === "event" ? kind : null,
    openNow: on(one(raw.open)),
    maxPriceBand: PRICE_BANDS.some((p) => p.band === band) ? band : 0,
    minRating: RATINGS.some((r) => r.min === rating) ? rating : 0,
    bookable: on(one(raw.book)),
    area: area ? areaByName(area)?.name ?? null : null,
    view: forceView ?? (one(raw.view) === "map" ? "map" : "list"),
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
  if (n.area) qs.set("area", n.area);
  if (n.view === "map" && base === "/search") qs.set("view", "map");
  const str = qs.toString();
  return str ? `${base}?${str}` : base;
}

export const toggle = <T,>(xs: readonly T[], x: T): T[] => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);

export type SearchQueryIn = NonNullable<RequestOf<"search">["query"]>;

/** The query for GET /search. Every chip and filter that is on adds a condition; none removes one. */
export function toQuery(s: SearchState): SearchQueryIn {
  const area = s.area ? areaByName(s.area) : null;
  const kind: Kind | null = s.rightNow ? "place" : s.kind;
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
  };
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return out as SearchQueryIn;
}

/** Nothing typed or picked: the page invites a search rather than listing the whole city. */
export function isBlank(s: SearchState): boolean {
  return !s.q && !s.rightNow && !s.categories.length && !s.tags.length && !s.kind && !s.openNow && !s.maxPriceBand && !s.minRating && !s.bookable && !s.area;
}

export function filterCount(s: SearchState): number {
  return (s.kind ? 1 : 0) + (s.openNow ? 1 : 0) + (s.maxPriceBand ? 1 : 0) + (s.minRating ? 1 : 0) + (s.bookable ? 1 : 0);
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
  flags: string[];
  lat: number | null;
  lng: number | null;
};

const str = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

const FLAG_WORDS: Record<string, string> = {
  "18+": "18+",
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
  return sentence(f.replace(/[:_]/g, " "));
}

/**
 * Travel is measured from where the search was centred, not from the person: the web never sends
 * their location. So say where from: the area picked, else the city centre.
 */
export function travelText(minutes: number | null, from: unknown, area: string | null = null): string | null {
  if (minutes === null) return null;
  if (area) return `${minutes} min from ${area}`;
  if (from === "city" || from === undefined || from === null || from === "device") return `${minutes} min from the city centre`;
  return `${minutes} min away`;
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
      status: d.open_now === true ? "Open now" : d.open_now === false ? "Closed now" : null,
      proof: joinMeta([checked, brandWords(str(d.source) ?? "Source not recorded")]),
      flags, lat: num(d.lat), lng: num(d.lng),
    };
  }
  const title = str(d.title) ?? "An event";
  const startsAt = str(d.starts_at);
  return {
    id: row.id, kind: "event", title, href: eventHref({ id: row.id, title }),
    meta: joinMeta([str(d.venue), str(d.area), money(num(d.price_from_minor), str(d.currency)) ? `From ${money(num(d.price_from_minor), str(d.currency))}` : null, travelText(travel, d.from, area)]),
    status: startsAt ? whenLabel(startsAt, now) : null,
    proof: joinMeta([checked, str(d.organiser) ?? str(d.label) ?? "Source not recorded"]),
    flags, lat: num(d.lat), lng: num(d.lng),
  };
}

/**
 * The map and the list show one set: each result is a pin, or (when it has no exact spot, as most
 * events carry their venue's name only) listed under the map as "not on the map".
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

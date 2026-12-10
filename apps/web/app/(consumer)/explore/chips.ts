// The Explore quick chips (pt26, plan/17 T26): open now, distance, price, rating and the vibe tags.
// They live in the address (?open=1&near=1&price=1&rated=1&vibe=chill,good-for-dates), so a reload or a
// shared link keeps them. Any chip on sends the search to GET /search, which filters on the server over
// every place, not just the first page; with none on, Explore asks GET /places exactly as before.
import { VIBE_TAGS, type RequestOf, type ResponseOf } from "@tonightly/contracts";

export type RawSP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

/** The four quick chips, as the kit's chip row shows them. */
export const QUICK_CHIPS = [
  { key: "open", label: "Open now" },
  { key: "near", label: "Within 2 km" },
  { key: "price", label: "Under KSh 2,500" },
  { key: "rated", label: "Rated 4+" },
] as const;
export type QuickKey = (typeof QUICK_CHIPS)[number]["key"];

/** What each chip asks the search for. */
export const NEAR_KM = 2;
export const PRICE_MAX_MINOR = 250_000; // KSh 2,500 a head
export const MIN_RATING = 4;

export type Chips = Record<QuickKey, boolean> & { vibes: string[] };
export const NO_CHIPS: Chips = { open: false, near: false, price: false, rated: false, vibes: [] };

const VIBE_ORDER: readonly string[] = VIBE_TAGS.map((v) => v.slug);

/** Reads the chips from the address. Unknown vibes are dropped; vibes keep the list's order. */
export function parseChips(raw: RawSP): Chips {
  const on = (k: string) => one(raw[k]) === "1";
  const asked = new Set((one(raw.vibe) ?? "").split(",").map((s) => s.trim()));
  return { open: on("open"), near: on("near"), price: on("price"), rated: on("rated"), vibes: VIBE_ORDER.filter((s) => asked.has(s)) };
}

export const chipCount = (c: Chips) => QUICK_CHIPS.filter((q) => c[q.key]).length + c.vibes.length;
export const anyChip = (c: Chips) => chipCount(c) > 0;

/** The chips as address fields; off chips are left out. */
export function chipFields(c: Chips): Record<"open" | "near" | "price" | "rated" | "vibe", string | undefined> {
  return {
    open: c.open ? "1" : undefined,
    near: c.near ? "1" : undefined,
    price: c.price ? "1" : undefined,
    rated: c.rated ? "1" : undefined,
    vibe: c.vibes.length ? c.vibes.join(",") : undefined,
  };
}

/** The chips after one tap on a quick chip or a vibe chip. */
export function toggled(c: Chips, key: QuickKey | { vibe: string }): Chips {
  if (typeof key === "string") return { ...c, [key]: !c[key] };
  const has = c.vibes.includes(key.vibe);
  const next = has ? c.vibes.filter((v) => v !== key.vibe) : [...c.vibes, key.vibe];
  return { ...c, vibes: VIBE_ORDER.filter((s) => next.includes(s)) };
}

/**
 * GET /search for the chips. All chips together mean all of them. Going-out places only (plan/17 F2):
 * with no kind of place picked, every category but everyday. The point is the area's centre or the
 * city's (never the person's own position), so no location consent is involved.
 */
export function chipQuery(o: { chips: Chips; q?: string; category?: string; centre: { lat: number; lng: number }; areaPicked: boolean; city: string; limit?: number }): NonNullable<RequestOf<"search">["query"]> {
  const c = o.chips;
  return {
    city: o.city,
    lat: o.centre.lat,
    lng: o.centre.lng,
    pointFrom: "area",
    q: o.q && o.q.length >= 2 ? o.q : undefined,
    kinds: "place",
    // A kind the person picked narrows to it; otherwise the server leaves everyday places out.
    categories: o.category || undefined,
    goingOut: o.category ? undefined : "true",
    // Within 2 km of the area (or the centre); an area alone keeps the 3 km it always had.
    radiusKm: c.near ? NEAR_KM : o.areaPicked ? 3 : undefined,
    openNow: c.open ? "true" : undefined,
    maxPriceMinor: c.price ? PRICE_MAX_MINOR : undefined,
    minRating: c.rated ? MIN_RATING : undefined,
    vibes: c.vibes.length ? c.vibes.join(",") : undefined,
    limit: o.limit ?? 48,
  };
}

type Ranked = ResponseOf<"search">["results"][number];
export type ChipPlace = {
  id: string; name: string; category: string; subcategory: string | null; location: { lat: number; lng: number }; areaId: string | null;
  priceBand: number | null; pricePerHeadMinor: number | null; currency: string | null; status: string; isClaimed: boolean; distanceM: number | null;
};

const str = (v: unknown) => (typeof v === "string" ? v : null);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** A search row as the place tile reads it. A row with no name or point is dropped. */
export function fromRanked(r: Ranked): ChipPlace | null {
  if (r.kind !== "place") return null;
  const d = r.display;
  const name = str(d.name);
  const lat = num(d.lat);
  const lng = num(d.lng);
  if (!name || lat === null || lng === null) return null;
  const km = num(d.distance_km);
  return {
    id: r.id, name, category: str(d.category) ?? "other", subcategory: str(d.subcategory), location: { lat, lng }, areaId: null,
    priceBand: num(d.price_band), pricePerHeadMinor: num(d.price_per_head_minor), currency: str(d.currency),
    status: str(d.status) ?? "unverified", isClaimed: d.is_claimed === true, distanceM: km === null ? null : Math.round(km * 1000),
  };
}

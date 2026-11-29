import { fixtureId } from "./ids.js";
import type { AreaRow, CategoryRow, CityRow, TagRow } from "./types.js";

/**
 * Reference data: the city, the nine launch areas, the 10 categories and the
 * shared tags. Area centres are rough public map points used only to scatter
 * made-up venues; no venue sits at a real address.
 */

export const NAIROBI: CityRow = {
  id: fixtureId("city:nairobi"),
  slug: "nairobi",
  name: "Nairobi",
  country: "KE",
  time_zone: "Africa/Nairobi",
  currency: "KES",
  centre: { lat: -1.2864, lng: 36.8172 },
  bounding_box: { south: -1.45, west: 36.65, north: -1.16, east: 37.05 },
};

export interface AreaSeed {
  slug: string;
  name: string;
  lat: number;
  lng: number;
  /** Rough radius in km for scattering venues. */
  radiusKm: number;
  /** Relative share of venues; busier areas get more. */
  weight: number;
  launch: boolean;
}

export const LAUNCH_AREAS: readonly AreaSeed[] = [
  { slug: "westlands", name: "Westlands", lat: -1.2649, lng: 36.8028, radiusKm: 1.2, weight: 1.6, launch: true },
  { slug: "kilimani", name: "Kilimani", lat: -1.2905, lng: 36.784, radiusKm: 1.2, weight: 1.4, launch: true },
  { slug: "karen", name: "Karen", lat: -1.3197, lng: 36.7073, radiusKm: 2.5, weight: 1.0, launch: true },
  { slug: "cbd", name: "CBD", lat: -1.2864, lng: 36.8172, radiusKm: 0.9, weight: 1.2, launch: true },
  { slug: "lavington", name: "Lavington", lat: -1.2795, lng: 36.772, radiusKm: 1.2, weight: 0.9, launch: true },
  { slug: "kileleshwa", name: "Kileleshwa", lat: -1.278, lng: 36.787, radiusKm: 1.0, weight: 0.8, launch: true },
  { slug: "gigiri", name: "Gigiri", lat: -1.2335, lng: 36.8045, radiusKm: 1.2, weight: 0.7, launch: true },
  { slug: "parklands", name: "Parklands", lat: -1.261, lng: 36.818, radiusKm: 1.0, weight: 0.8, launch: true },
  { slug: "south-b-c", name: "South B/C", lat: -1.315, lng: 36.83, radiusKm: 1.5, weight: 0.6, launch: true },
];

/** Getaway destinations sit outside the city. They hold only the Getaways category. */
export const GETAWAY_AREAS: readonly AreaSeed[] = [
  { slug: "naivasha", name: "Naivasha", lat: -0.7167, lng: 36.4333, radiusKm: 6, weight: 1, launch: false },
  { slug: "nanyuki", name: "Nanyuki", lat: 0.0167, lng: 37.0667, radiusKm: 6, weight: 1, launch: false },
  { slug: "diani", name: "Diani", lat: -4.3167, lng: 39.5667, radiusKm: 4, weight: 1, launch: false },
  { slug: "maasai-mara", name: "Maasai Mara", lat: -1.4061, lng: 35.0167, radiusKm: 10, weight: 1, launch: false },
];

export const AREAS: AreaRow[] = [...LAUNCH_AREAS, ...GETAWAY_AREAS].map((a) => ({
  id: fixtureId(`area:${a.slug}`),
  city_id: NAIROBI.id,
  slug: a.slug,
  name: a.name,
  launch: a.launch,
  centre: { lat: a.lat, lng: a.lng },
  // A square around the centre stands in for the real polygon until B11 lands.
  polygon: squarePolygon(a.lat, a.lng, a.radiusKm),
}));

export function areaId(slug: string): string {
  return fixtureId(`area:${slug}`);
}

function squarePolygon(lat: number, lng: number, km: number): [number, number][] {
  const dLat = km / 111;
  const dLng = km / (111 * Math.cos((lat * Math.PI) / 180));
  return [
    [lng - dLng, lat - dLat],
    [lng + dLng, lat - dLat],
    [lng + dLng, lat + dLat],
    [lng - dLng, lat + dLat],
    [lng - dLng, lat - dLat],
  ];
}

export type CategorySlug =
  | "food"
  | "drinks"
  | "nightlife"
  | "events"
  | "hospitality"
  | "business"
  | "family"
  | "culture"
  | "wellness"
  | "getaways";

export const CATEGORY_SEEDS: readonly {
  slug: CategorySlug;
  name: string;
  launch: "mvp" | "v1";
  subcategories: readonly string[];
}[] = [
  { slug: "food", name: "Food", launch: "mvp", subcategories: ["restaurant", "cafe", "street-food", "pop-up", "bakery", "nyama-choma"] },
  { slug: "drinks", name: "Drinks", launch: "mvp", subcategories: ["bar", "wine-bar", "craft-beer", "cocktail-bar", "rooftop"] },
  { slug: "nightlife", name: "Nightlife", launch: "mvp", subcategories: ["club", "live-music", "karaoke", "comedy", "lounge"] },
  { slug: "events", name: "Events", launch: "mvp", subcategories: ["concert-venue", "arena", "festival-ground", "sports-ground"] },
  { slug: "hospitality", name: "Hospitality", launch: "mvp", subcategories: ["hotel", "brunch", "day-pass", "hotel-lounge", "staycation"] },
  { slug: "business", name: "Business", launch: "mvp", subcategories: ["conference-centre", "coworking", "expo-hall", "meetup-space"] },
  { slug: "family", name: "Family", launch: "v1", subcategories: ["kids-play", "market", "park", "family-restaurant"] },
  { slug: "culture", name: "Culture", launch: "v1", subcategories: ["gallery", "theatre", "cinema", "cultural-centre"] },
  { slug: "wellness", name: "Wellness", launch: "v1", subcategories: ["spa", "gym", "yoga-studio", "retreat"] },
  { slug: "getaways", name: "Getaways", launch: "v1", subcategories: ["lodge", "camp", "beach-hotel", "cottage"] },
];

export function categoryId(slug: string): string {
  return fixtureId(`category:${slug}`);
}

export const CATEGORIES: CategoryRow[] = CATEGORY_SEEDS.flatMap((c, i) => [
  {
    id: categoryId(c.slug),
    slug: c.slug,
    name: c.name,
    parent_id: null,
    position: i + 1,
    launch_by_city: { nairobi: c.launch },
  },
  ...c.subcategories.map((s, j) => ({
    id: categoryId(`${c.slug}/${s}`),
    slug: `${c.slug}/${s}`,
    name: titleCase(s),
    parent_id: categoryId(c.slug),
    position: j + 1,
    launch_by_city: { nairobi: c.launch },
  })),
]);

function titleCase(s: string): string {
  const t = s.replace(/-/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export const TAG_SEEDS: Record<string, readonly string[]> = {
  vibe: ["chilled", "lively", "romantic", "loud", "cosy", "fancy", "casual", "rooftop", "garden", "live-music", "sports-screens", "dancing"],
  safety: ["well-lit-entrance", "secure-parking", "women-friendly", "lgbtq-friendly", "security-at-door"],
  diet: ["vegan-options", "vegetarian-options", "halal", "no-pork", "gluten-free-options", "alcohol-free"],
  time: ["breakfast", "lunch", "after-work", "late-night", "weekend-brunch"],
  group: ["good-for-groups", "private-room", "kids-welcome", "date-night"],
  access: ["step-free", "accessible-toilet"],
  cross: ["new", "free", "outdoor", "smoking-area", "parking", "card-accepted", "m-pesa-accepted"],
};

export const TAGS: TagRow[] = Object.entries(TAG_SEEDS).flatMap(([group, slugs]) =>
  slugs.map((slug) => ({
    id: fixtureId(`tag:${slug}`),
    slug,
    group,
    status: "shared" as const,
    use_count: 0,
  })),
);

export function tagId(slug: string): string {
  return fixtureId(`tag:${slug}`);
}

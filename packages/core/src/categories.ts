/**
 * Our 10 top-level categories, from the research taxonomy
 * (knowledge/research/2026-11-29-venues-hospitality-business-discovery.md, section 2).
 * The ingest service maps source categories (Overture, OSM, partners) onto these;
 * keep this list, services/ingest/tonightly_ingest/categories.py and public.is_category() in step.
 */
export const CATEGORIES = [
  "food",
  "drinks",
  "nightlife",
  "events",
  "hospitality",
  "business",
  "family",
  "culture",
  "wellness",
  "getaways",
] as const;

export type Category = (typeof CATEGORIES)[number];

/** Everyday places that fit none of the 10 (shops, services, offices, clinics). */
export const OTHER_CATEGORY = "other";

/** What a place row can hold: one of the 10, or "other". */
export type PlaceCategory = Category | typeof OTHER_CATEGORY;

export const PLACE_CATEGORIES: readonly PlaceCategory[] = [...CATEGORIES, OTHER_CATEGORY];

export const CATEGORY_LABELS: Record<PlaceCategory, string> = {
  food: "Food",
  drinks: "Drinks",
  nightlife: "Nightlife",
  events: "Events",
  hospitality: "Stays",
  business: "Business",
  family: "Family",
  culture: "Culture",
  wellness: "Wellness",
  getaways: "Getaways",
  other: "Everyday",
};

export function isCategory(value: unknown): value is Category {
  return typeof value === "string" && (CATEGORIES as readonly string[]).includes(value);
}

export function isPlaceCategory(value: unknown): value is PlaceCategory {
  return value === OTHER_CATEGORY || isCategory(value);
}

/**
 * Offices filed under a going-out category. Importers spell them in different ways
 * ("coworking_space", "coworking space", "coworking").
 */
const OFFICE_SUBCATEGORIES = new Set(["coworking", "coworking_space", "business_center", "business_centre"]);

/**
 * Kinds of place the app does not hold: gambling and strip clubs (docs/product/27-store-age-rating.md).
 * The importers skip them, and the database lists none and gives none, whoever writes one
 * (private.is_kept_out). services/ingest/tonightly_ingest/categories.py has the same list.
 */
export const KEPT_OUT_SUBCATEGORIES: readonly string[] = [
  "casino", "casinos", "gambling", "adult_gaming_centre",
  "betting", "betting_center", "betting_centre", "betting_shop", "off_track_betting", "bookmaker", "bookmakers",
  "lottery", "lottery_vendor", "lottery_retailer",
  "adult_entertainment", "adult_entertainment_venue", "strip_club", "strip_clubs", "stripclub", "gentlemens_club",
];
const KEPT_OUT = new Set(KEPT_OUT_SUBCATEGORIES);
const subSlug = (subcategory: string | null | undefined) => (subcategory ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");

/** Whether a place of this kind is kept out of the app altogether. */
export function isKeptOut(subcategory: string | null | undefined): boolean {
  return KEPT_OUT.has(subSlug(subcategory));
}

/**
 * Whether a place belongs in going-out lists: one of the 10 categories, never "other", never an
 * office, and never a kind the app keeps out. Everything else is "Everyday" and shows only when a person asks for it. The database holds
 * the same rule (private.is_going_out); apps/api/test/contract/going-out.test.ts keeps them in step.
 */
export function isGoingOut(category: string, subcategory?: string | null): boolean {
  return isCategory(category) && !OFFICE_SUBCATEGORIES.has(subSlug(subcategory)) && !isKeptOut(subcategory);
}

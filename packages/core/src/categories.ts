/**
 * Our 10 top-level categories. Every place and event has exactly one.
 * The ingest service maps source categories (Overture, OSM, partners) onto these;
 * keep this list and services/ingest/tonightly_ingest/categories.py in step.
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

export const CATEGORY_LABELS: Record<Category, string> = {
  food: "Food",
  drinks: "Drinks",
  nightlife: "Nightlife",
  events: "Events",
  hospitality: "Stays",
  business: "Work & meet",
  family: "Family",
  culture: "Culture",
  wellness: "Wellness",
  getaways: "Getaways",
};

export function isCategory(value: unknown): value is Category {
  return typeof value === "string" && (CATEGORIES as readonly string[]).includes(value);
}

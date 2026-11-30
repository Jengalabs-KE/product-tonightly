/**
 * Criteria by venue type (docs/product/06, "Criteria by venue type"; feature G2).
 *
 * Every Take has an overall score; four criteria are optional, chosen by what is being reviewed.
 * "Authenticity" (from 2020) is optional for everything.
 */

export const CRITERION_KEYS = [
  "food",
  "drinks",
  "service",
  "vibe",
  "value",
  "performance",
  "crowd",
  "venue",
  "experience",
  "authenticity",
] as const;
export type CriterionKey = (typeof CRITERION_KEYS)[number];

export type CriteriaSet = "restaurant" | "bar" | "event" | "general";

export const CRITERIA: Record<CriteriaSet, readonly CriterionKey[]> = {
  restaurant: ["food", "service", "vibe", "value"],
  bar: ["drinks", "service", "vibe", "value"],
  event: ["performance", "crowd", "venue", "value"],
  // Not in the product doc: stays, spas, galleries and the rest have no "Food" or "Drinks".
  general: ["experience", "service", "vibe", "value"],
};

export const OPTIONAL_CRITERIA: readonly CriterionKey[] = ["authenticity"];

export const CRITERION_LABELS: Record<CriterionKey, string> = {
  food: "Food",
  drinks: "Drinks",
  service: "Service",
  vibe: "Vibe",
  value: "Value",
  performance: "Performance",
  crowd: "Crowd",
  venue: "Venue",
  experience: "Experience",
  authenticity: "Authenticity",
};

export type ReviewTarget =
  | { kind: "event" }
  | { kind: "place"; category: string; subcategory?: string | null };

const BAR_WORDS = /\b(bar|bars|lounge|club|clubs|pub|wine|beer|craft|rooftop|rooftops|cocktail|nightclub)\b/i;
const FOOD_WORDS = /\b(restaurant|restaurants|cafe|cafes|café|cafés|food|brunch|bakery|nyama|grill|eatery|street-food)\b/i;

/** Which four criteria a Take on this target uses. */
export function criteriaSetFor(target: ReviewTarget): CriteriaSet {
  if (target.kind === "event") return "event";
  const sub = target.subcategory ?? "";
  if (BAR_WORDS.test(sub)) return "bar";
  if (FOOD_WORDS.test(sub)) return "restaurant";
  switch (target.category) {
    case "food":
      return "restaurant";
    case "drinks":
    case "nightlife":
      return "bar";
    default:
      return "general";
  }
}

/** The keys a Take on this target may score: its four, plus the optional ones. */
export function allowedCriteria(set: CriteriaSet): CriterionKey[] {
  return [...CRITERIA[set], ...OPTIONAL_CRITERIA];
}

/** 1 to 5 in half steps (the slider). */
export function isHalfStep(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n) && n >= 1 && n <= 5 && Number.isInteger(n * 2);
}

export interface CriteriaProblem {
  key: string;
  message: string;
}

/** Checks a criteria object for a target's set. Returns the problems, none when it is fine. */
export function checkCriteria(set: CriteriaSet, criteria: Record<string, unknown>): CriteriaProblem[] {
  const allowed = new Set<string>(allowedCriteria(set));
  const problems: CriteriaProblem[] = [];
  for (const [key, value] of Object.entries(criteria)) {
    if (!allowed.has(key)) {
      problems.push({ key, message: `"${key}" is not a criterion here. Use: ${allowedCriteria(set).join(", ")}.` });
    } else if (!isHalfStep(value)) {
      problems.push({ key, message: "Scores go from 1 to 5 in half steps." });
    }
  }
  return problems;
}

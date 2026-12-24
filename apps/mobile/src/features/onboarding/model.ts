import type { IconName } from "../me/kit";

/**
 * Onboarding answers and the choices offered, from the prototype (design/prototype, flow 1) and
 * docs/product/11 screens 3-7. Slugs match packages/contracts (personas) and the huddle engine
 * (diets, allergens), so what is saved is what the engine filters on.
 */

export type PersonaKey = "student" | "young_professional" | "family" | "visitor";

export const PERSONAS: Array<{ key: PersonaKey; title: string; detail: string; icon: IconName; tone: "secondary" | "primary" | "accent" | "success" }> = [
  { key: "student", title: "Student", detail: "Cheap eats, late nights, campus crews", icon: "music-notes", tone: "secondary" },
  { key: "young_professional", title: "Professional", detail: "After-work drinks, dinners, business events", icon: "buildings", tone: "primary" },
  { key: "family", title: "Family", detail: "Kid-friendly brunches, weekends, staycations", icon: "users", tone: "accent" },
  { key: "visitor", title: "Visiting Nairobi", detail: "The best of the city, safely sorted", icon: "compass", tone: "success" },
];

/** Diet and faith chips. `faith` ones are saved as faith rules, the rest as diet. */
export const DIETS: Array<{ key: string; label: string; faith: boolean }> = [
  { key: "halal", label: "Halal", faith: true },
  { key: "vegetarian", label: "Vegetarian", faith: false },
  { key: "vegan", label: "Vegan", faith: false },
  { key: "jain", label: "Jain", faith: true },
  { key: "hindu_vegetarian", label: "Hindu vegetarian", faith: true },
  { key: "pescatarian", label: "Pescatarian", faith: false },
  { key: "no_pork", label: "No pork", faith: true },
  { key: "no_alcohol", label: "No alcohol", faith: false },
  { key: "kosher", label: "Kosher", faith: true },
];

export const ALLERGENS: Array<{ key: string; label: string }> = [
  { key: "peanut", label: "Peanuts" },
  { key: "tree_nut", label: "Tree nuts" },
  { key: "gluten", label: "Gluten" },
  { key: "dairy", label: "Dairy" },
  { key: "shellfish", label: "Shellfish" },
  { key: "egg", label: "Eggs" },
  { key: "soy", label: "Soy" },
  { key: "sesame", label: "Sesame" },
  { key: "fish", label: "Fish" },
];

/** The nine launch areas (packages/geo LAUNCH_AREAS; a test keeps the slugs in step). */
export const AREAS: Array<{ slug: string; name: string }> = [
  { slug: "westlands", name: "Westlands" },
  { slug: "kilimani", name: "Kilimani" },
  { slug: "lavington", name: "Lavington" },
  { slug: "karen", name: "Karen" },
  { slug: "cbd", name: "CBD" },
  { slug: "kileleshwa", name: "Kileleshwa" },
  { slug: "parklands", name: "Parklands" },
  { slug: "gigiri", name: "Gigiri" },
  { slug: "south-b-c", name: "South B/C" },
];
/** The contract allows five start areas. */
export const MAX_AREAS = 5;

/**
 * The taste pick (prototype v3 "taste", pb2): six tiles. Keys are packages/ranking TASTE_TILES ids, so
 * PUT /me/taste turns them into the starting taste the suggestion engine reads.
 */
export const TASTES: Array<{ key: string; label: string; icon: IconName }> = [
  { key: "rooftops", label: "Rooftops", icon: "buildings" },
  { key: "nyama-choma", label: "Choma", icon: "fire" },
  { key: "live-music", label: "Live music", icon: "music-notes" },
  { key: "brunch", label: "Brunch", icon: "sun-horizon" },
  { key: "gardens", label: "Gardens", icon: "fork-knife" },
  { key: "late-nights", label: "Late nights", icon: "moon-stars" },
];

/**
 * Usual spend each (v3 "taste"), as one-tap bands (whole shillings). `usual` is what is kept: the top
 * of the band, which the huddle engine reads as the everyday spend.
 */
export const BUDGET_BANDS = [
  { key: "under_1000", short: "Under 1,000", label: "Under KSh 1,000", usual: 1000 },
  { key: "1000_2000", short: "1–2,000", label: "KSh 1,000 – 2,000", usual: 2000 },
  { key: "2000_4000", short: "2–4,000", label: "KSh 2,000 – 4,000", usual: 4000 },
  { key: "4000_plus", short: "More", label: "KSh 4,000+", usual: 8000 },
] as const;
export type BudgetKey = (typeof BUDGET_BANDS)[number]["key"];

/** Most I'll spend each (v3 "three quick taps"): a cap, or no limit. */
export const SPEND_CAPS = [
  { key: "1000", label: "1,000", cap: 1000 },
  { key: "2000", label: "2,000", cap: 2000 },
  { key: "4000", label: "4,000", cap: 4000 },
  { key: "none", label: "No limit", cap: null },
] as const;
export type SpendCapKey = (typeof SPEND_CAPS)[number]["key"];

/** Can't travel to (v3). "Anywhere is fine" is the empty list. */
export const AVOID_AREAS: Array<{ key: string; label: string }> = [
  { key: "karen", label: "Karen" },
  { key: "cbd-night", label: "CBD at night" },
  { key: "ruaka", label: "Ruaka" },
];

/**
 * Food needs (v3 "three quick taps"). Health and belief facts: saved only after the C-SEN yes. Each
 * maps onto the slugs the huddle engine filters on (DIETS and ALLERGENS above).
 */
export const FOOD_NEEDS: Array<{ key: string; label: string; diet?: string[]; allergies?: string[] }> = [
  { key: "halal", label: "Halal", diet: ["halal"] },
  { key: "vegetarian", label: "Vegetarian", diet: ["vegetarian"] },
  { key: "no_pork", label: "No pork", diet: ["no_pork"] },
  { key: "nut_allergy", label: "Nut allergy", allergies: ["peanut", "tree_nut"] },
  { key: "gluten_free", label: "Gluten-free", allergies: ["gluten"] },
];

/** The diet and allergy slugs for the ticked food needs. */
export function needsToSensitive(needs: string[]): { diet: string[]; allergies: string[] } {
  const diet: string[] = [];
  const allergies: string[] = [];
  for (const n of FOOD_NEEDS.filter((x) => needs.includes(x.key))) {
    for (const d of n.diet ?? []) if (!diet.includes(d)) diet.push(d);
    for (const a of n.allergies ?? []) if (!allergies.includes(a)) allergies.push(a);
  }
  return { diet, allergies };
}

/** The food needs a saved profile already covers (each of its slugs is there). */
export function sensitiveToNeeds(s: { diet: string[]; faithRules: string[]; allergies: string[] }): string[] {
  const have = new Set([...s.diet, ...s.faithRules, ...s.allergies]);
  return FOOD_NEEDS.filter((n) => [...(n.diet ?? []), ...(n.allergies ?? [])].every((k) => have.has(k))).map((n) => n.key);
}

/**
 * What to save when these food needs are ticked and some facts are saved already (sign-up picked up again, or
 * another device). The API replaces the lists it is sent, so everything saved is kept, except a need that was wholly
 * saved and is now unticked. `needs` must start from `sensitiveToNeeds(saved)`.
 */
export function mergeNeeds(saved: { diet: string[]; faithRules: string[]; allergies: string[] } | null, needs: string[]): { diet: string[]; allergies: string[] } {
  const ticked = needsToSensitive(needs);
  if (!saved) return ticked;
  const off = needsToSensitive(sensitiveToNeeds(saved).filter((n) => !needs.includes(n)));
  const join = (had: string[], gone: string[], add: string[]) => [...new Set([...had.filter((k) => !gone.includes(k)), ...add])];
  return {
    diet: join([...saved.diet, ...saved.faithRules], off.diet, ticked.diet),
    allergies: join(saved.allergies, off.allergies, ticked.allergies),
  };
}

export interface Draft {
  /** Food needs ticked (FOOD_NEEDS keys). Memory only, never stored on the phone. */
  needs: string[];
  /** C-SEN: null until the person answers the health-facts screen. Memory only. */
  sensitiveConsent: boolean | null;
  /** A food need tapped before the yes: ticked only if the person allows. */
  pendingNeed: string | null;
  /** Null until the person picks a band; nothing is kept without a pick. */
  budget: BudgetKey | null;
  spendCap: SpendCapKey | null;
  avoid: string[];
  areas: string[];
  tastes: string[];
}

export const EMPTY_DRAFT: Draft = {
  needs: [],
  sensitiveConsent: null,
  pendingNeed: null,
  budget: null,
  spendCap: null,
  avoid: [],
  areas: [],
  tastes: [],
};

export function toggle(list: string[], key: string, max = Infinity): string[] {
  if (list.includes(key)) return list.filter((k) => k !== key);
  return list.length >= max ? list : [...list, key];
}

/** The sensitive profile body (PUT /me/sensitive), split into diet and faith rules. */
export function sensitiveBody(d: { diet: string[]; allergies: string[] }): { allergies: string[]; diet: string[]; faithRules: string[] } {
  const faith = new Set(DIETS.filter((x) => x.faith).map((x) => x.key));
  return {
    allergies: [...d.allergies],
    diet: d.diet.filter((k) => !faith.has(k)),
    faithRules: d.diet.filter((k) => faith.has(k)),
  };
}

/** Usual spend a head in minor units (cents), or null when no band was picked. */
export function spendMinor(budget: BudgetKey | null): number | null {
  const band = BUDGET_BANDS.find((b) => b.key === budget);
  return band ? band.usual * 100 : null;
}

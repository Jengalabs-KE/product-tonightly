import type { SignUpStep } from "./step";
import type { IconName } from "../me/kit";

/**
 * Onboarding answers and the choices offered, from the prototype (design/prototype, flow 1) and
 * docs/product/11 screens 3-7. Slugs match packages/contracts (personas) and the huddle engine
 * (diets, allergens), so what is saved is what the engine filters on.
 */

export type PersonaKey = "student" | "young_professional" | "family" | "visitor";

export const PERSONAS: Array<{ key: PersonaKey; title: string; detail: string; icon: IconName; tone: "secondary" | "primary" | "accent" | "success" }> = [
  { key: "student", title: "Student", detail: "Cheap eats, days out, campus crews", icon: "music-notes", tone: "secondary" },
  { key: "young_professional", title: "Professional", detail: "Lunches, dinners, business events", icon: "buildings", tone: "primary" },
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
  { key: "nyama-choma", label: "Choma", icon: "fire" },
  { key: "brunch", label: "Brunch", icon: "sun-horizon" },
  { key: "gardens", label: "Gardens", icon: "fork-knife" },
  { key: "live-music", label: "Live music", icon: "music-notes" },
  { key: "rooftops", label: "Rooftops", icon: "buildings" },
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

/** The most I'll spend, in minor units (cents). Null: no limit, or nothing picked. */
export function capMinor(cap: SpendCapKey | null): number | null {
  const c = SPEND_CAPS.find((s) => s.key === cap)?.cap ?? null;
  return c === null ? null : c * 100;
}

/** Can't travel to (v3): the launch areas, because each one kept must be an area plans can check. "Anywhere is fine" is the empty list. */
export const AVOID_AREAS = AREAS;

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

/** What a saved profile holds that no food need above stands for (added in Me): kept when the needs are saved. */
export function otherFood(s: { diet: string[]; faithRules: string[]; allergies: string[] }): { diet: string[]; allergies: string[] } {
  const shown = needsToSensitive(sensitiveToNeeds(s));
  return {
    diet: [...s.diet, ...s.faithRules].filter((k) => !shown.diet.includes(k)),
    allergies: s.allergies.filter((k) => !shown.allergies.includes(k)),
  };
}

/** The food facts on the account, as GET and PUT /me/sensitive give them. */
export type FoodFacts = { allergies: string[]; diet: string[]; faithRules: string[] };
export const NO_FOOD: FoodFacts = { allergies: [], diet: [], faithRules: [] };
export const foodFacts = (s: FoodFacts | null | undefined): FoodFacts => (s ? { allergies: s.allergies, diet: s.diet, faithRules: s.faithRules } : NO_FOOD);

/** Whether two sets of food facts are the same, in any order. */
export const sameFood = (a: FoodFacts, b: FoodFacts): boolean =>
  sameKeys(a.allergies, b.allergies) && sameKeys(a.diet, b.diet) && sameKeys(a.faithRules, b.faithRules);

/**
 * What was on the account under each need before it was ticked here: with Peanuts saved, ticking Nut allergy adds the
 * tree nuts, and taking it off again must leave the peanuts. Worked out before a save is sent.
 */
export function underOf(d: Pick<Draft, "needs" | "under">, held: FoodFacts): Record<string, string[]> {
  const have = [...held.allergies, ...held.diet, ...held.faithRules];
  const out = { ...d.under };
  for (const n of FOOD_NEEDS.filter((x) => d.needs.includes(x.key))) {
    const all = [...(n.diet ?? []), ...(n.allergies ?? [])];
    const part = all.filter((k) => have.includes(k));
    if (part.length === all.length) continue;
    if (part.length > 0) out[n.key] = part;
    else delete out[n.key];
  }
  return out;
}

/** What the account holds and no food need above stands for, in words. */
export function otherFoodWords(held: FoodFacts): string[] {
  const o = otherFood(held);
  const word = (k: string) => [...DIETS, ...ALLERGENS].find((x) => x.key === k)?.label ?? k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, " ");
  return [...o.allergies, ...o.diet].map(word);
}

export interface Draft {
  /** The food facts the account holds, as last read or saved. Null: not known, so nothing is saved over them. Memory only. */
  held: FoodFacts | null;
  /** Food needs tapped and not saved yet, kept when the page is left and opened again. Memory only. */
  tapped: string[];
  /** What the account held under a need before it was ticked here (`underOf`). Memory only. */
  under: Record<string, string[]>;
  /** Food needs ticked (FOOD_NEEDS keys). Memory only, never stored on the phone. */
  needs: string[];
  /** The food needs the account holds. Null: none sent, or a save has had no answer yet, so it is not known. Memory only. */
  savedNeeds: string[] | null;
  /** An answer on the health-facts screen was sent and nothing came back: the account may hold it. Memory only. */
  foodUnsure: boolean;
  /** The account holds a limit, or may (a save with no answer): the next save sends both, also when empty. Memory only. */
  limitsSaved: boolean;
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
  /** The sign-up page last on screen, so a sign-up closed half-way opens there again. */
  step: SignUpStep | null;
}

export const EMPTY_DRAFT: Draft = {
  held: null,
  tapped: [],
  under: {},
  needs: [],
  savedNeeds: null,
  foodUnsure: false,
  limitsSaved: false,
  sensitiveConsent: null,
  pendingNeed: null,
  budget: null,
  spendCap: null,
  avoid: [],
  areas: [],
  tastes: [],
  step: null,
};

/** Whether two lists hold the same keys, in any order. */
export const sameKeys = (a: string[], b: string[]): boolean => a.length === b.length && a.every((k) => b.includes(k));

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

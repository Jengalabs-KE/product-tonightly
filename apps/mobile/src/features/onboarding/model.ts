import type { IconName } from "@tonightly/ui-native";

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

/** Taste picks (docs/product/11 screen 6): going-out tiles across categories. */
export const TASTES: Array<{ key: string; label: string }> = [
  { key: "rooftops", label: "Rooftops" },
  { key: "live_music", label: "Live music" },
  { key: "brunch", label: "Brunch" },
  { key: "nyama_choma", label: "Nyama choma" },
  { key: "cocktails", label: "Cocktails" },
  { key: "coffee", label: "Coffee" },
  { key: "clubs", label: "Clubs" },
  { key: "comedy", label: "Comedy" },
  { key: "art_culture", label: "Art and culture" },
];

/**
 * Spend a head, as one-tap bands (whole shillings). `usual` is what is saved: the top of the band,
 * which the huddle engine reads as the everyday spend and marks places above it.
 */
export const BUDGET_BANDS = [
  { key: "under_1000", label: "Under KSh 1,000", usual: 1000 },
  { key: "1000_2500", label: "KSh 1,000 – 2,500", usual: 2500 },
  { key: "2500_5000", label: "KSh 2,500 – 5,000", usual: 5000 },
  { key: "5000_plus", label: "KSh 5,000+", usual: 10000 },
] as const;
export type BudgetKey = (typeof BUDGET_BANDS)[number]["key"];

export interface Draft {
  persona: PersonaKey | null;
  diet: string[];
  allergies: string[];
  /** C-SEN: the separate, unticked box. Null until the person answers. */
  sensitiveConsent: boolean | null;
  /** Null until the person picks a band; nothing is saved without a pick. */
  budget: BudgetKey | null;
  areas: string[];
  tastes: string[];
  skipped: Step[];
  /** Steps saved and left: a restart resumes at the first one not in here. */
  done: Step[];
}

export const STEPS = ["persona", "diet", "night", "asks"] as const;
export type Step = (typeof STEPS)[number];

export const EMPTY_DRAFT: Draft = {
  persona: null,
  diet: [],
  allergies: [],
  sensitiveConsent: null,
  budget: null,
  areas: [],
  tastes: [],
  skipped: [],
  done: [],
};

export const STEP_PATHS: Record<Step, "/persona" | "/diet" | "/night" | "/asks"> = { persona: "/persona", diet: "/diet", night: "/night", asks: "/asks" };

/** Where a person who left half-way picks up again. */
export function resumeStep(done: Step[]): Step {
  return STEPS.find((s) => !done.includes(s)) ?? "asks";
}

export function toggle(list: string[], key: string, max = Infinity): string[] {
  if (list.includes(key)) return list.filter((k) => k !== key);
  return list.length >= max ? list : [...list, key];
}

/** The sensitive profile body (PUT /me/sensitive), split into diet and faith rules. */
export function sensitiveBody(d: Pick<Draft, "diet" | "allergies">): { allergies: string[]; diet: string[]; faithRules: string[] } {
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

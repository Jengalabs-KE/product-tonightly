/**
 * Menu filters (screen 17), pure so they are tested. Allergen safety is only ever claimed from the
 * venue's own confirmed allergen list: a dish the venue has not confirmed is "not confirmed",
 * never "safe" (plan/03 and docs/product/06: the venue's word, and "always tell staff").
 */
import type { MenuItem } from "../explore/hub/routes";

export type DishSafety = "safe" | "contains" | "may_contain" | "unknown";

/**
 * The allergens a venue can confirm per dish (B20's venue page list). A person's allergy outside this
 * list can never be confirmed from a menu, so no dish is ever "safe" for it.
 */
export const CONFIRMABLE = ["peanut", "tree_nut", "gluten", "dairy", "egg", "fish", "shellfish", "soy", "sesame"] as const;

const NORMAL: Record<string, string[]> = {
  peanut: ["peanut"], peanuts: ["peanut"], groundnut: ["peanut"], groundnuts: ["peanut"],
  // "Nuts" means both kinds until the person says otherwise.
  nut: ["peanut", "tree_nut"], nuts: ["peanut", "tree_nut"], tree_nut: ["tree_nut"], tree_nuts: ["tree_nut"],
  milk: ["dairy"], dairy: ["dairy"], lactose: ["dairy"], eggs: ["egg"], egg: ["egg"], wheat: ["gluten"], gluten: ["gluten"],
  coeliac: ["gluten"], celiac: ["gluten"], coeliac_disease: ["gluten"], celiac_disease: ["gluten"],
  shellfish: ["shellfish"], crustacean: ["shellfish"], crustaceans: ["shellfish"], prawn: ["shellfish"], prawns: ["shellfish"],
  almond: ["tree_nut"], almonds: ["tree_nut"], cashew: ["tree_nut"], cashews: ["tree_nut"], walnut: ["tree_nut"], walnuts: ["tree_nut"], fish: ["fish"], soya: ["soy"], soy: ["soy"], sesame: ["sesame"],
};

const key = (a: string) => a.toLowerCase().trim().replace(/\s+allergy$/, "").replace(/[\s-]+/g, "_");

/** The confirmable allergens one allergy covers; empty when a menu can't speak to it. */
export function allergenKeys(a: string): string[] {
  const k = key(a);
  return NORMAL[k] ?? ((CONFIRMABLE as readonly string[]).includes(k) ? [k] : []);
}
export const normalAllergen = (a: string) => allergenKeys(a)[0] ?? key(a);

/**
 * The keys used to spot an allergen a dish lists. Outside the confirmable list the word itself is
 * matched, so a dish listing "mustard" still says "Contains" to someone allergic to mustard.
 */
export function matchKeys(a: string): string[] {
  const ks = allergenKeys(a);
  return ks.length ? ks : [key(a)];
}

const WORD: Record<string, string> = { peanut: "peanuts", tree_nut: "tree nuts", dairy: "dairy", egg: "eggs", gluten: "gluten", shellfish: "shellfish", fish: "fish", soy: "soy", sesame: "sesame" };
export const allergenWord = (a: string) => {
  const k = key(a);
  if (k === "nut" || k === "nuts") return "nuts";
  return WORD[normalAllergen(a)] ?? a.replace(/_/g, " ");
};

/** How one dish stands for a set of allergies. */
export function dishSafety(d: MenuItem, allergies: readonly string[]): DishSafety {
  if (!allergies.length) return "safe";
  const listed = (xs: string[]) => new Set(xs.flatMap(matchKeys));
  const has = listed(d.allergens);
  const may = listed(d.mayContain);
  const mine = allergies.map(matchKeys);
  // A listed allergen or "may contain" counts even when the venue hasn't confirmed the rest.
  if (mine.some((ks) => ks.some((k) => has.has(k)))) return "contains";
  if (mine.some((ks) => ks.some((k) => may.has(k)))) return "may_contain";
  if (!d.allergensConfirmed) return "unknown";
  // A listed word we can't read might be one of the person's allergens: never call that dish safe.
  if ([...d.allergens, ...d.mayContain].some((a) => allergenKeys(a).length === 0)) return "unknown";
  // An allergy no menu can confirm is never "safe".
  if (allergies.some((a) => allergenKeys(a).length === 0)) return "unknown";
  return "safe";
}

export type MenuFilter = { q?: string; myAllergies?: boolean; diets?: string[] };

export function filterMenu(items: readonly MenuItem[], f: MenuFilter, allergies: readonly string[]): MenuItem[] {
  // "My allergies" with no allergies known filters nothing in: never "all safe" by default.
  if (f.myAllergies && !allergies.length) return [];
  const q = f.q?.trim().toLowerCase();
  return items.filter((d) => {
    if (q && !`${d.name} ${d.section ?? ""}`.toLowerCase().includes(q)) return false;
    if (f.diets?.length && !f.diets.every((x) => d.dietLabels.map((l) => l.toLowerCase()).includes(x))) return false;
    if (f.myAllergies && dishSafety(d, allergies) !== "safe") return false;
    return true;
  });
}

/** The allergy notice on the place page: counts by safety, for the person's own allergies. */
export function allergySummary(items: readonly MenuItem[], allergies: readonly string[]) {
  const counts = { safe: 0, contains: 0, may_contain: 0, unknown: 0 };
  for (const d of items) counts[dishSafety(d, allergies)]++;
  return counts;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The allergy notice's words (prototype: "Peanuts: 6 dishes contain nuts. 18 are nut-free."). */
export function allergyNotice(c: ReturnType<typeof allergySummary>, allergies: readonly string[], dated?: string | null): string {
  const names = allergies.map(allergenWord);
  const head = names.join(", ");
  const parts = [
    c.contains + c.may_contain ? `${plural(c.contains + c.may_contain, "dish contains or may contain", "dishes contain or may contain")} ${names.length === 1 ? "them" : "one of these"}.` : null,
    c.unknown ? `${plural(c.unknown, "dish isn't", "dishes aren't")} confirmed by the venue.` : null,
    `${plural(c.safe, "dish is", "dishes are")} confirmed free.`,
    `Allergy info from the venue${dated ? `, ${dated}` : ""}. Always tell staff.`,
  ];
  return `${head.charAt(0).toUpperCase()}${head.slice(1)}: ${parts.filter(Boolean).join(" ")}`;
}

/** Sections in menu order (first seen), dishes with no section last. */
export function bySection(items: readonly MenuItem[]): Array<{ section: string; items: MenuItem[] }> {
  const out = new Map<string, MenuItem[]>();
  for (const d of items) {
    const k = d.section?.trim() || "More";
    if (!out.has(k)) out.set(k, []);
    out.get(k)!.push(d);
  }
  const list = [...out.entries()].map(([section, items]) => ({ section, items }));
  return [...list.filter((s) => s.section !== "More"), ...list.filter((s) => s.section === "More")];
}

/**
 * Menu filters (screen 17), pure so they are tested. Allergen safety is only ever claimed from the
 * venue's own confirmed allergen list: a dish the venue has not confirmed is "not confirmed",
 * never "safe" (plan/03 and docs/product/06: the venue's word, and "always tell staff").
 */
import type { MenuItem } from "../explore/hub/routes";

export type DishSafety = "safe" | "contains" | "may_contain" | "unknown";

const NORMAL: Record<string, string> = {
  peanuts: "peanut", peanut: "peanut", nuts: "tree_nut", tree_nuts: "tree_nut", tree_nut: "tree_nut", milk: "dairy", dairy: "dairy",
  lactose: "dairy", eggs: "egg", egg: "egg", wheat: "gluten", gluten: "gluten", shellfish: "shellfish", crustaceans: "shellfish",
  fish: "fish", soya: "soy", soy: "soy", sesame: "sesame", mustard: "mustard", celery: "celery", sulphites: "sulphites",
};
export const normalAllergen = (a: string) => NORMAL[a.toLowerCase().replace(/[\s-]+/g, "_")] ?? a.toLowerCase();

const WORD: Record<string, string> = { peanut: "peanuts", tree_nut: "tree nuts", dairy: "dairy", egg: "eggs", gluten: "gluten", shellfish: "shellfish", fish: "fish", soy: "soy", sesame: "sesame" };
export const allergenWord = (a: string) => WORD[normalAllergen(a)] ?? a.replace(/_/g, " ");

/** How one dish stands for a set of allergies. */
export function dishSafety(d: MenuItem, allergies: readonly string[]): DishSafety {
  if (!allergies.length) return "safe";
  if (!d.allergensConfirmed) return "unknown";
  const mine = new Set(allergies.map(normalAllergen));
  if (d.allergens.some((a) => mine.has(normalAllergen(a)))) return "contains";
  if (d.mayContain.some((a) => mine.has(normalAllergen(a)))) return "may_contain";
  return "safe";
}

export type MenuFilter = { q?: string; myAllergies?: boolean; diets?: string[] };

export function filterMenu(items: readonly MenuItem[], f: MenuFilter, allergies: readonly string[]): MenuItem[] {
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
export function allergyNotice(c: ReturnType<typeof allergySummary>, allergies: readonly string[]): string {
  const names = allergies.map(allergenWord);
  const head = names.join(", ");
  const parts = [
    c.contains + c.may_contain ? `${plural(c.contains + c.may_contain, "dish contains or may contain", "dishes contain or may contain")} ${names.length === 1 ? "them" : "one of these"}.` : "No dish lists them.",
    `${plural(c.safe, "dish is", "dishes are")} confirmed free.`,
    c.unknown ? `${plural(c.unknown, "dish isn't", "dishes aren't")} confirmed.` : null,
    "Allergy info from the venue. Always tell staff.",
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

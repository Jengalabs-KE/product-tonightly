/**
 * Menu and allergen rules (plan/03 G4: allergens are never guessed safe).
 *
 * - Only the venue marks allergens. A reading of the menu never fills `allergens`.
 * - A reading may add "may contain" risks; nothing on this page can remove one that came from the
 *   menu text. The venue can move it to "contains" or leave it.
 * - A dish is "confirmed" only when the venue ticks it after looking at every allergen.
 * - "Info verified" (the mark on the public page) needs every dish confirmed.
 */
import type { Allergen, DietLabel, DraftItem, MenuItem, PublishItem } from "./types";

export const ALLERGENS: Array<{ key: Allergen; label: string }> = [
  { key: "peanut", label: "Peanuts" },
  { key: "tree_nut", label: "Tree nuts" },
  { key: "gluten", label: "Gluten" },
  { key: "dairy", label: "Dairy" },
  { key: "egg", label: "Egg" },
  { key: "fish", label: "Fish" },
  { key: "shellfish", label: "Shellfish" },
  { key: "soy", label: "Soy" },
  { key: "sesame", label: "Sesame" },
];
export const DIETS: Array<{ key: DietLabel; label: string }> = [
  { key: "vegetarian", label: "Vegetarian" },
  { key: "vegan", label: "Vegan" },
  { key: "halal", label: "Halal" },
  { key: "jain", label: "Jain" },
];
export const allergenLabel = (a: Allergen) => ALLERGENS.find((x) => x.key === a)?.label ?? a;
export const dietLabel = (d: DietLabel) => DIETS.find((x) => x.key === d)?.label ?? d;

/** The editor's row: a published dish or a dish from a reading. */
export type EditDish = {
  key: string;
  id?: string;
  name: string;
  section: string;
  price: string;
  dietLabels: DietLabel[];
  allergens: Allergen[];
  mayContain: Allergen[];
  /** Locked risks read from the menu text. */
  lockedMayContain: Allergen[];
  confirmed: boolean;
  confidence: number | null;
  note: string | null;
};

export function fromMenuItem(i: MenuItem): EditDish {
  return {
    key: i.id,
    id: i.id,
    name: i.name,
    section: i.section ?? "",
    price: i.priceMinor === null ? "" : String(Math.round(i.priceMinor / 100)),
    dietLabels: [...i.dietLabels],
    allergens: [...i.allergens],
    mayContain: [...i.mayContain],
    lockedMayContain: [...i.mayContainFromMenu],
    confirmed: i.allergensConfirmed,
    confidence: null,
    note: null,
  };
}

/**
 * A new reading over the dishes on screen. A dish of the same name keeps its id, its checked
 * allergens and diet, and every risk it had; its locked risks are the old ones plus the reading's
 * (a reading can add a risk, never take one away). It stays checked only if the reading found no
 * risk the venue had not already marked.
 */
export function mergeReading(current: EditDish[], items: DraftItem[]): EditDish[] {
  const known = new Map(current.map((d) => [d.name.trim().toLowerCase(), d]));
  return items.map((i) => {
    const d = fromDraftItem(i);
    const was = known.get(d.name.trim().toLowerCase());
    if (!was) return d;
    const covered = i.mayContain.every((a) => was.allergens.includes(a) || was.mayContain.includes(a) || was.lockedMayContain.includes(a));
    return {
      ...d,
      ...(was.id ? { id: was.id } : {}),
      allergens: was.allergens,
      dietLabels: was.dietLabels,
      mayContain: [...new Set([...d.mayContain, ...was.mayContain])],
      lockedMayContain: [...new Set([...d.lockedMayContain, ...was.lockedMayContain])],
      confirmed: was.confirmed && covered,
    };
  });
}

export function fromDraftItem(d: DraftItem): EditDish {
  return {
    key: d.key,
    name: d.name,
    section: d.section ?? "",
    price: d.priceMinor === null ? "" : String(Math.round(d.priceMinor / 100)),
    // Suggested diet labels need the venue's tick, like everything else: start them off.
    dietLabels: [],
    allergens: [],
    mayContain: [...d.mayContain],
    lockedMayContain: [...d.mayContain],
    confirmed: false,
    confidence: d.confidence,
    note: d.note,
  };
}

/** Moving a risk to "contains" keeps it as a risk; removing a locked risk is refused. */
export function toggleAllergen(d: EditDish, a: Allergen): EditDish {
  const has = d.allergens.includes(a);
  return { ...d, allergens: has ? d.allergens.filter((x) => x !== a) : [...d.allergens, a], confirmed: false };
}

export function toggleMayContain(d: EditDish, a: Allergen): EditDish {
  if (d.lockedMayContain.includes(a)) return d;
  const has = d.mayContain.includes(a);
  return { ...d, mayContain: has ? d.mayContain.filter((x) => x !== a) : [...d.mayContain, a], confirmed: false };
}

export function toggleDiet(d: EditDish, k: DietLabel): EditDish {
  const has = d.dietLabels.includes(k);
  let next = has ? d.dietLabels.filter((x) => x !== k) : [...d.dietLabels, k];
  // Vegan dishes are vegetarian too.
  if (!has && k === "vegan" && !next.includes("vegetarian")) next = [...next, "vegetarian"];
  return { ...d, dietLabels: next, confirmed: false };
}

export type DishProblem = { key: string; text: string };

export function checkDishes(ds: EditDish[]): DishProblem[] {
  const out: DishProblem[] = [];
  if (ds.length > 400) out.push({ key: "", text: "A menu can have at most 400 dishes." });
  for (const d of ds) {
    if (!d.name.trim()) out.push({ key: d.key, text: "Give every dish a name." });
    else if (d.name.trim().length > 120) out.push({ key: d.key, text: `"${d.name.slice(0, 30)}…": keep names under 120 characters.` });
    if (d.price.trim() && !/^\d{1,7}$/.test(d.price.replace(/[,\s]/g, ""))) out.push({ key: d.key, text: `${d.name || "A dish"}: use whole shillings for the price, like 950.` });
    if (d.dietLabels.includes("vegan") && d.allergens.some((a) => a === "dairy" || a === "egg" || a === "fish" || a === "shellfish"))
      out.push({ key: d.key, text: `${d.name}: marked vegan but contains ${d.allergens.filter((a) => ["dairy", "egg", "fish", "shellfish"].includes(a)).map(allergenLabel).join(", ").toLowerCase()}.` });
    if (d.dietLabels.includes("vegetarian") && d.allergens.some((a) => a === "fish" || a === "shellfish"))
      out.push({ key: d.key, text: `${d.name}: marked vegetarian but contains fish or shellfish.` });
    // Nothing the venue marks is dropped quietly: marked but not checked blocks the save.
    if (!d.confirmed && (d.allergens.length || d.dietLabels.length))
      out.push({ key: d.key, text: `${d.name || "A dish"}: tick "Checked" to confirm what you marked, or clear it.` });
  }
  return out;
}

export function toPublish(ds: EditDish[]): PublishItem[] {
  return ds.map((d) => ({
    ...(d.id ? { id: d.id } : {}),
    name: d.name.trim(),
    section: d.section.trim() || null,
    priceMinor: d.price.trim() ? Number(d.price.replace(/[,\s]/g, "")) * 100 : null,
    dietLabels: d.confirmed ? d.dietLabels : [],
    allergens: d.confirmed ? d.allergens : [],
    // Every locked risk is always sent back: the reading's risks cannot be dropped.
    mayContain: [...new Set([...d.lockedMayContain, ...d.mayContain])],
    allergensConfirmed: d.confirmed,
  }));
}

export function menuCounts(ds: Array<{ confirmed?: boolean; allergensConfirmed?: boolean }>) {
  const total = ds.length;
  const confirmed = ds.filter((d) => d.confirmed ?? d.allergensConfirmed).length;
  return { total, confirmed, allDone: total > 0 && confirmed === total };
}

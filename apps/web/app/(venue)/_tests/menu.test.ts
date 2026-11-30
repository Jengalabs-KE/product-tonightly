import { describe, expect, it } from "vitest";
import { checkDishes, fromDraftItem, fromMenuItem, menuCounts, mergeReading, toPublish, toggleAllergen, toggleDiet, toggleMayContain } from "../_lib/menu";

const draft = { key: "d1", name: "Satay skewers", section: "Small plates", priceMinor: 75000, confidence: 0.6, dietLabels: ["halal" as const], mayContain: ["peanut" as const, "soy" as const], note: "Price was hard to read." };

describe("G4: allergens are never guessed safe", () => {
  it("a reading never fills allergens or ticks a dish, and suggested diet labels start off", () => {
    const d = fromDraftItem(draft);
    expect(d.allergens).toEqual([]);
    expect(d.confirmed).toBe(false);
    expect(d.dietLabels).toEqual([]);
    expect(d.lockedMayContain).toEqual(["peanut", "soy"]);
  });
  it("a risk read from the menu cannot be removed, only moved to contains", () => {
    let d = fromDraftItem(draft);
    d = toggleMayContain(d, "peanut");
    expect(d.mayContain).toContain("peanut");
    d = toggleMayContain(d, "sesame");
    expect(d.mayContain).toContain("sesame");
    d = toggleMayContain(d, "sesame");
    expect(d.mayContain).not.toContain("sesame");
    d = toggleAllergen(d, "peanut");
    expect(d.allergens).toEqual(["peanut"]);
  });
  it("marks on an unchecked dish block the save instead of being dropped", () => {
    const d = { ...fromDraftItem(draft), name: "Satay", allergens: ["peanut" as const] };
    expect(checkDishes([d]).map((p) => p.text)).toEqual(['Satay: tick "Checked" to confirm what you marked, or clear it.']);
    expect(checkDishes([{ ...d, allergens: [], dietLabels: ["halal" as const] }])).toHaveLength(1);
    expect(checkDishes([{ ...d, confirmed: true }])).toEqual([]);
  });
  it("a new reading keeps the old dish's id, checked marks and every locked risk (it can only add)", () => {
    const old = fromMenuItem({ id: "i1", name: "Satay skewers", section: null, priceMinor: 70000, dietLabels: ["halal"], allergens: ["peanut"], mayContain: ["sesame", "egg"], mayContainFromMenu: ["sesame"], allergensConfirmed: true });
    const [m] = mergeReading([old], [{ ...draft, mayContain: ["soy"] }]);
    expect(m!.id).toBe("i1");
    expect(m!.lockedMayContain.sort()).toEqual(["sesame", "soy"]);
    expect(m!.mayContain.sort()).toEqual(["egg", "sesame", "soy"]);
    expect(m!.allergens).toEqual(["peanut"]);
    // The reading found soy, which the venue had not marked: check again.
    expect(m!.confirmed).toBe(false);
    expect(toggleMayContain(m!, "sesame").mayContain).toContain("sesame");
    const [same] = mergeReading([old], [{ ...draft, mayContain: ["peanut"] }]);
    expect(same!.confirmed).toBe(true);
  });
  it("a reading never drops a dish: ones it did not find stay, flagged, with their locks", () => {
    const saved = fromMenuItem({ id: "i9", name: "Chicken Tikka", section: "Mains", priceMinor: 120000, dietLabels: [], allergens: [], mayContain: ["dairy"], mayContainFromMenu: ["dairy"], allergensConfirmed: true });
    const out = mergeReading([saved], [{ ...draft, name: "Chicken Tika", mayContain: [] }]);
    expect(out.map((d) => [d.name, d.notInReading ?? false])).toEqual([["Chicken Tika", false], ["Chicken Tikka", true]]);
    expect(out[1]!.lockedMayContain).toEqual(["dairy"]);
  });
  it("two read dishes of one name never share a saved dish's id", () => {
    const chips = fromMenuItem({ id: "i1", name: "Chips", section: "Sides", priceMinor: 30000, dietLabels: [], allergens: [], mayContain: [], mayContainFromMenu: [], allergensConfirmed: false });
    const out = mergeReading([chips], [{ ...draft, key: "a", name: "Chips", section: "Kids", mayContain: [] }, { ...draft, key: "b", name: "chips", section: "Sides", mayContain: [] }]);
    expect(out.map((d) => d.id ?? null)).toEqual([null, "i1"]);
  });
  it("publishing always sends the menu's risks back, and marks only for checked dishes", () => {
    const d = { ...fromDraftItem(draft), mayContain: [], allergens: ["peanut" as const] };
    const [unchecked] = toPublish([d]);
    expect(unchecked!.mayContain.sort()).toEqual(["peanut", "soy"]);
    expect(unchecked!.allergens).toEqual([]);
    expect(unchecked!.allergensConfirmed).toBe(false);
    const [checked] = toPublish([{ ...d, confirmed: true }]);
    expect(checked!.allergens).toEqual(["peanut"]);
    expect(checked!.allergensConfirmed).toBe(true);
    expect(checked!.priceMinor).toBe(75000);
  });
  it("any change to a dish's labels clears its tick", () => {
    const d = { ...fromDraftItem(draft), confirmed: true };
    expect(toggleAllergen(d, "egg").confirmed).toBe(false);
    expect(toggleDiet(d, "vegan").confirmed).toBe(false);
    expect(toggleMayContain(d, "egg").confirmed).toBe(false);
  });
  it("vegan brings vegetarian, and contradictions are caught", () => {
    const d = toggleDiet(fromDraftItem(draft), "vegan");
    expect(d.dietLabels.sort()).toEqual(["vegan", "vegetarian"]);
    expect(checkDishes([toggleAllergen(d, "dairy")])[0]!.text).toMatch(/vegan but contains dairy/);
    expect(checkDishes([{ ...fromDraftItem(draft), name: "" }])[0]!.text).toMatch(/name/);
    expect(checkDishes([{ ...fromDraftItem(draft), price: "7.50" }])[0]!.text).toMatch(/whole shillings/);
  });
  it("published dishes keep their locked risks when edited again", () => {
    const d = fromMenuItem({ id: "i1", name: "Kulfi", section: null, priceMinor: null, dietLabels: [], allergens: ["dairy"], mayContain: ["tree_nut"], mayContainFromMenu: ["tree_nut"], allergensConfirmed: true });
    expect(toggleMayContain(d, "tree_nut").mayContain).toEqual(["tree_nut"]);
    expect(menuCounts([{ confirmed: true }, { confirmed: false }])).toEqual({ total: 2, confirmed: 1, allDone: false });
    expect(menuCounts([]).allDone).toBe(false);
  });
});

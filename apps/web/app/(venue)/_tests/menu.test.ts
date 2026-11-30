import { describe, expect, it } from "vitest";
import { checkDishes, fromDraftItem, fromMenuItem, menuCounts, toPublish, toggleAllergen, toggleDiet, toggleMayContain } from "../_lib/menu";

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
  it("publishing always sends the menu's risks back, and allergens only for checked dishes", () => {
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

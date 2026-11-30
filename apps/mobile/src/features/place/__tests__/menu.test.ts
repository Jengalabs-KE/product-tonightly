import { describe, expect, it } from "vitest";
import type { MenuItem } from "../../explore/hub/routes";
import { allergyNotice, allergySummary, bySection, dishSafety, filterMenu } from "../menu";

const dish = (name: string, o: Partial<MenuItem> = {}): MenuItem => ({
  id: name, name, section: "Mains", priceMinor: 100000, currency: "KES", dietLabels: [], allergens: [], mayContain: [], allergensConfirmed: true, ...o,
});
const menu = [
  dish("Groundnut stew", { allergens: ["peanut"] }),
  dish("Pilau", { dietLabels: ["vegetarian", "halal"] }),
  dish("Satay", { mayContain: ["peanuts"] }),
  dish("Chapati", { allergensConfirmed: false, section: null, dietLabels: ["vegan", "vegetarian"] }),
];

describe("menu safety", () => {
  it("only calls a dish safe when the venue confirmed its allergens", () => {
    expect(dishSafety(menu[0]!, ["peanut"])).toBe("contains");
    expect(dishSafety(menu[1]!, ["peanut"])).toBe("safe");
    expect(dishSafety(menu[2]!, ["peanut"])).toBe("may_contain"); // "peanuts" and "peanut" are the same allergen
    expect(dishSafety(menu[3]!, ["peanut"])).toBe("unknown");
  });
  it("never calls a dish safe for an allergy a venue can't confirm", () => {
    expect(dishSafety(menu[1]!, ["mustard"])).toBe("unknown");
    expect(dishSafety(menu[1]!, ["kiwi", "peanut"])).toBe("unknown");
    expect(filterMenu(menu, { myAllergies: true }, ["mustard"])).toEqual([]);
  });
  it("says Contains for a listed allergen outside the confirmable list, never just 'not confirmed'", () => {
    expect(dishSafety(dish("Honey mustard wings", { allergens: ["Mustard"] }), ["mustard"])).toBe("contains");
    expect(dishSafety(dish("Fruit salad", { mayContain: ["kiwi"], allergensConfirmed: false }), ["Kiwi allergy"])).toBe("may_contain");
    expect(dishSafety(dish("Plain rice"), ["mustard"])).toBe("unknown");
    expect(allergySummary([dish("Honey mustard wings", { allergens: ["mustard"] }), dish("Plain rice")], ["mustard"])).toEqual({ safe: 0, contains: 1, may_contain: 0, unknown: 1 });
  });
  it("reads coeliac as gluten", () => {
    expect(dishSafety(dish("Bread", { allergens: ["wheat"] }), ["coeliac"])).toBe("contains");
    expect(dishSafety(dish("Pilau"), ["Coeliac disease"])).toBe("safe");
  });
  it('reads "nuts" as both kinds and "peanut allergy" as peanut', () => {
    expect(dishSafety(menu[0]!, ["nuts"])).toBe("contains");
    expect(dishSafety(dish("Almond cake", { allergens: ["tree_nut"] }), ["Nuts"])).toBe("contains");
    expect(dishSafety(menu[0]!, ["Peanut allergy"])).toBe("contains");
    expect(dishSafety(menu[1]!, ["nuts"])).toBe("safe");
  });
  it("a dish listing a word we can't read is never safe", () => {
    expect(dishSafety(dish("Prawn curry", { allergens: ["crustacean"] }), ["shellfish"])).toBe("contains");
    expect(dishSafety(dish("Mystery", { allergens: ["lupin"] }), ["peanut"])).toBe("unknown");
    expect(dishSafety(dish("Cake", { mayContain: ["almonds"] }), ["tree nut"])).toBe("may_contain");
  });
  it("counts a listed may-contain even when the venue hasn't confirmed the rest", () => {
    expect(dishSafety(dish("Stew", { allergensConfirmed: false, mayContain: ["sesame"] }), ["sesame"])).toBe("may_contain");
  });
  it("my allergies with no allergies known shows nothing rather than everything", () => {
    expect(filterMenu(menu, { myAllergies: true }, [])).toEqual([]);
  });
  it("my allergies hides everything that isn't confirmed safe", () => {
    expect(filterMenu(menu, { myAllergies: true }, ["peanut"]).map((d) => d.name)).toEqual(["Pilau"]);
  });
  it("diet chips and search narrow the list", () => {
    expect(filterMenu(menu, { diets: ["vegetarian"] }, []).map((d) => d.name)).toEqual(["Pilau", "Chapati"]);
    expect(filterMenu(menu, { q: "sat" }, []).map((d) => d.name)).toEqual(["Satay"]);
  });
  it("counts and words the notice", () => {
    const c = allergySummary(menu, ["peanut"]);
    expect(c).toEqual({ safe: 1, contains: 1, may_contain: 1, unknown: 1 });
    expect(allergyNotice(c, ["peanut"], "3 days ago")).toBe("Peanuts: 2 dishes contain or may contain them. 1 dish isn't confirmed by the venue. 1 dish is confirmed free. Allergy info from the venue, 3 days ago. Always tell staff.");
    // All unconfirmed: it leads with that, never "no dish lists them".
    expect(allergyNotice({ safe: 0, contains: 0, may_contain: 0, unknown: 4 }, ["peanut"])).toBe("Peanuts: 4 dishes aren't confirmed by the venue. 0 dishes are confirmed free. Allergy info from the venue. Always tell staff.");
  });
  it("puts dishes with no section last", () => {
    expect(bySection(menu).map((s) => s.section)).toEqual(["Mains", "More"]);
  });
});

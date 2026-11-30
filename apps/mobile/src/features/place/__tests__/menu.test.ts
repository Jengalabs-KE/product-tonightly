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
    expect(allergyNotice(c, ["peanut"])).toBe("Peanuts: 2 dishes contain or may contain them. 1 dish is confirmed free. 1 dish isn't confirmed. Allergy info from the venue. Always tell staff.");
  });
  it("puts dishes with no section last", () => {
    expect(bySection(menu).map((s) => s.section)).toEqual(["Mains", "More"]);
  });
});

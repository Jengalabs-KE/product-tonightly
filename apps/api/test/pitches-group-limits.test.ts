/**
 * The group's limits as ONE set (plan row pbp64): made from every member who is in, for the search's
 * first cut, with nothing in it that says whose it is. No database. Made-up people only.
 */
import type { Member } from "@tonightly/huddle-engine";
import { describe, expect, it } from "vitest";
import { groupLimitsOf } from "../src/modules/pitches/candidates";

const person = (id: string, over: Partial<Member> = {}): Member => ({ id, joinedAt: 0, diets: [], allergies: [], taste: {}, is18Plus: true, ...over });

describe("groupLimitsOf", () => {
  it("is empty for a group with no limits", () => {
    expect(groupLimitsOf([person("a"), person("b")])).toEqual({ diet: [], allergies: [], noAlcohol: false, cantTravelAreaIds: [] });
  });

  it("joins every member's diet, allergy and no-alcohol into one set", () => {
    const l = groupLimitsOf([
      person("a", { diets: ["halal"], allergies: ["tree_nut"] }),
      person("b", { diets: ["vegan", "no_alcohol"], allergies: ["peanut", "tree_nut"] }),
      person("c", { notTonight: ["alcohol"] }),
    ]);
    expect(l.diet).toEqual(["halal", "vegan"]);
    expect(l.allergies).toEqual(["peanut", "tree nut"]);
    expect(l.noAlcohol).toBe(true);
  });

  it("takes the lowest budget cap, and leaves age to the engine", () => {
    const l = groupLimitsOf([person("a", { budget: { cap: 3000 } }), person("b", { budget: { cap: 1800.4, usual: 900 } }), person("c", { is18Plus: false })]);
    expect(l.budgetMaxKes).toBe(1800);
    // Someone who has not declared 18+ must not turn the search's "18+ likely" guess on for the whole group.
    expect(l.ageYears).toBeUndefined();
    expect(groupLimitsOf([person("a", { budget: { usual: 900 } })]).budgetMaxKes).toBeUndefined();
  });

  it("joins every member's no-go areas into one set, with nothing that says whose", () => {
    const l = groupLimitsOf([person("a", { cantTravelTo: ["area-2", "area-1"] }), person("b", { cantTravelTo: ["area-2"] }), person("c")]);
    expect(l.cantTravelAreaIds).toEqual(["area-1", "area-2"]);
  });

  it("leaves out diet words the search does not know (the engine still checks them) and says them the search's way", () => {
    expect(groupLimitsOf([person("a", { diets: ["pescatarian", "no_pork", "jain"] })]).diet).toEqual(["vegetarian"]);
  });

  it("keeps no member in it: the same set comes out whoever holds the need, and nothing but the set's own fields", () => {
    const a = groupLimitsOf([person("amani-id", { diets: ["halal"] }), person("brian-id")]);
    const b = groupLimitsOf([person("brian-id"), person("chebet-id", { diets: ["halal"] })]);
    expect(a).toEqual(b);
    expect(Object.keys(a).sort()).toEqual(["allergies", "cantTravelAreaIds", "diet", "noAlcohol"]);
    expect(JSON.stringify(a)).not.toMatch(/amani|brian|chebet|-id/);
  });

  it("is empty for a plan with nobody in yet", () => {
    expect(groupLimitsOf([])).toEqual({ diet: [], allergies: [], cantTravelAreaIds: [], noAlcohol: false });
  });
});

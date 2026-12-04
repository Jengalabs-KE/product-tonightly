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
    expect(groupLimitsOf([person("a"), person("b")])).toEqual({ diet: [], allergies: [], noAlcohol: false });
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

  it("takes the lowest budget cap, and an age limit when anyone has not said they are 18", () => {
    const l = groupLimitsOf([person("a", { budget: { cap: 3000 } }), person("b", { budget: { cap: 1800.4, usual: 900 } }), person("c", { is18Plus: false })]);
    expect(l.budgetMaxKes).toBe(1800);
    expect(l.ageYears).toBe(17);
    expect(groupLimitsOf([person("a", { budget: { usual: 900 } })]).budgetMaxKes).toBeUndefined();
    expect(groupLimitsOf([person("a", { is18Plus: true })]).ageYears).toBeUndefined();
  });

  it("leaves out diet words the search does not know (the engine still checks them) and says them the search's way", () => {
    expect(groupLimitsOf([person("a", { diets: ["pescatarian", "no_pork", "jain"] })]).diet).toEqual(["vegetarian"]);
  });

  it("keeps no member in it: the same set comes out whoever holds the need, and nothing but the set's own fields", () => {
    const a = groupLimitsOf([person("amani-id", { diets: ["halal"] }), person("brian-id")]);
    const b = groupLimitsOf([person("brian-id"), person("chebet-id", { diets: ["halal"] })]);
    expect(a).toEqual(b);
    expect(Object.keys(a).sort()).toEqual(["allergies", "diet", "noAlcohol"]);
    expect(JSON.stringify(a)).not.toMatch(/amani|brian|chebet|-id/);
  });

  it("is empty for a plan with nobody in yet, rather than an age limit for no one", () => {
    expect(groupLimitsOf([])).toEqual({ diet: [], allergies: [], noAlcohol: false });
  });
});

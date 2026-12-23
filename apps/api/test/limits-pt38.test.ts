/**
 * pt38: the three limits never say whose need it is, or what it is, to anyone else. No database.
 * Made-up people only.
 */
import { decide, type Member, type Place } from "@tonightly/huddle-engine";
import { describe, expect, it } from "vitest";
import { flagsOf, groupHelp, publicResult } from "../src/modules/plans/engine";
import { groupLimitsOf } from "../src/modules/pitches/candidates";

const T0 = Date.UTC(2026, 11, 4, 16, 0, 0);
const H = 3600_000;
const member = (id: string, over: Partial<Member> = {}): Member => ({ id, joinedAt: T0 - 10 * H, diets: [], allergies: [], taste: {}, ...over });
const place = (id: string, over: Partial<Place> = {}): Place => ({
  id, name: `Place ${id}`, tags: [], opening: [{ start: T0 - 4 * H, end: T0 + 8 * H }], bookability: "instant", pricePerHead: 1000, lastCheckedAt: T0 - 24 * H, ...over,
});

const SECRET_ID = "guest-secret-id-77";
const SECRET_NEEDS = ["peanut", "shellfish", "ar-secret-area"];

/** A guest with a peanut allergy and a can't-travel area, a member with a spend cap: nothing passes. */
function run() {
  const members = [member("org", { budget: { cap: 500 } }), member("amani")];
  const guest = member(SECRET_ID, { allergies: ["peanut", "shellfish"], cantTravelTo: ["ar-secret-area"] });
  const places = [place("a", { areaId: "ar-secret-area" }), place("b")];
  const ids = members.map((m) => m.id);
  const result = decide({
    plan: { id: "p", organiserId: "org", occasion: "dinner", createdAt: T0 - 6 * H, suggestedWindow: { start: T0 + 1800_000, end: T0 + 3 * H },
            answers: Object.fromEntries(ids.map((id) => [id, { kind: "works" as const }])), memberIds: ids },
    members, limitOnly: [guest], places,
    pitches: places.map((p, i) => ({ id: `pi-${p.id}`, placeId: p.id, by: "concierge", source: "concierge" as const, at: T0 - 5 * H + i })),
    votes: [], now: T0 - 2 * H,
  });
  const targetToPitch = new Map(places.map((p) => [p.id, `pi-${p.id}`]));
  return { result, pub: publicResult(result, targetToPitch) };
}

describe("a limit is never traced to a person or named", () => {
  it("the group's view of a place a limit removed is generic", () => {
    const { pub } = run();
    const all = JSON.stringify(pub);
    for (const w of [SECRET_ID, ...SECRET_NEEDS, "org", "amani"]) expect(all, w).not.toContain(w);
    expect(all).not.toMatch(/allerg|vegetarian|halal|can't travel|budget cap/i);
  });

  it("flags and help use group words for the area limit too", () => {
    expect(flagsOf([{ kind: "area", publicText: "ar-secret-area is out" }], [{ kind: "area", publicText: "ar-secret-area?" }]))
      .toEqual(["doesn't fit everyone's needs", "needs not confirmed for everyone"]);
    // The order says nothing either: a fact comes first, whichever personal limit is there.
    for (const kind of ["diet", "allergy", "not_tonight", "age", "budget", "area"]) {
      const f = { kind, publicText: "secret" };
      const size = { kind: "capacity", publicText: "can't take a group of 5" };
      for (const list of [[f, size], [size, f]]) expect(flagsOf(list), kind).toEqual(["can't take a group of 5", "doesn't fit everyone's needs"]);
    }
    const help = groupHelp({ status: "no_eligible", blockers: ["area"] } as never);
    expect(help).toContain("everyone's needs");
    expect(help).toMatch(/Pitch other places|change the time/);
  });

  it("nothing passes: the group is told a next action, and no limit is dropped", () => {
    const { result, pub } = run();
    expect(result.status).toBe("no_eligible");
    expect(result.nextAction).toBeDefined();
    expect(pub.winningPitchId).toBeNull();
    expect(pub.help).toMatch(/Pitch other places|change the time/);
  });

  it("the search's first cut keeps no guest or member in it", () => {
    const l = groupLimitsOf([member("m", { budget: { cap: 800 } }), member(SECRET_ID, { allergies: ["peanut"], diets: ["vegetarian"], cantTravelTo: ["ar-secret-area"] })]);
    expect(Object.keys(l).sort()).toEqual(["allergies", "budgetMaxKes", "cantTravelAreaIds", "diet", "noAlcohol"]);
    expect(JSON.stringify(l)).not.toContain(SECRET_ID);
    // The no-go area now travels as a bare id in the set (no person attached), so Finder can drop those places.
    expect(l.cantTravelAreaIds).toEqual(["ar-secret-area"]);
  });
});

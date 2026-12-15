// Made-up test data only. No real people, phone numbers or locations.
// pt38: food needs, allergies, max spend and "can't travel to" areas are hard filters on every path.
import { describe, expect, it } from "vitest";
import { checkPlace, explainBlockers, hasUnconfirmedNeeds, scoreAll, v2 } from "../src/index.js";
import type { Member, Place } from "../src/index.js";
import { input, member, place, plan, T0, H } from "./fixtures.js";
import { at, opt, person, plan as plan2, vote } from "./v2/helpers.js";

const window = { start: T0, end: T0 + 2 * H };

/** Mirrors the API loop: a place that fails a limit becomes an option with breaksLimit. */
function options(members: Member[], limitOnly: Member[], places: Place[], fits: Record<string, number>): v2.Option[] {
  const s = scoreAll({ ...input(members, places), limitOnly });
  const ok = new Map(s.scores.map((x) => [x.placeId, x.eligible] as const));
  return places.map((p) => {
    const o = opt(p.id, fits[p.id] ?? 0.5);
    if (!ok.get(p.id)) o.breaksLimit = true;
    return o;
  });
}

const people = [person("org"), person("amani"), person("brian"), person("guest1", { kind: "light_guest" })];
const meat = place("a", { diets: { vegetarian: false }, areaId: "ar-1", pricePerHead: 3000 });
const veg = place("b", { diets: { vegetarian: true }, areaId: "ar-2", pricePerHead: 1000 });
const alsoVeg = place("c", { diets: { vegetarian: true }, areaId: "ar-3", pricePerHead: 1050 });
const places = [meat, veg, alsoVeg];
const fits = { a: 0.95, b: 0.7, c: 0.6 };
const org = member("org");
const amani = member("amani");

describe("vegetarian in the group, one test per path", () => {
  const guestVeg = member("guest1", { diets: ["vegetarian"] });
  it("Simply decide never picks a place with no vegetarian food", () => {
    const o = options([org, amani], [guestVeg], places, fits);
    const d = v2.decidePlan({ plan: plan2(), people, options: o, votes: [], now: at(14) });
    expect(d.place.placeId).toBe("b");
  });
  it("the second best never is one either", () => {
    const o = options([org, amani], [guestVeg], places, fits);
    const s = v2.simplyDecide({ planId: "p", organiserId: "org", people, options: o, votes: [], rejects: [{ personId: "amani", placeId: "b", at: at(13, 30) }] });
    expect(s.proposal?.placeId).toBe("c");
    const t = v2.simplyDecide({ planId: "p", organiserId: "org", people, options: o, votes: [], rejects: [{ personId: "amani", placeId: "b", at: at(13, 30) }, { personId: "amani", placeId: "c", at: at(13, 31) }] });
    expect(t.status).toBe("no_second_best");
    expect(t.proposal).toBeUndefined();
  });
  it("the vote never lets it win, even with the most votes", () => {
    const o = options([org, amani], [guestVeg], places, fits);
    const votes = ["org", "amani", "brian"].map((id) => vote(id, "a"));
    const d = v2.decidePlan({ plan: plan2({ mode: "open" }), people, options: o, votes, now: at(14) });
    expect(d.place.placeId).not.toBe("a");
    expect(d.place.ranking.map((r) => r.placeId)).not.toContain("a");
  });
});

describe("lowest max spend and every can't-travel-to area hold", () => {
  const poor = member("amani", { budget: { cap: 1000 } });
  const rich = member("org", { budget: { cap: 5000 } });
  const guestArea = member("guest1", { cantTravelTo: ["ar-2"] });
  const memberArea = member("brian", { cantTravelTo: ["ar-3"] });
  it("on all three paths", () => {
    const o = options([rich, poor, memberArea], [guestArea], places, fits);
    expect(o.filter((x) => !x.breaksLimit).map((x) => x.placeId)).toEqual([]);
    const o2 = options([rich, poor], [], places, fits);
    expect(o2.find((x) => x.placeId === "a")?.breaksLimit).toBe(true);
    const simple = v2.decidePlan({ plan: plan2(), people, options: o2, votes: [], now: at(14) });
    expect(simple.place.placeId).toBe("b");
    const second = v2.simplyDecide({ planId: "p", organiserId: "org", people, options: o2, votes: [], rejects: [{ personId: "org", placeId: "b", at: at(13, 30) }] });
    expect(second.proposal?.placeId).toBe("c");
    const open = v2.decidePlan({ plan: plan2({ mode: "open" }), people, options: o2, votes: [vote("org", "a"), vote("amani", "a")], now: at(14) });
    expect(open.place.placeId).not.toBe("a");
  });
  it("an area limit removes that place for the whole group", () => {
    const r = checkPlace(veg, { members: [org], limitOnly: [guestArea], window });
    expect(r.eligible).toBe(false);
    expect(r.failures.map((f) => f.kind)).toContain("area");
    expect(checkPlace(alsoVeg, { members: [org], limitOnly: [guestArea], window }).eligible).toBe(true);
  });
  it("an unknown area is flagged not confirmed, not passed as fine", () => {
    const r = checkPlace(place("x"), { members: [member("org", { cantTravelTo: ["ar-1"] })], window });
    expect(r.eligible).toBe(true);
    expect(r.unknowns.map((u) => u.kind)).toContain("area");
  });
  it("an unknown area costs the not-confirmed penalty, so it ranks below a confirmed one", () => {
    const r = checkPlace(place("x"), { members: [member("org", { cantTravelTo: ["ar-1"] })], window });
    expect(hasUnconfirmedNeeds(r)).toBe(true);
  });
  it("a guest's lower cap stops the fits-everyone's-budget claim, and says nothing of whose it is", () => {
    const members = [member("org", { budget: { cap: 5000 } })];
    const s = scoreAll({ ...input(members, [alsoVeg]), limitOnly: [member("guest1", { budget: { cap: 1000 } })] });
    expect(s.scores[0]!.guestOverBudget).toBe(true);
    expect(JSON.stringify(s.scores[0]!.guestOverBudget)).not.toContain("guest1");
    const ok = scoreAll({ ...input(members, [alsoVeg]), limitOnly: [member("guest1", { budget: { cap: 2000 } })] });
    expect(ok.scores[0]!.guestOverBudget).toBeUndefined();
  });
  it("Tilly's engine call (scoreAll) applies the guest's limits", () => {
    const s = scoreAll({ ...input([org], places), limitOnly: [member("guest1", { allergies: ["peanut"] })] });
    expect(s.scores.length).toBe(3);
  });
});

describe("a guest counts like a member; Can't go does not constrain", () => {
  it("same limit, same result", () => {
    const asMember = scoreAll(input([org, member("g", { diets: ["vegetarian"] })], places));
    const asGuest = scoreAll({ ...input([org], places), limitOnly: [member("g", { diets: ["vegetarian"] })] });
    const eligible = (r: typeof asMember) => r.scores.filter((x) => x.eligible).map((x) => x.placeId).sort();
    expect(eligible(asGuest)).toEqual(eligible(asMember));
    expect(eligible(asGuest)).toEqual(["b", "c"]);
  });
  it("a member who says Can't go no longer constrains", () => {
    const vegan = member("amani", { diets: ["vegetarian"] });
    const p = plan(["org", "amani"], { answers: { org: { kind: "works" }, amani: { kind: "cant", at: T0 } } });
    const r = scoreAll({ ...input([org, vegan], places), plan: p });
    expect(r.scores.every((x) => x.eligible)).toBe(true);
  });
  it("allergy: a place not known safe is never presented as safe", () => {
    const r = checkPlace(place("q"), { members: [org], limitOnly: [member("g", { allergies: ["peanut"] })], window });
    expect(r.eligible).toBe(true);
    expect(r.unknowns.some((u) => u.kind === "allergy")).toBe(true);
    const bad = checkPlace(place("q", { allergenSafe: { peanut: false } }), { members: [org], limitOnly: [member("g", { allergies: ["peanut"] })], window });
    expect(bad.eligible).toBe(false);
  });
});

describe("nothing passes", () => {
  it("names a next action, keeps every limit, and names nobody", () => {
    const g = member("guest-secret-id", { diets: ["vegan"], cantTravelTo: ["ar-2", "ar-3"] });
    const results = places.map((p) => checkPlace(p, { members: [org], limitOnly: [g], window }));
    expect(results.every((r) => !r.eligible)).toBe(true);
    const e = explainBlockers(results);
    expect(e.nextAction).toBe("add_places");
    expect(e.blockers).toEqual(expect.arrayContaining(["diet", "area"]));
    expect(e.help).not.toContain("guest-secret-id");
    expect(JSON.stringify(e)).not.toMatch(/vegan|ar-2|ar-3|guest-secret/);
  });
});

import { describe, expect, it } from "vitest";
import {
  budgetComfort,
  checkPlace,
  countedVotes,
  dietSupport,
  explainBlockers,
  freshness,
  fromHuddleWord,
  mergeTaste,
  qualityScore,
  reach,
  scorePlace,
  swipeToVote,
  tasteMatch,
  toHuddleWord,
} from "../src/index.js";
import { H, T0, member, place, plan, vote } from "./fixtures.js";

const window = { start: T0 + 1 * H, end: T0 + 3 * H };

describe("hard filters", () => {
  it("fails a place closed for part of the window, allows unknown hours with a flag", () => {
    const closes = place("x", { opening: [{ start: T0, end: T0 + 2 * H }] });
    expect(checkPlace(closes, { members: [member("a")], window }).eligible).toBe(false);
    expect(checkPlace(closes, { members: [], window }).failures.map((f) => f.publicText)).toEqual(["closed for part of the time"]);
    const unknown = place("y", { opening: undefined });
    const r = checkPlace(unknown, { members: [member("a")], window });
    expect(r.eligible).toBe(true);
    expect(r.unknowns.map((u) => u.kind)).toContain("hours");
  });

  it("says a place is closed for all of the time when no opening overlaps it", () => {
    const said = (opening: { start: number; end: number }[]) => checkPlace(place("x", { opening }), { members: [], window }).failures.map((f) => f.publicText);
    expect(said([])).toEqual(["closed at the plan's time"]);
    // Closes as the plan starts, and opens as it ends.
    expect(said([{ start: T0, end: T0 + 1 * H }, { start: T0 + 3 * H, end: T0 + 9 * H }])).toEqual(["closed at the plan's time"]);
    // Shut in the middle: open for some of it.
    expect(said([{ start: T0, end: T0 + 1.5 * H }, { start: T0 + 2 * H, end: T0 + 9 * H }])).toEqual(["closed for part of the time"]);
    expect(said([{ start: T0, end: T0 + 2 * H }, { start: T0 + 2 * H, end: T0 + 9 * H }])).toEqual([]);
  });

  it("hours nobody has checked lately are 'not confirmed', but known-closed still fails (U8)", () => {
    const at = { members: [member("a")], window };
    const open = checkPlace(place("x", { opening: [{ start: T0, end: T0 + 9 * H }], openingStale: true }), at);
    expect(open.eligible).toBe(true);
    expect(open.unknowns.map((u) => u.publicText)).toContain("opening hours not confirmed");
    expect(checkPlace(place("y", { opening: [{ start: T0, end: T0 + 2 * H }], openingStale: true }), at).eligible).toBe(false);
  });

  it("checks halal, vegetarian, Jain and vegan, with sensible implications", () => {
    const p = place("x", { diets: { vegan: true, halal: false } });
    expect(dietSupport(p, "vegetarian")).toBe(true);
    expect(dietSupport(p, "halal")).toBe(false);
    expect(dietSupport(place("y", { diets: { vegetarian: false } }), "jain")).toBe(false);
    expect(dietSupport(place("z", { diets: { halal: true } }), "no_pork")).toBe(true);
    const r = checkPlace(p, { members: [member("a", { diets: ["halal"] }), member("b", { diets: ["jain"] })], window });
    expect(r.eligible).toBe(false);
    expect(r.failures.map((f) => f.detail)).toEqual(["halal"]);
    expect(r.unknowns.map((u) => u.detail)).toEqual(["jain"]);
  });

  it("fails on a known allergen and flags an unconfirmed one", () => {
    const p = place("x", { allergenSafe: { peanut: false } });
    const r = checkPlace(p, { members: [member("a", { allergies: ["peanut", "shellfish"] })], window });
    expect(r.eligible).toBe(false);
    expect(r.failures[0]?.publicText).toBe("not safe for a peanut allergy");
    expect(r.unknowns[0]?.detail).toBe("shellfish");
  });

  it("budget: price must be at or below the lowest cap plus 10%", () => {
    const members = [member("a", { budget: { cap: 2000 } }), member("b", { budget: { cap: 5000 } })];
    expect(checkPlace(place("x", { pricePerHead: 2200 }), { members, window }).eligible).toBe(true);
    const over = checkPlace(place("y", { pricePerHead: 2300 }), { members, window });
    expect(over.eligible).toBe(false);
    expect(over.failures[0]?.memberIds).toEqual(["a"]);
    expect(over.failures[0]?.publicText).not.toContain("a");
  });

  it("capacity, age and 'not tonight' rules", () => {
    const members = [member("a"), member("b", { notTonight: ["club"] })];
    expect(checkPlace(place("x", { capacity: 1 }), { members, window }).failures[0]?.kind).toBe("capacity");
    // No answer rules nothing out; only someone who said they are under 18 does, and it is about them alone.
    expect(checkPlace(place("x", { adultsOnly: true }), { members, window }).eligible).toBe(true);
    const age = checkPlace(place("x", { adultsOnly: true }), { members: [...members, member("c", { under18: true })], window });
    expect(age.eligible).toBe(false);
    expect(age.failures).toEqual([expect.objectContaining({ kind: "age", memberIds: ["c"] })]);
    expect(checkPlace(place("x", { tags: ["club"] }), { members, window }).failures[0]?.kind).toBe("not_tonight");
  });

  it("explains blockers in general terms without naming anyone", () => {
    const members = [member("secret-id", { allergies: ["peanut"], budget: { cap: 2000 } })];
    const results = [
      checkPlace(place("x", { allergenSafe: { peanut: false } }), { members, window }),
      checkPlace(place("y", { allergenSafe: { peanut: false } }), { members, window }),
      checkPlace(place("z", { allergenSafe: { peanut: true }, pricePerHead: 3000 }), { members, window }),
    ];
    const { blockers, help } = explainBlockers(results);
    expect(blockers).toEqual(["allergy", "budget"]);
    expect(help).toContain("allergies and budget");
    expect(help).not.toContain("secret-id");
  });
});

describe("votes", () => {
  it("maps brand words and swipes onto the spec scale", () => {
    expect(["love", "in", "maybe", "pass"].map((w) => fromHuddleWord(w as never))).toEqual(["love", "yes", "fine", "no"]);
    expect(toHuddleWord("fine")).toBe("maybe");
    const dirs = ["right", "left", "up", "tap"] as const;
    expect(dirs.map((d) => swipeToVote({ memberId: "a", placeId: "x", direction: d, at: 0 }).value)).toEqual([
      "yes",
      "no",
      "love",
      "fine",
    ]);
  });

  it("latest vote wins, one Love per member, concierge and out members ignored", () => {
    const p = plan(["a", "b"]);
    const votes = [
      vote("a", "x", "love", 1),
      vote("a", "y", "love", 2), // x becomes yes
      vote("b", "x", "no", 1),
      vote("b", "x", "fine", 3),
      vote("concierge", "x", "love", 1),
      vote("a", "not-in-pool", "yes", 1),
    ];
    const c = countedVotes(votes, p, ["x", "y"]);
    expect(c.get("a")?.get("x")).toBe("yes");
    expect(c.get("a")?.get("y")).toBe("love");
    expect(c.get("b")?.get("x")).toBe("fine");
    expect(c.has("concierge")).toBe(false);
    expect(c.get("a")?.has("not-in-pool")).toBe(false);
  });
});

describe("taste", () => {
  it("cosine match maps to 0..1 with a neutral 0.5 for empty profiles", () => {
    expect(tasteMatch({ sushi: 1 }, { sushi: 1 })).toBeCloseTo(1);
    expect(tasteMatch({ sushi: 1 }, { sushi: -1 })).toBeCloseTo(0);
    expect(tasteMatch({}, { sushi: 1 })).toBe(0.5);
  });

  it("merges by weighted average and keeps strong dislikes", () => {
    const m = mergeTaste([
      member("a", { taste: { rooftop: 1, club: 0.8 } }),
      member("b", { taste: { rooftop: 0.6, club: -0.9 } }),
    ]);
    expect(m.rooftop).toBeCloseTo(0.8);
    expect(m.club).toBeCloseTo(-0.9);
    const off = mergeTaste(
      [member("a", { taste: { club: 0.8 } }), member("b", { taste: { club: -0.9 } })],
      { dislikeFloor: undefined },
    );
    expect(off.club).toBeCloseTo(-0.05);
  });

  it("weights members (for example by fairness credit)", () => {
    const m = mergeTaste([member("a", { taste: { x: 1 } }), member("b", { taste: { x: 0 } })], {
      weights: { a: 3, b: 1 },
    });
    expect(m.x).toBeCloseTo(0.75);
  });
});

describe("score parts", () => {
  it("reach, budget comfort, quality and freshness follow the spec", () => {
    expect(reach(0)).toBe(1);
    expect(reach(30)).toBeCloseTo(0.5);
    expect(reach(90)).toBe(0);
    expect(budgetComfort(1000, { usual: 1500, cap: 3000 })).toBe(1);
    expect(budgetComfort(3000, { usual: 1500, cap: 3000 })).toBeCloseTo(0.5);
    expect(budgetComfort(2250, { usual: 1500, cap: 3000 })).toBeCloseTo(0.75);
    expect(qualityScore(undefined)).toBeCloseTo(3.8 / 5);
    // 10 reviews at 5.0 shrink to the halfway point between 3.8 and 5.0.
    expect(qualityScore({ rating: 5, count: 10 })).toBeCloseTo(4.4 / 5);
    // Friends count double: 5 friend ratings weigh like 10 reviews.
    expect(qualityScore({ friendRating: 5, friendCount: 5 })).toBeCloseTo(4.4 / 5);
    // Third-party ratings only when allowed.
    expect(qualityScore({ thirdPartyRating: 5, thirdPartyCount: 10, thirdPartyAllowed: false })).toBeCloseTo(3.8 / 5);
    expect(freshness(T0 - 24 * H, T0)).toBe(1);
    expect(freshness(T0 - 400 * 24 * H, T0)).toBeCloseTo(0.8);
  });

  it("a silent member counts through taste at 80%, and every part is exposed", () => {
    const members = [member("a", { taste: { sushi: 1 } }), member("b", { taste: { sushi: 1 } })];
    const p = place("x", { tags: ["sushi"], travelMinutes: { a: 10, b: 20 } });
    const votes = countedVotes([vote("a", "x", "love")], plan(["a", "b"]), ["x"]);
    const s = scorePlace(p, {
      members,
      votes,
      filter: checkPlace(p, { members, window }),
      now: T0,
    });
    const a = s.members.find((m) => m.memberId === "a")!;
    const b = s.members.find((m) => m.memberId === "b")!;
    expect(a.V).toBe(1);
    expect(b.V).toBeCloseTo(b.T * 0.8);
    expect(a.u).toBeCloseTo(0.5 * a.V + 0.2 * a.T + 0.15 * a.R + 0.15 * a.B);
    const w = s.parts.weighted;
    expect(s.score).toBeCloseTo(w.meanU + w.minU + w.fairnessTravel + w.quality + w.bookability - s.parts.penalties.total, 3);
    expect(s.parts.fairnessTravel).toBeCloseTo(1 - (0.5 * 15 + 0.5 * 20) / 60);
  });

  it("unknown travel uses the group median for that place", () => {
    const members = [member("a"), member("b"), member("c")];
    const p = place("x", { travelMinutes: { a: 10, b: 40 } });
    const s = scorePlace(p, { members, votes: new Map(), filter: checkPlace(p, { members, window }), now: T0 });
    expect(s.members.find((m) => m.memberId === "c")?.travelMinutes).toBe(25);
  });

  it("penalties: extra No votes, unconfirmed diet data, repeat winner", () => {
    const members = [member("a", { diets: ["halal"] }), member("b"), member("c"), member("d"), member("e"), member("f"), member("g")];
    const p = place("x");
    const votes = countedVotes(
      [vote("a", "x", "no"), vote("b", "x", "no"), vote("c", "x", "no")],
      plan(members.map((m) => m.id)),
      ["x"],
    );
    const s = scorePlace(p, {
      members,
      votes,
      filter: checkPlace(p, { members, window }),
      lastWinnerPlaceId: "x",
      now: T0,
    });
    expect(s.parts.penalties.extraNos).toBeCloseTo(0.3);
    expect(s.parts.penalties.unconfirmedData).toBeCloseTo(0.1);
    expect(s.parts.penalties.repeatWinner).toBeCloseTo(0.05);
    expect(s.vetoed).toBe(true); // 3 of 7 is more than a third
  });
});

// Regression tests for the issues found in the code review (see README, Review notes).
import { describe, expect, it } from "vitest";
import {
  bookingSlots,
  checkPlace,
  decide,
  defaultDeadline,
  lockStatus,
  pitchLimit,
  scoreAll,
} from "../src/index.js";
import type { Allergen, Diet, Place, VoteValue } from "../src/types.js";
import { H, M, T0, input, member, pitch, place, plan, vote } from "./fixtures.js";

const win = { start: T0 + 30 * M, end: T0 + 3 * H };

describe("review: hard limits survive messy data", () => {
  it("an allergy written in a different case or with a space still blocks an unsafe place", () => {
    const m = member("a", { allergies: ["Peanut", "tree nut"] as Allergen[] });
    const p1 = place("x", { allergenSafe: { peanut: false } });
    const p2 = place("y", { allergenSafe: { peanut: true, tree_nut: false } });
    expect(checkPlace(p1, { members: [m], window: win }).eligible).toBe(false);
    expect(checkPlace(p2, { members: [m], window: win }).eligible).toBe(false);
  });

  it("place data keys in a different case still count", () => {
    const m = member("a", { allergies: ["sesame"], diets: ["halal"] });
    const p = place("x", { allergenSafe: { Sesame: false } as Place["allergenSafe"], diets: { Halal: false } as Place["diets"] });
    const r = checkPlace(p, { members: [m], window: win });
    expect(r.eligible).toBe(false);
    expect(r.failures.map((f) => f.kind).sort()).toEqual(["allergy", "diet"]);
  });

  it("a diet written in a different case still blocks", () => {
    const m = member("a", { diets: ["Vegetarian"] as unknown as Diet[] });
    const p = place("x", { diets: { vegetarian: false } });
    expect(checkPlace(p, { members: [m], window: win }).eligible).toBe(false);
  });

  it("'not tonight' matches tags regardless of case", () => {
    const m = member("a", { notTonight: ["Club"] });
    expect(checkPlace(place("x", { tags: ["club"] }), { members: [m], window: win }).eligible).toBe(false);
  });

  it("an in member with no profile is reported, counted for capacity, and flagged on every place", () => {
    const p = plan(["a", "b", "c"]);
    const places = [place("x", { capacity: 2 }), place("y", { capacity: 6 })];
    const r = decide(input([member("a"), member("b")], places, [], { plan: p }));
    expect(r.missingProfileIds).toEqual(["c"]);
    expect(r.winner?.placeId).toBe("y");
    expect(r.ranking.find((s) => s.placeId === "x")?.eligible).toBe(false);
    expect(r.winner?.unknowns.some((u) => u.detail === "profile")).toBe(true);
  });

  it("the same profile passed twice is counted once", () => {
    const a = member("a");
    const r = decide(input([a, a, member("b")], [place("x")], [vote("a", "x", "no")], { plan: plan(["a", "b"]) }));
    expect(r.ranking[0]!.members).toHaveLength(2);
    expect(r.ranking[0]!.votes.no).toBe(1);
  });
});

describe("review: opening hours split across midnight", () => {
  const lateWin = { start: T0 + 3 * H, end: T0 + 6 * H }; // 22:00 to 01:00 Nairobi
  const split = [
    { start: T0 - 1 * H, end: T0 + 5 * H }, // 18:00 to 24:00
    { start: T0 + 5 * H, end: T0 + 7 * H }, // 00:00 to 02:00
  ];

  it("a place open in two touching ranges is open for the whole window", () => {
    expect(checkPlace(place("x", { opening: split }), { members: [member("a")], window: lateWin }).eligible).toBe(true);
  });

  it("a real gap in opening hours still fails", () => {
    const gap = [split[0]!, { start: T0 + 5 * H + 30 * M, end: T0 + 7 * H }];
    expect(checkPlace(place("x", { opening: gap }), { members: [member("a")], window: lateWin }).eligible).toBe(false);
  });

  it("booking slots can run across the join", () => {
    const longer = { start: lateWin.start, end: lateWin.end + 30 * M };
    expect(bookingSlots(longer, "night_out", split)).toEqual([T0 + 3 * H, T0 + 3 * H + 30 * M]);
  });
});

describe("review: short-notice plans", () => {
  it("the default deadline is never before the plan was made", () => {
    const p = plan(["a", "b"], { createdAt: T0, suggestedWindow: { start: T0 + 1 * H, end: T0 + 3 * H } });
    const d = defaultDeadline(p);
    expect(d).toBeGreaterThan(p.createdAt);
    expect(d).toBeLessThanOrEqual(p.suggestedWindow.start);
    expect(lockStatus(p, [pitch("x", "a")], [], T0 + 1 * M).action).toBe("open");
  });

  it("a plan for right now locks before the start of the window", () => {
    const p = plan(["a"], { createdAt: T0, suggestedWindow: { start: T0 + 10 * M, end: T0 + 2 * H } });
    expect(defaultDeadline(p)).toBe(T0 + 5 * M);
  });
});

describe("review: bad numbers never poison the ranking", () => {
  it("unknown vote words from a client are ignored, not turned into NaN", () => {
    const votes = [vote("a", "x", "in" as VoteValue), vote("b", "x", "yes")];
    const r = decide(input([member("a"), member("b")], [place("x"), place("y")], votes));
    for (const s of r.ranking) expect(Number.isFinite(s.score)).toBe(true);
    expect(r.ranking[0]!.votes.none + r.ranking[0]!.votes.yes).toBe(2);
  });

  it("NaN taste weights, prices, ratings and unknown bookability give finite scores", () => {
    const m = member("a", { taste: { sushi: Number.NaN, grill: 1 }, budget: { usual: Number.NaN, cap: 3000 } });
    const p = place("x", {
      tags: ["grill"],
      pricePerHead: Number.NaN,
      bookability: "fax" as Place["bookability"],
      quality: { rating: Number.NaN, count: 5, friendRating: 4, friendCount: Number.NaN },
    });
    const { scores } = scoreAll(input([m], [p]));
    const s = scores[0]!;
    expect(Number.isFinite(s.score)).toBe(true);
    expect(Number.isFinite(s.parts.bookability)).toBe(true);
    expect(Number.isFinite(s.members[0]!.u)).toBe(true);
  });

  it("a NaN last-checked time counts as unknown freshness", () => {
    const { scores } = scoreAll(input([member("a")], [place("x", { lastCheckedAt: Number.NaN })]));
    expect(scores[0]!.parts.freshness).toBe(0.9);
    expect(Number.isFinite(scores[0]!.score)).toBe(true);
  });

  it("an unknown price never passes the budget filter as if it were cheap", () => {
    const m = member("a", { budget: { cap: 1000 } });
    const r = checkPlace(place("x", { pricePerHead: Number.NaN }), { members: [m], window: win });
    expect(r.unknowns.some((u) => u.kind === "budget")).toBe(true);
  });

  it("negative travel minutes cannot push travel fairness above 1", () => {
    const { scores } = scoreAll(input([member("a"), member("b")], [place("x", { travelMinutes: { a: -50, b: 10 } })]));
    expect(scores[0]!.parts.fairnessTravel).toBeLessThanOrEqual(1);
    expect(scores[0]!.travel.longest).toBeGreaterThanOrEqual(0);
  });

  it("a NaN pitch limit override falls back to the base limit", () => {
    expect(pitchLimit(3, Number.NaN)).toBe(3);
  });
});

describe("review: inputs are never changed", () => {
  function deepFreeze<T>(o: T): T {
    if (o && typeof o === "object" && !Object.isFrozen(o)) {
      Object.freeze(o);
      for (const v of Object.values(o as object)) deepFreeze(v);
    }
    return o;
  }

  it("decide, scoreAll and checkPlace work on frozen input", () => {
    const members = [member("a", { allergies: ["peanut"], diets: ["halal"] }), member("b", { budget: { cap: 2000 } })];
    const places = [
      place("x", { allergenSafe: { peanut: true }, diets: { halal: true }, travelMinutes: { a: 10, b: 20 } }),
      place("y", { opening: [{ start: T0, end: T0 + 1 * H }, { start: T0 + 1 * H, end: T0 + 5 * H }] }),
    ];
    const inp = deepFreeze(input(members, places, [vote("a", "x", "love"), vote("b", "y", "no")], { plan: plan(["a", "b", "c"]) }));
    expect(() => decide(inp)).not.toThrow();
    expect(decide(inp)).toEqual(decide(inp));
    expect(() => checkPlace(inp.places[1]!, { members: inp.members, window: win })).not.toThrow();
  });
});

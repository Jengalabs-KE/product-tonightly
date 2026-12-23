import { describe, expect, it } from "vitest";
import {
  breakTie,
  cantMakeIt,
  configFor,
  decide,
  joinPlan,
  makeConfig,
  nextBest,
  pickOther,
  updateCredits,
} from "../src/index.js";
import { H, T0, input, member, place, plan, vote } from "./fixtures.js";

const three = () => [member("a"), member("b"), member("c")];

describe("decide: basics", () => {
  it("picks the most liked place and explains why in words", () => {
    const places = [place("x", { name: "Kilimani Rooftop", travelMinutes: { a: 10, b: 20, c: 30 } }), place("y")];
    const votes = [vote("a", "x", "yes"), vote("b", "x", "yes"), vote("c", "x", "fine"), vote("a", "y", "fine"), vote("b", "y", "no")];
    const r = decide(input(three(), places, votes));
    expect(r.status).toBe("decided");
    expect(r.winner?.placeId).toBe("x");
    expect(r.reasons).toEqual(["Most liked", "nobody said no"]);
    expect(r.summary).toBe("Kilimani Rooftop won. 2 of 3 said yes, nobody said no, and everyone can get there in about 35 minutes, our estimate.");
    expect(r.reasons.join(" ")).not.toMatch(/\d/);
  });

  it("speaks of budgets only when one was given and the price is known (U39)", () => {
    const said = (members: ReturnType<typeof member>[], over: Parameters<typeof place>[1]) =>
      decide(input(members, [place("x", { bookability: "unknown", ...over })])).reasons.join(" ");
    // A price of 9,000 and nobody said what they can spend: no claim.
    expect(said(three(), { pricePerHead: 9000 })).not.toMatch(/budget/i);
    const given = [member("a", { budget: { usual: 2000 } }), member("b"), member("c")];
    expect(said(given, { pricePerHead: 1500 })).toContain("fits the budgets given");
    expect(said(given, { pricePerHead: 9000 })).not.toMatch(/budget/i);
    // No price: nothing to fit.
    const unpriced = place("x", { bookability: "unknown" });
    delete unpriced.pricePerHead;
    expect(decide(input(given, [unpriced])).reasons.join(" ")).not.toMatch(/budget/i);
  });

  it("one member: their own vote decides", () => {
    const r = decide(input([member("a")], [place("x"), place("y")], [vote("a", "y", "love"), vote("a", "x", "fine")]));
    expect(r.winner?.placeId).toBe("y");
    expect(r.summary).toBe("Place Y won. 1 of 1 said yes, and nobody said no.");
    const known = decide(input([member("a")], [place("y", { travelMinutes: { a: 10 } })], [vote("a", "y", "love")]));
    expect(known.summary).toContain("you can get there in about 15 minutes, our estimate");
  });

  it("says nothing about travel unless every person's start is known (U9)", () => {
    for (const travelMinutes of [undefined, {}, { a: 10, b: 20 }]) {
      const r = decide(input(three(), [place("x", travelMinutes ? { travelMinutes } : {})], [vote("a", "x", "yes")]));
      expect(r.winner?.travel.known).toBe(false);
      expect(`${r.summary} ${r.reasons.join(" ")}`).not.toMatch(/get there|travel|minutes/);
    }
    const none = decide(input(three(), [place("x")], []));
    expect(none.summary).toBe("Place X won.");
  });

  it("everyone passes: nothing can win", () => {
    const votes = ["a", "b", "c"].flatMap((m) => [vote(m, "x", "no"), vote(m, "y", "no")]);
    const r = decide(input(three(), [place("x"), place("y")], votes));
    expect(r.status).toBe("all_vetoed");
    expect(r.winner).toBeUndefined();
    expect(r.ranking).toHaveLength(2);
  });

  it("all allergic: no place passes, blockers named in general terms", () => {
    const members = three().map((m) => ({ ...m, allergies: ["shellfish"] }));
    const places = [place("x", { allergenSafe: { shellfish: false } }), place("y", { allergenSafe: { shellfish: false } })];
    const r = decide(input(members, places, [vote("a", "x", "love")]));
    expect(r.status).toBe("no_eligible");
    expect(r.blockers).toEqual(["allergy"]);
    expect(r.help).toContain("allergies");
  });

  it("no pitches and no members give clear statuses", () => {
    expect(decide(input(three(), [])).status).toBe("no_pitches");
    let p = plan(["a"]);
    p = cantMakeIt(p, "a", T0);
    expect(decide(input([member("a")], [place("x")], [], { plan: p })).status).toBe("no_members");
  });

  it("deadline with no votes: taste and reach decide, organiser must confirm", () => {
    const members = three().map((m) => ({ ...m, taste: { sushi: 1 } }));
    const places = [place("x", { tags: ["pizza"] }), place("y", { tags: ["sushi"] })];
    const r = decide(input(members, places, [], { lockedWithoutQuorum: true }));
    expect(r.winner?.placeId).toBe("y");
    expect(r.needsOrganiserConfirm).toBe(true);
    expect(r.reasons[0]).toBe("Best fit for the group's taste");
  });

  it("a place breaking a hard limit cannot win even with all Loves, and sits at the bottom", () => {
    const members = [member("a"), member("b", { diets: ["vegetarian"] })];
    const places = [place("grill", { diets: { vegetarian: false } }), place("cafe", { diets: { vegetarian: true } })];
    const votes = [vote("a", "grill", "love"), vote("b", "grill", "love"), vote("a", "cafe", "fine"), vote("b", "cafe", "fine")];
    const r = decide(input(members, places, votes));
    expect(r.winner?.placeId).toBe("cafe");
    expect(r.ranking[r.ranking.length - 1]?.placeId).toBe("grill");
    expect(r.ranking[r.ranking.length - 1]?.canWin).toBe(false);
  });

  it("everyone 'fine' beats half love, half hate (min u is the fairness lever)", () => {
    const members = [member("a"), member("b"), member("c"), member("d"), member("e"), member("f")];
    const votes = [
      ...["a", "b", "c", "d", "e", "f"].map((m) => vote(m, "steady", "fine")),
      ...["a", "b", "c", "d"].map((m) => vote(m, "split", m === "a" ? "love" : "yes")),
      vote("e", "split", "no"),
      vote("f", "split", "no"),
    ];
    const r = decide(input(members, [place("steady"), place("split")], votes));
    expect(r.winner?.placeId).toBe("steady");
  });

  it("veto: more than a third saying No blocks a place", () => {
    const members = [member("a"), member("b"), member("c"), member("d"), member("e"), member("f")];
    const votes = [
      ...["a", "b", "c", "d"].map((m) => vote(m, "x", "love")),
      vote("e", "x", "no"),
      vote("f", "x", "no"), // 2 of 6 = a third, not more: allowed
    ];
    const allowed = decide(input(members, [place("x"), place("y")], votes)).ranking.find((p) => p.placeId === "x");
    expect(allowed?.vetoed).toBe(false);
    expect(allowed?.canWin).toBe(true);
    const more = [...votes, vote("d", "x", "no")]; // 3 of 6 > a third
    const r = decide(input(members, [place("x"), place("y")], more));
    expect(r.winner?.placeId).toBe("y");
    expect(r.ranking.find((p) => p.placeId === "x")?.vetoed).toBe(true);
  });

  it("a member who can't make it stops counting, votes and pitches", () => {
    const votes = [vote("a", "x", "yes"), vote("b", "x", "yes"), vote("c", "x", "no"), vote("c", "y", "love"), vote("a", "y", "fine"), vote("b", "y", "fine")];
    const before = decide(input(three(), [place("x"), place("y")], votes));
    const p = cantMakeIt(plan(["a", "b", "c"]), "c", T0);
    const after = decide(input(three(), [place("x"), place("y")], votes, { plan: p }));
    expect(after.inMemberIds).toEqual(["a", "b"]);
    expect(after.winner?.placeId).toBe("x");
    expect(after.winner?.votes.no).toBe(0);
    expect(before.winner?.members).toHaveLength(3);
  });

  it("late joiner: counted with stand-in scores and their hard limits apply", () => {
    const members = [...three(), member("late", { diets: ["vegan"] })];
    const places = [place("x", { diets: { vegan: false } }), place("y", { diets: { vegan: true } })];
    const votes = ["a", "b", "c"].map((m) => vote(m, "x", "love")).concat(["a", "b", "c"].map((m) => vote(m, "y", "fine")));
    const p = joinPlan(plan(["a", "b", "c"]), "late");
    const r = decide(input(members, places, votes, { plan: p }));
    expect(r.inMemberIds).toContain("late");
    expect(r.winner?.placeId).toBe("y");
    expect(r.winner?.members.find((m) => m.memberId === "late")?.vote).toBeUndefined();
  });

  it("the organiser has no extra weight", () => {
    const votes = [vote("a", "x", "love"), vote("b", "y", "love"), vote("c", "y", "yes"), vote("a", "y", "fine"), vote("b", "x", "fine"), vote("c", "x", "fine")];
    const asA = decide(input(three(), [place("x"), place("y")], votes, { plan: plan(["a", "b", "c"], { organiserId: "a" }) }));
    const asB = decide(input(three(), [place("x"), place("y")], votes, { plan: plan(["a", "b", "c"], { organiserId: "b" }) }));
    expect(asA.winner?.placeId).toBe(asB.winner?.placeId);
    expect(asA.winner?.score).toBe(asB.winner?.score);
  });

  it("variety: last time's winner loses a little", () => {
    const votes = ["a", "b", "c"].flatMap((m) => [vote(m, "x", "yes"), vote(m, "y", "yes")]);
    const p = plan(["a", "b", "c"], { lastWinnerPlaceId: "x" });
    const r = decide(input(three(), [place("x"), place("y")], votes, { plan: p }));
    expect(r.winner?.placeId).toBe("y");
  });
});

describe("ties", () => {
  it("identical places: falls through to a seeded coin flip, organiser can pick the other", () => {
    const places = [place("x"), place("y")];
    const r1 = decide(input(three(), places, []));
    const r2 = decide(input(three(), places, []));
    expect(r1.tie?.decidedBy).toBe("coin_flip");
    expect(r1.tie?.message).toBe("It was a tie, so we flipped a coin");
    expect(r1.winner?.placeId).toBe(r2.winner?.placeId);
    const p = plan(["a", "b", "c"]);
    expect(() => pickOther(r1, p, "b")).toThrow();
    const other = pickOther(r1, p, "a");
    expect(other.winner?.placeId).not.toBe(r1.winner?.placeId);
  });

  it("first tie-break: higher min u wins inside the 0.02 margin", () => {
    // Same total within 0.02, but one place leaves someone less happy.
    const members = three();
    const places = [
      place("even", { travelMinutes: { a: 20, b: 20, c: 20 } }),
      place("lopsided", { travelMinutes: { a: 5, b: 5, c: 38 } }),
    ];
    const r = decide(input(members, places, []));
    expect(r.tie).toBeDefined();
    expect(r.tie?.decidedBy).toBe("min_u");
    expect(r.winner?.placeId).toBe("even");
  });

  it("tie-break order: fewer Nos, then longest travel, then bookability", () => {
    const base = decide(input(three(), [place("x"), place("y")], [])).ranking;
    const [x, y] = [base.find((p) => p.placeId === "x")!, base.find((p) => p.placeId === "y")!];
    const nos = breakTie({ ...x, votes: { ...x.votes, no: 1 } }, y, {}, "s");
    expect(nos).toMatchObject({ step: "fewer_nos" });
    expect(nos.first.placeId).toBe("y");
    const far = breakTie({ ...x, travel: { average: 10, longest: 50, known: true } }, y, {}, "s");
    expect(far.step).toBe("shorter_longest_travel");
    expect(far.first.placeId).toBe("y");
    const book = breakTie(x, { ...y, parts: { ...y.parts, bookability: 0.4 } }, {}, "s");
    expect(book).toMatchObject({ step: "bookability" });
    expect(book.first.placeId).toBe("x");
    const credit = breakTie({ ...x, pitchedBy: ["a"] }, { ...y, pitchedBy: ["b"] }, { b: 0.1 }, "s");
    expect(credit.step).toBe("pitcher_fairness");
    expect(credit.first.placeId).toBe("y");
  });
});

describe("fairness memory", () => {
  it("credits rise for losers, reset for a Love, and cap at 0.2", () => {
    const members = [member("a"), member("b"), member("c"), member("d")];
    const votes = [
      vote("a", "x", "love"),
      vote("b", "x", "fine"),
      vote("c", "x", "fine"),
      vote("d", "x", "yes"),
      ...["a", "b", "c", "d"].map((m) => vote(m, "y", m === "a" ? "fine" : "no")),
    ];
    const r = decide(input(members, [place("x"), place("y")], votes));
    expect(r.winner?.placeId).toBe("x");
    const c = updateCredits({ a: 0.15, b: 0.05, c: 0.2, d: 0.1 }, r);
    expect(c.a).toBe(0); // loved the winner
    expect(c.b).toBeCloseTo(0.1); // fine on the winner
    expect(c.c).toBeCloseTo(0.2); // capped
    expect(c.d).toBeCloseTo(0.1); // yes, not in their bottom third: unchanged
  });

  it("history-aware option: credit for a member who keeps losing narrows the gap towards their pick", () => {
    const members = [member("a"), member("b"), member("c")];
    const places = [place("x"), place("y")];
    const votes = [vote("a", "x", "yes"), vote("b", "x", "yes"), vote("c", "x", "fine"), vote("a", "y", "fine"), vote("b", "y", "fine"), vote("c", "y", "love")];
    const without = decide(input(members, places, votes));
    const withCredit = decide(input(members, places, votes, { credits: { c: 0.2 } }));
    expect(without.winner?.placeId).toBe("x");
    expect(withCredit.winner?.score).not.toBe(without.winner?.score);
    // Credits weight c's happiness more in the mean, so y gains relative to x.
    const gap = (r: typeof without) =>
      r.ranking.find((p) => p.placeId === "x")!.score - r.ranking.find((p) => p.placeId === "y")!.score;
    expect(gap(withCredit)).toBeLessThan(gap(without));
  });
});

describe("config", () => {
  it("weights are settings per city and occasion", () => {
    const table = {
      "*": { tieMargin: 0.03 },
      nairobi: { reachMinutes: 75 },
      "nairobi:lunch": { member: { reach: 0.3, budget: 0.0 } },
    };
    const c = configFor(table, "nairobi", "lunch");
    expect(c.tieMargin).toBe(0.03);
    expect(c.reachMinutes).toBe(75);
    expect(c.member).toEqual({ vote: 0.5, taste: 0.2, reach: 0.3, budget: 0 });
    expect(makeConfig().member.vote).toBe(0.5);
  });

  it("nextBest returns the next options for the same group", () => {
    const r = decide(input(three(), [place("x"), place("y"), place("z")], [vote("a", "x", "love")]));
    const next = nextBest(r, [r.winner!.placeId], 2);
    expect(next).toHaveLength(2);
    expect(next.map((p) => p.placeId)).not.toContain(r.winner!.placeId);
  });
});

void H;

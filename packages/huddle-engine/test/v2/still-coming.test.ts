import { describe, expect, it } from "vitest";
import {
  canAnswerStillComing,
  countGoing,
  expectedGoing,
  headCountOf,
  isAskedStillComing,
  isGoing,
  resizeOffer,
  stateForAnswer,
  stillComingAt,
} from "../../src/v2/index.js";
import { HR, MIN, at } from "./helpers.js";

describe("T35: Going, Maybe, Can't go", () => {
  it("only Going counts as going: a Maybe never does", () => {
    expect(isGoing("in")).toBe(true);
    for (const s of ["maybe", "out", "invited"] as const) expect(isGoing(s), s).toBe(false);
    const people = [
      { state: "in" as const, approved: true },
      { state: "in" as const, approved: true },
      { state: "maybe" as const, approved: true },
      { state: "out" as const, approved: true },
      { state: "invited" as const, approved: true },
      { state: "in" as const, approved: false },
    ];
    expect(countGoing(people)).toBe(2);
  });

  it("a 'no' lowers the counted head count and leaves a hand-set one alone", () => {
    const before = [
      { state: "in" as const, approved: true },
      { state: "in" as const, approved: true },
      { state: "in" as const, approved: true },
    ];
    const after = before.map((p, i) => (i === 0 ? { ...p, state: stateForAnswer("no") } : p));
    expect(headCountOf(null, countGoing(before))).toEqual({ total: 3, setByHand: false });
    expect(headCountOf(null, countGoing(after))).toEqual({ total: 2, setByHand: false });
    expect(headCountOf(6, countGoing(after))).toEqual({ total: 6, setByHand: true });
  });

  it("yes and late set Going; no sets Can't go", () => {
    expect(stateForAnswer("yes")).toBe("in");
    expect(stateForAnswer("late")).toBe("in");
    expect(stateForAnswer("no")).toBe("out");
  });

  it("the check asks approved people who are Going or Maybe", () => {
    expect(isAskedStillComing({ state: "in", approved: true })).toBe(true);
    expect(isAskedStillComing({ state: "maybe", approved: true })).toBe(true);
    expect(isAskedStillComing({ state: "out", approved: true })).toBe(false);
    expect(isAskedStillComing({ state: "invited", approved: true })).toBe(false);
    expect(isAskedStillComing({ state: "in", approved: false })).toBe(false);
  });
});

describe("T35: when the check is due", () => {
  const table = at(20);

  it("3 hours before the table of a decided plan, booked or not", () => {
    for (const status of ["locked", "booking", "booked"]) {
      expect(stillComingAt({ status, tableTime: table, decidedAt: at(12), now: at(12) }), status).toBe(at(17));
    }
  });

  it("not for an open, cancelled, expired or happened plan", () => {
    for (const status of ["gathering", "voting", "cancelled", "expired", "happened"]) {
      expect(stillComingAt({ status, tableTime: table, decidedAt: at(12), now: at(12) }), status).toBeUndefined();
    }
  });

  it("not when the plan was decided later than 3 hours before", () => {
    expect(stillComingAt({ status: "locked", tableTime: table, decidedAt: at(17, 1), now: at(17, 1) })).toBeUndefined();
    // Decided exactly at the check time: still asked, at once.
    expect(stillComingAt({ status: "locked", tableTime: table, decidedAt: at(17), now: at(17) })).toBe(at(17));
  });

  it("moves with the table time", () => {
    const later = table + 2 * HR;
    expect(stillComingAt({ status: "booked", tableTime: later, decidedAt: at(12), now: at(14) })).toBe(at(19));
    const earlier = table - 1 * HR;
    expect(stillComingAt({ status: "booked", tableTime: earlier, decidedAt: at(12), now: at(14) })).toBe(at(16));
  });

  it("a time moved after the check was due asks at once, until the table time", () => {
    // Decided at 12, at 18:00 the table moves to 20:30: the check (17:30) is due now.
    expect(stillComingAt({ status: "locked", tableTime: table + 30 * MIN, decidedAt: at(12), now: at(18) })).toBe(at(18));
    expect(stillComingAt({ status: "locked", tableTime: table, decidedAt: at(12), now: table })).toBeUndefined();
  });

  it("answers are taken from the check until the plan has happened", () => {
    expect(canAnswerStillComing("booked", true)).toBe(true);
    expect(canAnswerStillComing("locked", true)).toBe(true);
    expect(canAnswerStillComing("booked", false)).toBe(false);
    for (const s of ["happened", "cancelled", "expired", "voting"]) expect(canAnswerStillComing(s, true), s).toBe(false);
  });
});

describe("T35: the resize offer", () => {
  const o = (bookedFor: number | null, going: number, drops: number, headCount: number | null = null, viewer: "organiser" | "co_organiser" | "other" = "organiser") =>
    resizeOffer({ bookedFor, going, drops, headCount, viewer });

  it("shows to the organiser and co-organiser only", () => {
    expect(o(6, 4, 2)).toEqual({ show: true, bookedFor: 6, going: 4, push: true });
    expect(o(6, 4, 2, null, "co_organiser")).toEqual({ show: true, bookedFor: 6, going: 4, push: true });
    expect(o(6, 4, 2, null, "other")).toEqual({ show: false });
    expect(o(null, 2, 0)).toEqual({ show: false });
  });

  it("hand-set 8, booked 8, 5 in the app, no drop-out: no offer, no push", () => {
    expect(o(8, 5, 0, 8)).toEqual({ show: false });
  });

  it("the same with 2 drop-outs: offer 8 and 6, pushed", () => {
    expect(o(8, 5, 2, 8)).toEqual({ show: true, bookedFor: 8, going: 6, push: true });
  });

  it("one drop-out: offer in the app, no push", () => {
    expect(o(8, 5, 1, 8)).toEqual({ show: true, bookedFor: 8, going: 7, push: false });
  });

  it("no hand-set count, booked for more than are in the app, no drop-out: no offer", () => {
    expect(o(8, 5, 0)).toEqual({ show: false });
    expect(o(8, 3, 0, null)).toEqual({ show: false });
  });

  it("a hand-set count lower than the booking still offers, and is never written", () => {
    expect(o(8, 5, 0, 6)).toEqual({ show: true, bookedFor: 8, going: 6, push: true });
    expect(o(8, 7, 0, 6)).toEqual({ show: true, bookedFor: 8, going: 7, push: false });
    expect(o(8, 8, 0, 6)).toEqual({ show: false });
  });

  it("after a resize the same drop-outs are not subtracted again (drops restart from the new size)", () => {
    expect(o(6, 5, 0, 8)).toEqual({ show: false });
    expect(o(6, 4, 0)).toEqual({ show: false });
  });

  it("someone who comes back, or a new joiner who fills the place, removes the offer", () => {
    expect(o(8, 6, 2, 8)).toMatchObject({ show: true });
    expect(o(8, 6, 1, 8)).toMatchObject({ show: true, going: 7 }); // one came back: drops 1
    expect(o(8, 8, 2, 8)).toEqual({ show: false }); // joiners fill the places
    expect(o(8, 7, 0, 8)).toEqual({ show: false }); // drop-out came back: no drops
  });

  describe("joins since the booking's size was set", () => {
    const j = (bookedFor: number, going: number, drops: number, joins: number, headCount: number | null = null) =>
      resizeOffer({ bookedFor, going, drops, joins, headCount, viewer: "organiser" });

    it("booked 8, 5 in the app, a 6th joins and leaves: no drop, no offer, no push", () => {
      // They were never in the booked size, so the snapshot does not hold them: drops 0, joins 0.
      expect(j(8, 5, 0, 0)).toEqual({ show: false });
    });

    it("booked 8, 5 in the app, one drops and one joins: no offer", () => {
      expect(j(8, 5, 1, 1)).toEqual({ show: false });
      expect(expectedGoing({ bookedFor: 8, going: 5, drops: 1, joins: 1 })).toBe(8);
    });

    it("booked 8, 5 in the app, two drop and nobody joins: offer 8 and 6, pushed", () => {
      expect(j(8, 3, 2, 0)).toEqual({ show: true, bookedFor: 8, going: 6, push: true });
    });

    it("more joins than drops never raises the expected number above the booked size", () => {
      expect(expectedGoing({ bookedFor: 8, going: 5, drops: 0, joins: 3 })).toBe(8);
      expect(j(8, 5, 0, 3)).toEqual({ show: false });
    });

    it("one drop and two joins with a hand-set count of 6: the hand-set count still caps it", () => {
      expect(expectedGoing({ bookedFor: 8, going: 5, drops: 1, joins: 2, headCount: 6 })).toBe(6);
    });
  });

  it("a Maybe does not count: only the people Going are passed in", () => {
    expect(expectedGoing({ bookedFor: 6, going: 4, drops: 0 })).toBe(6);
    expect(expectedGoing({ bookedFor: 6, going: 4, drops: 3 })).toBe(4);
  });

  it("a difference of 1 is in the app only; 2 or more is pushed", () => {
    expect(o(6, 5, 1)).toEqual({ show: true, bookedFor: 6, going: 5, push: false });
    expect(o(6, 4, 2)).toMatchObject({ push: true });
    expect(o(6, 0, 6)).toMatchObject({ push: true });
  });
});

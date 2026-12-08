import { describe, expect, it } from "vitest";
import {
  canAnswerStillComing,
  countGoing,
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
  it("shows to the organiser and co-organiser only", () => {
    expect(resizeOffer({ bookedFor: 6, going: 4, viewer: "organiser" })).toEqual({ show: true, bookedFor: 6, going: 4, push: true });
    expect(resizeOffer({ bookedFor: 6, going: 4, viewer: "co_organiser" })).toEqual({ show: true, bookedFor: 6, going: 4, push: true });
    expect(resizeOffer({ bookedFor: 6, going: 4, viewer: "other" })).toEqual({ show: false });
  });

  it("only when the booking is for more people than are going", () => {
    expect(resizeOffer({ bookedFor: 4, going: 4, viewer: "organiser" })).toEqual({ show: false });
    expect(resizeOffer({ bookedFor: 4, going: 5, viewer: "organiser" })).toEqual({ show: false });
    expect(resizeOffer({ bookedFor: null, going: 2, viewer: "organiser" })).toEqual({ show: false });
  });

  it("a difference of 1 is in the app only; 2 or more is pushed", () => {
    expect(resizeOffer({ bookedFor: 6, going: 5, viewer: "organiser" })).toEqual({ show: true, bookedFor: 6, going: 5, push: false });
    expect(resizeOffer({ bookedFor: 6, going: 4, viewer: "organiser" })).toMatchObject({ push: true });
    expect(resizeOffer({ bookedFor: 6, going: 0, viewer: "organiser" })).toMatchObject({ push: true });
  });
});

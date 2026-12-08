/**
 * F19: an organiser who is alone on a plan can always decide. Groups of two or more keep the
 * quorum rules as they were (see lock-replan.test.ts for the full set).
 */
import { describe, expect, it } from "vitest";
import { canDecideNow, effectiveDeadline, extendDeadline, lockEarly, lockStatus, organiserAlone, turnout } from "../src/index.js";
import { M, T0, H, pitch, plan, vote } from "./fixtures.js";

const three = ["x", "y", "z"].map((p) => pitch(p, "a"));
const cant = { kind: "cant" as const, at: T0 - 6 * H };

describe("an organiser alone", () => {
  it("is alone with nobody else, or when everyone else said they can't make it; not with an unanswered invite", () => {
    expect(organiserAlone(plan(["a"]))).toBe(true);
    expect(organiserAlone(plan(["a", "b", "c"], { answers: { b: cant, c: cant } }))).toBe(true);
    expect(organiserAlone(plan(["a", "b"]))).toBe(false);
  });

  it("can lock early with no votes, one pitch, or votes on fewer than 3 places", () => {
    const solo = plan(["a"]);
    expect(lockEarly(solo, "a", three, [])).toEqual({ action: "lock", reason: "organiser_alone" });
    expect(lockEarly(solo, "a", three, [vote("a", "x", "yes")])).toEqual({ action: "lock", reason: "organiser_alone" });
    expect(lockEarly(solo, "a", [pitch("x", "a")], [])).toEqual({ action: "lock", reason: "organiser_alone" });
    expect(lockStatus(solo, three, [], T0 - 5 * H)).toMatchObject({ action: "open", canLockEarly: true });
    // Everyone else is out: same as alone.
    const left = plan(["a", "b"], { answers: { b: cant } });
    expect(lockEarly(left, "a", three, [vote("b", "x", "yes")])).toEqual({ action: "lock", reason: "organiser_alone" });
  });

  it("with no place yet: nothing to lock on, and it says so", () => {
    expect(() => lockEarly(plan(["a"]), "a", [], [])).toThrow(/no place/);
    expect(canDecideNow(turnout(plan(["a"]), [], []))).toBe(false);
  });

  it("at the deadline: locks at once, no extension; with no place it waits for one", () => {
    const solo = plan(["a"]);
    const d = effectiveDeadline(solo);
    expect(lockStatus(solo, three, [], d + 1)).toEqual({ action: "lock", reason: "organiser_alone" });
    expect(lockStatus(solo, [], [], d + 1)).toEqual({ action: "wait_for_place", reason: "alone_no_pitches" });
    // An older plan that was already extended still locks without a confirm.
    expect(lockStatus(extendDeadline(solo), three, [], d + 31 * M)).toEqual({ action: "lock", reason: "organiser_alone" });
  });

  it("a joiner brings the normal quorum rules back", () => {
    const two = plan(["a", "b"]);
    expect(() => lockEarly(two, "a", three, [])).toThrow(/Quorum/);
    const d = effectiveDeadline(two);
    expect(lockStatus(two, three, [], d + 1)).toEqual({ action: "extend", newDeadline: d + 30 * M });
    expect(lockStatus(two, [], [], d + 1)).toMatchObject({ action: "extend" });
    expect(lockStatus(extendDeadline(two), [], [], d + 31 * M)).toEqual({ action: "wait_for_place", reason: "no_pitches" });
  });

  it("one unanswered invite: the organiser can lock early on a place, and the deadline still nudges first", () => {
    const p = plan(["a", "b"], { unanswered: ["b"], answers: {} });
    expect(lockEarly(p, "a", three, [])).toEqual({ action: "lock", reason: "organiser_alone" });
    expect(lockStatus(p, three, [], T0 - 5 * H)).toMatchObject({ action: "open", canLockEarly: true });
    // Not alone: the invited friend still gets the 30 more minutes and the nudge.
    expect(lockStatus(p, three, [], effectiveDeadline(p) + 1)).toMatchObject({ action: "extend" });
  });

  it("an invite stops being unanswered with an answer, a vote or a pitch", () => {
    const p = plan(["a", "b"], { unanswered: ["b"], answers: {} });
    expect(() => lockEarly({ ...p, answers: { b: { kind: "works" } } }, "a", three, [])).toThrow(/Quorum/);
    expect(() => lockEarly(p, "a", three, [vote("b", "x", "yes")])).toThrow(/Quorum/);
    expect(() => lockEarly(p, "a", [...three, pitch("w", "b")], [])).toThrow(/Quorum/);
    // One of two friends answered: quorum rules for the whole group.
    const mixed = plan(["a", "b", "c"], { unanswered: ["b"], answers: {} });
    expect(() => lockEarly(mixed, "a", three, [])).toThrow(/Quorum/);
  });

  it("never locks with no place, whoever is in: it waits for one", () => {
    for (const p of [plan(["a", "b"], { unanswered: ["b"], answers: {} }), plan(["a", "b", "c"])]) {
      expect(() => lockEarly(p, "a", [], [])).toThrow(/no place/);
      expect(lockStatus(p, [], [], effectiveDeadline(p) + 1)).toMatchObject({ action: "extend" });
      const ext = extendDeadline(p);
      expect(lockStatus(ext, [], [], effectiveDeadline(ext) + 1)).toEqual({ action: "wait_for_place", reason: "no_pitches" });
    }
  });

  it("groups of 3 and 12 keep quorum: half must vote on 3 places", () => {
    for (const n of [3, 12]) {
      const ids = Array.from({ length: n }, (_, i) => String.fromCharCode(97 + i));
      const p = plan(ids);
      const half = ids.slice(0, Math.ceil(n / 2));
      const votes = half.flatMap((m) => ["x", "y", "z"].map((pl) => vote(m, pl, "yes")));
      expect(turnout(p, three, votes)).toMatchObject({ quorum: true, alone: false });
      expect(turnout(p, three, votes.slice(3))).toMatchObject({ quorum: false, alone: false });
      expect(() => lockEarly(p, "a", three, votes.slice(3))).toThrow(/Quorum/);
    }
  });
});

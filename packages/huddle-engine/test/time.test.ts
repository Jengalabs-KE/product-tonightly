import { describe, expect, it } from "vitest";
import {
  autoConfirmWindow,
  bookingSlots,
  cantMakeIt,
  confirmWindow,
  inMemberIds,
  joinPlan,
  organiserLeaves,
  rejoin,
  timeOptions,
  answerTime,
} from "../src/index.js";
import { H, M, T0, member, plan } from "./fixtures.js";

describe("time overlap", () => {
  it("everyone says works: the suggested window is the top option", () => {
    const p = plan(["a", "b", "c"]);
    const [best] = timeOptions(p);
    expect(best?.range).toEqual(p.suggestedWindow);
    expect(best?.available).toEqual(["a", "b", "c"]);
    expect(best?.missing).toEqual([]);
  });

  it("intersects custom ranges and shows who is missing", () => {
    let p = plan(["a", "b", "c"]);
    p = answerTime(p, "b", { kind: "custom", ranges: [{ start: T0 + 1 * H, end: T0 + 4 * H }] });
    p = answerTime(p, "c", { kind: "custom", ranges: [{ start: T0 + 5 * H, end: T0 + 7 * H }] });
    const opts = timeOptions(p);
    expect(opts[0]?.range).toEqual({ start: T0 + 1 * H, end: T0 + 3 * H });
    expect(opts[0]?.available).toEqual(["a", "b"]);
    expect(opts[0]?.missing).toEqual(["c"]);
  });

  it("drops bands shorter than an hour when longer ones exist", () => {
    let p = plan(["a", "b"]);
    p = answerTime(p, "b", { kind: "custom", ranges: [{ start: T0 + 2 * H + 30 * M, end: T0 + 6 * H }] });
    const opts = timeOptions(p);
    // a+b overlap is only 30 minutes, so the hour-plus bands come first.
    expect(opts.every((o) => o.range.end - o.range.start >= H)).toBe(true);
  });

  it("can't make it removes a member from the overlap and from 'in'", () => {
    const p = cantMakeIt(plan(["a", "b", "c"]), "c", T0 - 3 * H);
    expect(inMemberIds(p)).toEqual(["a", "b"]);
    expect(timeOptions(p)[0]?.missing).toEqual([]);
  });

  it("a member can rejoin after can't make it", () => {
    const p = rejoin(cantMakeIt(plan(["a", "b"]), "b", T0), "b");
    expect(inMemberIds(p)).toEqual(["a", "b"]);
  });

  it("unanswered members count as in but are listed as missing from every band", () => {
    const p = plan(["a", "b"], { answers: { a: { kind: "works" } } });
    expect(inMemberIds(p)).toEqual(["a", "b"]);
    expect(timeOptions(p)[0]?.missing).toEqual(["b"]);
  });

  it("only the organiser confirms the window", () => {
    const p = plan(["a", "b"]);
    const range = { start: T0 + H, end: T0 + 2 * H };
    expect(() => confirmWindow(p, "b", range)).toThrow();
    expect(confirmWindow(p, "a", range).agreedWindow).toEqual(range);
  });

  it("after 2 hours with no confirmation the app takes the best window", () => {
    let p = plan(["a", "b"], { createdAt: T0 - 3 * H });
    p = answerTime(p, "b", { kind: "custom", ranges: [{ start: T0 + H, end: T0 + 5 * H }] });
    expect(autoConfirmWindow(p, T0 - 1 * H).agreedWindow).toEqual({ start: T0 + H, end: T0 + 3 * H });
    expect(autoConfirmWindow(p, T0 - 2.5 * H).agreedWindow).toBeUndefined();
  });

  it("booking slots stay inside the agreed range and the opening hours", () => {
    const range = { start: T0 + 30 * M, end: T0 + 3 * H };
    const slots = bookingSlots(range, "dinner");
    expect(slots[0]).toBe(T0 + 30 * M);
    expect(slots[slots.length - 1]! + 90 * M).toBeLessThanOrEqual(range.end);
    const closesEarly = bookingSlots(range, "dinner", [{ start: T0, end: T0 + 2 * H + 30 * M }]);
    expect(closesEarly.every((s) => s + 90 * M <= T0 + 2 * H + 30 * M)).toBe(true);
    expect(closesEarly.length).toBeLessThan(slots.length);
  });

  it("a late joiner is in; a plan caps at 40 people", () => {
    const p = joinPlan(plan(["a", "b"]), "z");
    expect(inMemberIds(p)).toContain("z");
    const big = plan(Array.from({ length: 40 }, (_, i) => `m${i}`));
    expect(() => joinPlan(big, "extra")).toThrow();
  });

  it("when the organiser leaves, the member who joined first takes over", () => {
    const members = [
      member("a", { joinedAt: 1 }),
      member("b", { joinedAt: 30 }),
      member("c", { joinedAt: 20 }),
    ];
    const p = organiserLeaves(plan(["a", "b", "c"]), members, T0);
    expect(p.organiserId).toBe("c");
    expect(inMemberIds(p)).toEqual(["b", "c"]);
  });
});

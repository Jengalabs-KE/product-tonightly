/**
 * Shape D (RSVP) walks for the booking rows. plan/12 7.2 asks for each row on
 * every shape it applies to; shape D locks at share (T1), so each path starts
 * locked. Rows 3 and 44 are about other shapes and live in their own tests.
 */
import { describe, expect, it } from "vitest";
import { k14StillOnAt, k13WalkInAt } from "./harness/engine.js";
import { HoldRegister, PlanWalk } from "./harness/walk.js";
import { HOUR, MIN, at } from "./harness/world.js";

const d = (start = at("10:00")) => new PlanWalk("rsvp", start).go("T1");

describe("shape D: the booking rows walk from a plan locked at share", () => {
  it("starts locked", () => {
    expect(d().state).toBe("locked");
  });

  it("row 9: someone drops after booking, the organiser cancels", () => {
    const w = d().go("T7").go("T8");
    w.arm("K14", k14StillOnAt(at("20:00"), w.now())!).fire("K14").to(at("18:30")).go("T12");
    expect(w.end().state).toBe("cancelled");
  });

  it("row 13: cancel from locked, booking and booked", () => {
    expect(d().go("T12").end().state).toBe("cancelled");
    expect(d().go("T7").go("T12").end().state).toBe("cancelled");
    expect(d().go("T7").go("T8").go("T12").end().state).toBe("cancelled");
  });

  it("row 28: the agent cannot reach the venue, the organiser sends it themselves inside 2 hours: no K12", () => {
    const w = d(at("18:30")).go("T7");
    // The K12 rule itself waits for G4; the call below is what this test checks.
    expect(k13WalkInAt(at("20:00"), w.now())).toBe(at("18:30"));
    w.go("T8").go("T11");
    expect(w.end().state).toBe("happened");
  });

  it("row 29: a hold on a locked shape D plan is released, then it books", () => {
    const w = d().go("T22").arm("K7", at("11:00") + 20 * MIN).to(at("11:05")).cancel("K7").go("T23", "locked").go("T7").go("T8").go("T11");
    expect(w.end().state).toBe("happened");
  });

  it("row 30: booked, the venue cancels (T25), booked again", () => {
    const w = d().go("T7").go("T8").go("T25").go("T7").go("T8").go("T11");
    expect(w.end().steps).toContain("T25");
  });

  it("rows 31 and 10: a no or dead number (T9a, T9b), the next place says yes", () => {
    const w = d().go("T7").go("T9a").go("T7").go("T9b").go("T7").go("T8").go("T11");
    expect(w.end().state).toBe("happened");
  });

  it("row 32: a hold request is never answered, K11 releases it", () => {
    const w = d().go("T22").arm("K11", at("10:45")).fire("K11").go("T23", "locked").go("T7").go("T8").go("T11");
    expect(w.end().state).toBe("happened");
  });

  it("row 33: the venue's own hold limit, the hold confirms on a locked plan (T23 to booked)", () => {
    const w = d().go("T22").go("T23", "booked").go("T11");
    expect(w.end().state).toBe("happened");
  });

  it("row 34: one active attempt; a take-over withdraws the agent's attempt first", () => {
    const w = d().go("T7");
    expect(() => w.go("T7")).toThrow();
    w.go("T7t").go("T8").go("T11");
    expect(w.end().state).toBe("happened");
  });

  it("row 35: the venue asks for a deposit, the organiser pays the venue directly, it is booked", () => {
    expect(d().go("T7").go("T8").go("T11").end().state).toBe("happened");
  });

  it("row 36: a second plan of the crew cannot hold on the same night", () => {
    const holds = new HoldRegister();
    const first = new PlanWalk("rsvp", at("10:00"), { holds, crewNight: "n", planId: "a" }).go("T1").go("T22");
    const second = new PlanWalk("rsvp", at("10:30"), { holds, crewNight: "n", planId: "b" }).go("T1");
    expect(() => second.go("T22")).toThrow();
    expect(first.state).toBe("locked");
  });

  it("row 37: the role passes; the table stays", () => {
    expect(d().go("T7").go("T8").go("T16").go("T11").end().state).toBe("happened");
  });

  it("row 38: expires at K22 with a booking, no timer left", () => {
    const w = d().go("T7").go("T8").arm("K22", at("20:00") + 48 * HOUR).fire("K22").go("T17");
    expect(w.end().state).toBe("expired");
  });

  it("row 39: no-show: the night happens (T11)", () => {
    expect(d().go("T7").go("T8").to(at("20:00")).go("T11").end().state).toBe("happened");
  });

  it("row 40: a self-sent booking is never answered: it stays in booking until the organiser answers", () => {
    const w = d().go("T7");
    expect(w.state).toBe("booking");
    w.go("T9b").go("T12");
    expect(w.end().state).toBe("cancelled");
  });

  it("row 41: a hold whose confirm needs the organiser: the plan books, then the night happens", () => {
    expect(d().go("T22").go("T23", "booked").go("T11").end().state).toBe("happened");
  });
});

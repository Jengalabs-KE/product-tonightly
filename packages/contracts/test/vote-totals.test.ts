import { describe, expect, it } from "vitest";
import { VOTE_TOTALS_NOTE, voteTotalsVisible } from "../src";

describe("one rule for vote totals (GD-10, DECISIONS 38)", () => {
  const rule = (voted: boolean, decided: boolean, hidden = false) => voteTotalsVisible({ voted, decided, hidden });

  it("while voting is open, totals show only after your own vote", () => {
    expect(rule(false, false)).toBe(false);
    expect(rule(true, false)).toBe(true);
  });
  it("once the plan is decided, everyone in it sees them", () => {
    expect(rule(false, true)).toBe(true);
  });
  it("an organiser who hid the votes wins over your own vote, until the decision", () => {
    expect(rule(true, false, true)).toBe(false);
    expect(rule(false, true, true)).toBe(true);
  });
  it("says so, and that a small plan is not anonymous", () => {
    expect(VOTE_TOTALS_NOTE).toMatch(/once you've voted/i);
    expect(VOTE_TOTALS_NOTE).toMatch(/small plan.*how each person voted/i);
  });
});

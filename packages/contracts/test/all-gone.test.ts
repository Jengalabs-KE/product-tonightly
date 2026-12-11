import { describe, expect, it } from "vitest";
import { ALL_GONE_LINE, allGoneText } from "../src";

type Plan = Parameters<typeof allGoneText>[0];
const plan = (over: Partial<Plan> = {}): Plan => ({ status: "voting", myState: "in", myRole: "member", pitchAllowance: { limit: 3, left: 3 }, ...over });
const gone = { status: "active" as const, mine: false };
const listed = { ...gone, target: { name: "Test Kitchen One" } } as unknown as Parameters<typeof allGoneText>[1][number];

describe("allGoneText", () => {
  it("is nothing while there is no pitch, one is still listed, or the plan is decided", () => {
    expect(allGoneText(plan(), [])).toBeNull();
    expect(allGoneText(plan(), [gone, listed])).toBeNull();
    expect(allGoneText(plan({ status: "locked" }), [gone])).toBeNull();
  });
  it("points to a new pitch only for someone who can make one", () => {
    expect(allGoneText(plan(), [gone])).toBe(`${ALL_GONE_LINE} Pitch another spot.`);
    expect(allGoneText(plan({ myState: "out" }), [gone])).toBe(ALL_GONE_LINE);
    expect(allGoneText(plan({ pitchAllowance: { limit: 1, left: 0 } }), [gone])).toBe(ALL_GONE_LINE);
  });
  it("tells a Loop member to take their own gone pitch back first", () => {
    const mine = { ...gone, mine: true };
    expect(allGoneText(plan({ loop: true as Plan["loop"] }), [mine])).toContain("Take back your own pitch first");
    expect(allGoneText(plan({ loop: true as Plan["loop"], myRole: "organiser" }), [mine])).toBe(`${ALL_GONE_LINE} Pitch another spot.`);
  });
});

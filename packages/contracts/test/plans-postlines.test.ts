import { describe, expect, it } from "vitest";
import { PlanLoop, PostLine } from "../src";

describe("lines to post (plg3n2b)", () => {
  const line = { kind: "lock", line: "It's on: Kito Grill, Mon 7 Dec, 8:00pm.", linkPath: "/p/abc123", people: 2 };

  it("a line is its words, the Plan's web path and how many people it is for, never who", () => {
    expect(PostLine.parse(line)).toEqual(line);
    expect(PostLine.parse({ ...line, linkPath: null }).linkPath).toBeNull();
    for (const kind of ["lock", "change", "reminder"]) expect(PostLine.safeParse({ ...line, kind }).success, kind).toBe(true);
    expect(PostLine.safeParse({ ...line, kind: "nudge" }).success).toBe(false);
    expect(PostLine.safeParse({ ...line, people: 1.5 }).success).toBe(false);
  });

  it("the Plan's loop block may carry them, and an older client's block without them still reads", () => {
    const loop = {
      mode: "simple", shape: "pick_place", headCount: null, cutoff: null, lockAt: null, rsvpBy: null, lockReason: null,
      decidedPitchId: null, slots: [],
    };
    expect(PlanLoop.safeParse(loop).success).toBe(true);
    const withLines = PlanLoop.parse({ ...loop, postLines: [line] });
    expect(withLines.postLines).toEqual([line]);
  });
});

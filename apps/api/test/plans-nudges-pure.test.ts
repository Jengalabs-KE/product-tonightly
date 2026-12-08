/**
 * T34 wiring that needs no database: the nudge timer reaches its job, the hand nudge is one POST
 * with no body, and the answer and the plan view carry counts only. The rules themselves are
 * tested in the engine (packages/huddle-engine/test/nudges.test.ts); the database cases are in
 * test/contract/plans-nudges.test.ts.
 */
import { NudgeVotersResponse, PlanNudge, routes } from "@tonightly/contracts";
import { describe, expect, it } from "vitest";
import { jobHandlers, TIMER_JOBS } from "../src/worker/handlers";

describe("T34 wiring", () => {
  it("the plan_nudge timer becomes the plan.nudge job, which has a handler", () => {
    expect(TIMER_JOBS.plan_nudge).toBe("plan.nudge");
    expect(jobHandlers["plan.nudge"]).toBeTypeOf("function");
  });

  it("the hand nudge is one POST on the Plan, for signed-in people, with no body", () => {
    const r = routes.nudgeVoters;
    expect(r.method).toBe("POST");
    expect(r.path).toBe("/plans/:planId/nudge");
    expect(r.access).toBe("user");
    expect("body" in r).toBe(false);
  });

  it("the answer and the plan view hold counts and times only, never people", () => {
    expect(Object.keys(PlanNudge.shape).sort()).toEqual(["allowed", "canNudge", "cannotReach", "closesAt", "nextAllowedAt"]);
    expect(Object.keys(NudgeVotersResponse.shape).sort()).toEqual(["nudge", "nudged"]);
    const parsed = NudgeVotersResponse.parse({
      nudged: 2,
      nudge: { canNudge: 0, cannotReach: 1, allowed: false, nextAllowedAt: "2026-12-11T12:00:00.000Z", closesAt: "2026-12-11T13:00:00.000Z", who: ["x"] },
    });
    expect(parsed.nudge).not.toHaveProperty("who");
  });
});

import { expect } from "../../support/test.js";
import { pendingFlow } from "../../support/pending.js";

// F-4, guest surface. Steps and the workstreams they wait for are in tests/e2e/flows.ts.
pendingFlow("F-4", "guest", async ({ world }) => {
    for (const s of ["voting", "locked", "happened"]) expect(world.tables.plans.some((p) => p.status === s)).toBe(true);
    expect(world.tables.plan_members.some((m) => m.joined_via === "link")).toBe(true);
  });

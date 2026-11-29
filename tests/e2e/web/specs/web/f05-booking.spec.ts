import { expect } from "../../support/test.js";
import { pendingFlow } from "../../support/pending.js";

// F-5, web surface. Steps and the workstreams they wait for are in tests/e2e/flows.ts.
pendingFlow("F-5", "web", async ({ world }) => {
    for (const b of ["quick_confirm", "counter_offer", "silent", "deposit_first"]) expect(world.fake_venues.some((v) => v.behaviour === b)).toBe(true);
  });

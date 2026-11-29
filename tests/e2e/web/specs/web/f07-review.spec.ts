import { expect } from "../../support/test.js";
import { pendingFlow } from "../../support/pending.js";

// F-7, web surface. Steps and the workstreams they wait for are in tests/e2e/flows.ts.
pendingFlow("F-7", "web", async ({ world }) => {
    expect(world.tables.visits.some((v) => v.evidence === "booking")).toBe(true);
  });

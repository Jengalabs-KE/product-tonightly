import { expect } from "../../support/test.js";
import { pendingFlow } from "../../support/pending.js";

// F-10, venue surface. Steps and the workstreams they wait for are in tests/e2e/flows.ts.
pendingFlow("F-10", "venue", async ({ world }) => {
    expect(world.tables.venue_claims.map((c) => c.status).sort()).toEqual(["pending", "verified", "verified"]);
  });

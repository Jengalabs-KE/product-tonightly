import { expect } from "../../support/test.js";
import { pendingFlow } from "../../support/pending.js";

// F-6, web surface. Steps and the workstreams they wait for are in tests/e2e/flows.ts.
pendingFlow("F-6", "web", async ({ world }) => {
    expect(world.venue_replies.length).toBeGreaterThan(0);
  });

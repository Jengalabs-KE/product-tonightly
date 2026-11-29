import { expect } from "../../support/test.js";
import { pendingFlow } from "../../support/pending.js";

// F-12, guest surface. Steps and the workstreams they wait for are in tests/e2e/flows.ts.
pendingFlow("F-12", "guest", async ({ world }) => {
    expect(world.posters.length).toBeGreaterThan(0);
    expect(world.venue_replies.some((r) => r.expected.class === "opt_out")).toBe(true);
  });

import { expect } from "../../support/test.js";
import { pendingFlow } from "../../support/pending.js";

// F-8, guest surface. Steps and the workstreams they wait for are in tests/e2e/flows.ts.
pendingFlow("F-8", "guest", async ({ world }) => {
    expect(world.tables.party_details).toHaveLength(1);
    expect(world.tables.party_rsvps.some((r) => !r.accepted)).toBe(true);
  });

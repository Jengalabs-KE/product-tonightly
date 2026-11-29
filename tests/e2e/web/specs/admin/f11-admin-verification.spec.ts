import { expect } from "../../support/test.js";
import { pendingFlow } from "../../support/pending.js";

// F-11, admin surface. Steps and the workstreams they wait for are in tests/e2e/flows.ts.
pendingFlow("F-11", "admin", async ({ world }) => {
    expect(world.tables.staff_roles).toHaveLength(4);
    expect(world.posters.some((p) => p.expected.flags.includes("payment_to_personal_number"))).toBe(true);
  });

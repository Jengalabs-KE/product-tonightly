import { expect } from "../../support/test.js";
import { pendingFlow } from "../../support/pending.js";

// F-3, web surface. Steps and the workstreams they wait for are in tests/e2e/flows.ts.
pendingFlow("F-3", "web", async ({ world }) => {
    expect(world.tables.menus.some((m) => m.confirmed_by_venue_at)).toBe(true);
    expect(world.tables.places.some((p) => p.status === "closed_permanently")).toBe(true);
  });

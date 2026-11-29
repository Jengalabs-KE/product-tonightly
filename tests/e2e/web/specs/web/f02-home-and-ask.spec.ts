import { expect } from "../../support/test.js";
import { pendingFlow } from "../../support/pending.js";

// F-2, web surface. Steps and the workstreams they wait for are in tests/e2e/flows.ts.
pendingFlow("F-2", "web", async ({ world }) => {
    const rooftops = world.tables.places.filter((p) => p.subcategory === "rooftop" && p.listing_status === "live");
    expect(rooftops.length).toBeGreaterThan(0);
    expect(world.tables.places.some((p) => p.age_limit === 18)).toBe(true);
  });

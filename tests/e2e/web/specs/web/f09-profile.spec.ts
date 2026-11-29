import { expect } from "../../support/test.js";
import { pendingFlow } from "../../support/pending.js";

// F-9, web surface. Steps and the workstreams they wait for are in tests/e2e/flows.ts.
pendingFlow("F-9", "web", async ({ world, person }) => {
    const esther = world.tables.user_profiles.find((p) => p.user_id === person("esther").id)!;
    expect(esther.privacy.hide_from_search).toBe(true);
  });

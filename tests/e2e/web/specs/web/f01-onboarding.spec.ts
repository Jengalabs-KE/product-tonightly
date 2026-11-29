import { expect } from "../../support/test.js";
import { pendingFlow } from "../../support/pending.js";

// F-1, web surface. Steps and the workstreams they wait for are in tests/e2e/flows.ts.
pendingFlow("F-1", "web", async ({ person }) => {
    expect(person("wanjiru").declared_18_plus).toBe(true);
    expect(person("tumaini").declared_18_plus).toBe(false);
  });

import type { UserRow, World } from "@tonightly/fixtures";
import { flow, type Flow, type WebSurface } from "../../flows.js";
import { expect, test } from "./test.js";

export type Preconditions = (args: { world: World; person: (key: string) => UserRow }) => Promise<void>;

/**
 * Declares a flow for one surface. The first test checks the fixture data
 * the flow needs is there (it runs now, with no browser). Each step is a
 * `fixme` test naming the workstreams it waits for. Replace a step with a
 * real test when its screens merge; drop this helper when all are real.
 */
export function pendingFlow(id: Flow["id"], surface: WebSurface, preconditions?: Preconditions): void {
  const f = flow(id);
  if (!f.web.includes(surface)) throw new Error(`${id} does not run on ${surface}`);
  test.describe(`${f.id} ${f.title} [${surface}]`, () => {
    test(`fixtures for ${f.id} are ready`, async ({ world, person }) => {
      expect(world.tables.places.length).toBeGreaterThan(0);
      if (preconditions) await preconditions({ world, person });
    });
    for (const [i, step] of f.steps.entries()) {
      test.fixme(`${i + 1}. ${step} (waits for ${f.waitsFor.join(", ")})`, async () => {});
    }
  });
}

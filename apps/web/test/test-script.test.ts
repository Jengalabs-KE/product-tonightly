/** `pnpm --filter @tonightly/web test <file>` runs that file alone; with no name it runs everything. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain script, no types
import { steps } from "../scripts/test.mjs";

const pkg = JSON.parse(readFileSync(join(import.meta.dirname, "..", "package.json"), "utf8")) as { scripts: { test: string } };

describe("the web test script", () => {
  it("is scripts/test.mjs", () => expect(pkg.scripts.test).toBe("node scripts/test.mjs"));

  it("runs every test, then the first-screen check", () => {
    expect(steps([])).toEqual([["vitest", "run"], ["node", "scripts/first-screen-check.mjs"]]);
  });

  it("runs only what was named, and no build", () => {
    expect(steps(["test/budget.test.ts"])).toEqual([["vitest", "run", "test/budget.test.ts"]]);
    // pnpm and turbo may pass the "--" through.
    expect(steps(["--", "test/budget.test.ts"])).toEqual([["vitest", "run", "test/budget.test.ts"]]);
  });
});

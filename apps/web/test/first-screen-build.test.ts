/** The first-screen check's build must not reuse API answers that an earlier run cached. */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
// @ts-expect-error plain script, no types
import { buildFresh } from "../scripts/build-lib.mjs";

const DIST = ".next-budget";

describe("first-screen check build", () => {
  let web = "";
  const stored = () => join(web, DIST, "cache", "fetch-cache", "old-reply");
  const compiled = () => join(web, DIST, "cache", "compiled");

  beforeEach(() => {
    web = mkdtempSync(join(tmpdir(), "first-screen-"));
    mkdirSync(join(web, DIST, "cache", "fetch-cache"), { recursive: true });
    writeFileSync(stored(), "an answer from the last run");
    writeFileSync(compiled(), "compile cache");
  });
  afterEach(() => rmSync(web, { recursive: true, force: true }));

  it("deletes the stored API answers before building, and keeps the compile cache", async () => {
    let seen: boolean[] = [];
    await buildFresh(web, DIST, async () => {
      seen = [existsSync(stored()), existsSync(compiled())];
    });
    expect(seen).toEqual([false, true]);
  });

  it("builds when there is no earlier build", async () => {
    rmSync(join(web, DIST), { recursive: true });
    let built = false;
    await buildFresh(web, DIST, async () => {
      built = true;
    });
    expect(built).toBe(true);
  });

  it("puts tsconfig.json back, even when the build fails", async () => {
    const config = join(web, "tsconfig.json");
    writeFileSync(config, "before");
    await expect(
      buildFresh(web, DIST, async () => {
        writeFileSync(config, "rewritten by the build");
        throw new Error("build failed");
      }),
    ).rejects.toThrow("build failed");
    expect(readFileSync(config, "utf8")).toBe("before");
  });
});

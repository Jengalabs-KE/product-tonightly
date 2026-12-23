/** A checkout that ran the web tests holds a large `.next-budget` folder: neither staging image takes it. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const STAGING = join(import.meta.dirname, "..", "..", "..", "infra", "staging");

describe("staging images", () => {
  it.each(["web", "api"])("the %s image leaves the check's build folder out", (name) => {
    expect(readFileSync(join(STAGING, `${name}.Dockerfile.dockerignore`), "utf8").split("\n")).toContain("**/.next-budget");
  });
});

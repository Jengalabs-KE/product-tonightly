/** The album migration keeps its own version: four other branches use 20261208140000. */
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const dir = fileURLToPath(new URL("../../supabase/migrations/", import.meta.url));

describe("pt41 album migration version", () => {
  it("is 20261208140100 and not 20261208140000", () => {
    const files = readdirSync(dir).filter((f) => f.includes("pt41_01_plan_album"));
    expect(files).toEqual(["20261208140100_pt41_01_plan_album.sql"]);
  });

  it("no migration version is used twice", () => {
    const versions = readdirSync(dir).filter((f) => f.endsWith(".sql")).map((f) => f.split("_")[0]);
    const dup = versions.filter((v, i) => versions.indexOf(v) !== i);
    expect(dup).toEqual([]);
  });
});

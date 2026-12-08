/** pt42 fix1: the night asks migration keeps a version of its own. Pure: no database. */
import { readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const dir = resolve(dirname(fileURLToPath(import.meta.url)), "../../../supabase/migrations");
const files = readdirSync(dir).filter((f) => f.endsWith(".sql"));
const version = (f: string) => f.split("_")[0];

describe("pt42 night asks migration version", () => {
  it("uses 20261208140500, not the version four other branches use", () => {
    expect(files).toContain("20261208140500_pt42_01_night_asks.sql");
    expect(files).not.toContain("20261208140000_pt42_01_night_asks.sql");
  });

  it("shares its version with no other migration", () => {
    expect(files.filter((f) => version(f) === "20261208140500")).toEqual(["20261208140500_pt42_01_night_asks.sql"]);
  });
});

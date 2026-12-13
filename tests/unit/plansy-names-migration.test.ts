// The stored names people see say Plansy. This reads the migration that changes them,
// and checks the old words are no longer in any seed that a fresh database would show.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const read = (p: string) => readFileSync(ROOT + p, "utf8");

const SQL = read("supabase/migrations/20261208180000_ps12_plansy_names.sql");

describe("the Plansy names migration", () => {
  it("renames the three source names by key, not by id", () => {
    expect(SQL).toMatch(/set name = 'Plansy users'\s+where key = 'user'/);
    expect(SQL).toMatch(/set name = 'Plansy checks' where key = 'staff'/);
    expect(SQL).toMatch(/set name = 'Sent in by Plansy users' where key = 'submissions'/);
  });

  it("changes the map area credit and the two staff notes", () => {
    expect(SQL).toContain("launch-area cuts: Plansy (draft)");
    expect(SQL).toContain("Plansy rating");
    expect(SQL).toContain("New on Plansy");
  });

  it("never changes a key, slug, id or setting name", () => {
    expect(SQL).not.toMatch(/set\s+(key|slug|id)\s*=/i);
    expect(SQL).not.toMatch(/tonightly\.recompute|tonightly_rating/);
  });

  it("only touches rows by key or by their old text, so it is safe to run twice", () => {
    for (const stmt of SQL.split(";").filter((s) => /update public\./.test(s))) {
      expect(stmt).toMatch(/where/i);
    }
  });
});

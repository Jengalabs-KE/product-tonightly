/**
 * pxwalk15 round 1, major 3: what a typed search matches, as the database matches it. Made-up names; nothing is stored.
 */
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { DB_URL } from "./harness.ts";

vi.mock("server-only", () => ({}));
const { searchTerm } = await import("../../src/server/data.ts");

const NAMES = [
  "Made-up Grill (Test Road)", "Made-up Bar, Upstairs", "Made-up 100% Club", "Made-up snake_case Cafe", 'Made-up "Quoted" House',
  "Made-up Ann's Place", "Made-up back\\slash Den", "Made-up Star * Room", "Made-up Plain Room",
];

let db: pg.Client;
beforeAll(async () => {
  db = new pg.Client({ connectionString: DB_URL });
  await db.connect();
});
afterAll(async () => db.end());

const found = async (q: string) =>
  (await db.query<{ n: string }>("select n from unnest($1::text[]) n where n ilike $2", [NAMES, `%${searchTerm(q)}%`])).rows.map((r) => r.n);

describe("a search typed on the console", () => {
  it.each(NAMES)("finds %s by its whole name", async (name) => {
    expect(await found(name)).toContain(name);
  });

  it("finds only the names that hold a lone sign, and never all of them", async () => {
    for (const [sign, holders] of [["%", 1], ["_", 1], ['"', 1], ["'", 1], ["\\", 1]] as const) expect(await found(sign), sign).toHaveLength(holders);
    for (const signs of ["%%", "__", '""', "''", "\\\\", "((", ",,", "**"]) expect(await found(signs), signs).toEqual([]);
  });
});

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

/** pxwalk15 round 2, #1 and #2. */
describe("a name copied from somewhere else", () => {
  const PAIRS: [string, string][] = [
    ["Made-up Ann\u2019s Corner", "Ann's Corner"],
    ["Made-up Ann's Place", "Ann\u2019s Place"],
    ["Made-up \u201cCurly\u201d Yard", '"Curly" Yard'],
    ['Made-up "Quoted" House', "\u201cQuoted\u201d House"],
  ];
  const all = [...NAMES, ...PAIRS.map(([n]) => n)];
  const matched = async (q: string) => (await db.query<{ n: string }>("select n from unnest($1::text[]) n where n ilike $2", [all, `%${searchTerm(q)}%`])).rows.map((r) => r.n);

  it.each(PAIRS)("finds %s when %s is typed", async (name, typed) => {
    expect(await matched(typed)).toContain(name);
  });

  it("finds a name typed with two spaces or a tab for one", async () => {
    expect(await matched("Made-up  Plain \t Room")).toEqual(["Made-up Plain Room"]);
  });

  /** pxwalk14 round 1, minor 6. */
  it("finds a name stored with two spaces, by its whole name and with one space typed", async () => {
    all.push("Made-up  Double  Room");
    for (const typed of ["Made-up  Double  Room", "Made-up Double Room"]) expect(await matched(typed)).toEqual(["Made-up  Double  Room"]);
    all.pop();
  });

  it("finds nothing for signs that stand for any one, with only spaces between them", async () => {
    for (const signs of ["( )", "( ( (", ", ,", '" "', "\u2019 \u2019", "* *"]) expect(await matched(signs), signs).toEqual([]);
  });
});

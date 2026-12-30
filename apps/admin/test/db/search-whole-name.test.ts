/**
 * pxwalk14 round 2, major 1: a listing is always found by its whole name. The console's own searches run against
 * the real database; only the web layer between them is a stand-in, which turns each query into SQL as that layer
 * does. Made-up names, in one transaction that is rolled back.
 */
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { DB_URL } from "./harness.ts";

type Row = Record<string, unknown>;
const h = vi.hoisted(() => ({ run: null as null | ((sql: string, values: unknown[]) => Promise<unknown[]>) }));

class Query {
  private where: string[] = [];
  private values: unknown[] = [];
  private by: string[] = [];
  private size = 1000;
  constructor(private table: string) {}
  private add(column: string, op: string, v: unknown) {
    this.values.push(v);
    this.where.push(`"${column}" ${op} $${this.values.length}`);
    return this;
  }
  select() { return this; }
  eq(c: string, v: unknown) { return this.add(c, "=", v); }
  gte(c: string, v: unknown) { return this.add(c, ">=", v); }
  lt(c: string, v: unknown) { return this.add(c, "<", v); }
  ilike(c: string, v: string) { return this.add(c, "ilike", v.replaceAll("*", "%")); }
  filter(c: string, op: string, v: string) {
    if (op !== "imatch") throw new Error(`no stand-in for ${op}`);
    return this.add(c, "~*", v);
  }
  order(c: string, o?: { ascending?: boolean }) { this.by.push(`"${c}"${o?.ascending === false ? " desc" : ""}`); return this; }
  limit(n: number) { this.size = n; return this; }
  then(ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) {
    const sql = `select * from public.${this.table} ${this.where.length ? `where ${this.where.join(" and ")}` : ""} ${this.by.length ? `order by ${this.by.join(", ")}` : ""} limit ${this.size}`;
    return h.run!(sql, this.values).then((data) => ({ data, error: null })).then(ok, bad);
  }
}
vi.mock("server-only", () => ({}));
vi.mock("../../src/server/supabase.ts", () => ({ staffClient: () => ({ from: (t: string) => new Query(t) }) }));
const { eventList, listingSearch, placeSearch } = await import("../../src/server/data.ts");
const staff = { userId: "me", firstName: "Wairimu", roles: ["ops"], accessToken: "t", aal: "aal1" } as never;

const NAMES = [
  "The Bar", "The Grill", "The Club", "Bar One", "The Tea Room", "A Bar", "Bar", "Club 9", "The Bar & Grill", "On The Roof",
  "The  Double", "The   Triple  Gap", "The\u00a0Nobreak Bar", " The Edge ", "The Tab\tBar",
  "The Grill (Test Road)", "(The) Room", "The Bar [Annex]", "The {Curly} Den", "((Rings)) Bar", "The Bar, Upstairs", "Tea, Cake, Bar", ",The Comma",
  "The 100% Bar", "% The Sign", "The 5%, Club", "The snake_case Bar", "_ The Line",
  "The Ann's Bar", "The Ann\u2019s Den", "The \"Quoted\" Bar", "The \u201cCurly\u201d Bar", "'The' Single", "The Bean`s Bar",
  "The Star * Bar", "* The Star", "The Bar.", "The Bar?", "The Bar+", "The Bar^2", "The $5 Bar", "The Bar | Den", "The Back\\slash Bar", "\\d The Digit",
  "***: The Bar", "(?i) The Bar", "The Bar!", "The Bar: Den", "The Bar / Den", "The Bar #1", "The Bar - Den", "The Café Bar", "THE LOUD BAR", "The Bar The Bar",
];
const COPIES = 60;
/** Sixty names that sort first and hold the name: half with other words between its own, half with the name whole. */
const lookAlikes = (name: string) =>
  Array.from({ length: COPIES }, (_, i) => `AA ${String(i).padStart(2, "0")} ${i % 2 ? name : name.trim().replace(/\s+/g, " Azure Made ")} Yard`);

let db: pg.Client;
const add = async (names: string[]) => {
  await db.query(`insert into public.places (name, category, location, listing_status)
    select n, 'food', extensions.st_point(36.8, -1.28)::extensions.geography, 'live' from unnest($1::text[]) n`, [names]);
  await db.query(`insert into public.events (title, venue_text, starts_at, listing_status)
    select n, 'Made-up Hall', now() + interval '30 days' - make_interval(secs => o), 'live' from unnest($1::text[]) with ordinality u(n, o)`, [[...names].reverse()]);
  await db.query(`insert into public.activities (city_id, area_id, title, kind, point, listing_status)
    select a.city_id, a.id, n, 'other', extensions.st_point(36.8, -1.28)::extensions.geography, 'live'
    from unnest($1::text[]) n, (select id, city_id from public.areas where city_id is not null order by id limit 1) a`, [names]);
};
const inTurn = async (work: () => Promise<void>) => {
  await db.query("savepoint s");
  try { await work(); } finally { await db.query("rollback to savepoint s"); }
};

beforeAll(async () => {
  db = new pg.Client({ connectionString: DB_URL });
  await db.connect();
  await db.query("begin");
  await db.query("set local session_replication_role = replica"); // the search reads the rows; what other parts do with new rows is not needed
  let last: Promise<unknown> = Promise.resolve();
  h.run = (sql, values) => {
    const next = last.then(() => db.query(sql, values)).then((r) => r.rows as Row[]);
    last = next.catch(() => null);
    return next;
  };
  await add(NAMES.flatMap((n) => [...lookAlikes(n), n]));
});
afterAll(async () => {
  await db.query("rollback");
  await db.end();
});

const names = (list: Row[]) => list.map((r) => String(r.name ?? r.title));

describe(`the whole name, against ${COPIES} names that hold it`, () => {
  it("has at least 40 names in the table", () => expect(new Set(NAMES).size).toBeGreaterThanOrEqual(40));

  it.each(NAMES)("%j comes first in every search", async (name) => {
    expect(names(await placeSearch(staff, name))[0]).toBe(name);
    expect(names(await eventList(staff, { q: name }))[0]).toBe(name);
    const found = await listingSearch(staff, name);
    for (const kind of ["places", "events", "activities"] as const) expect(names(found[kind])[0], kind).toBe(name);
    expect(found.cut).toEqual(["places", "events", "things to do"]);
  });

  it("comes first in other letters, with one space for two, and with the other kind of quote mark", async () => {
    for (const [typed, name] of [
      ["the grill", "The Grill"], ["the loud bar", "THE LOUD BAR"], ["The Double", "The  Double"], ["The Triple Gap", "The   Triple  Gap"],
      ["The Nobreak Bar", "The\u00a0Nobreak Bar"], ["The Tab Bar", "The Tab\tBar"], ["The  Tea   Room ", "The Tea Room"],
      ["The Ann\u2019s Bar", "The Ann's Bar"], ["The Ann's Den", "The Ann\u2019s Den"], ['The "Curly" Bar', "The \u201cCurly\u201d Bar"], ["The Bean's Bar", "The Bean`s Bar"],
    ] as const) {
      expect(names(await placeSearch(staff, typed))[0], typed).toBe(name);
      expect(names((await listingSearch(staff, typed)).places)[0], typed).toBe(name);
    }
  });

  it("takes a sign as itself, not as any sign", async () => {
    await inTurn(async () => {
      await add(["Zed (One)", "Zed -One-", "Zed 5% Off", "Zed 55 Off", "Zed, Two", "Zed. Two", "Zed's", "Zedas"]);
      for (const [typed, only] of [["Zed (One)", "Zed (One)"], ["Zed 5% Off", "Zed 5% Off"], ["Zed, Two", "Zed, Two"], ["Zed's", "Zed's"]] as const)
        expect(names(await placeSearch(staff, typed)), typed).toEqual([only]);
    });
  });
});

describe("a list that is cut", () => {
  it("does not say so when all that match are shown", async () => {
    await inTurn(async () => {
      await add(Array.from({ length: 15 }, (_, i) => `Zed Hall ${i}`));
      const all = await listingSearch(staff, "Zed Hall");
      expect(all.places).toHaveLength(15);
      expect(all.cut).toEqual([]);
      await add(["Zed Hall 15"]);
      const some = await listingSearch(staff, "Zed Hall");
      expect(some.places).toHaveLength(15);
      expect(some.cut).toEqual(["places", "events", "things to do"]);
    });
  });

  it("keeps every listing of one name, the letters as typed first", async () => {
    await inTurn(async () => {
      await add([...Array.from({ length: 70 }, () => "ZED CHAIN"), "Zed Chain", ...Array.from({ length: 20 }, () => "Zed Chain East")]);
      for (const list of [await placeSearch(staff, "Zed Chain"), (await listingSearch(staff, "Zed Chain")).places]) {
        expect(names(list)[0]).toBe("Zed Chain");
        expect(list).toHaveLength(71);
      }
      expect((await listingSearch(staff, "Zed Chain")).cut).toEqual(["places", "events", "things to do"]);
    });
  });

  it("the events list, which holds 200, keeps the name too", async () => {
    await inTurn(async () => {
      await add([...Array.from({ length: 230 }, (_, i) => `The Azure ${i} Zed`), "The Zed"]);
      expect(names(await eventList(staff, { q: "The Zed" }))).toEqual(["The Zed"]);
      await add(Array.from({ length: 230 }, (_, i) => `At The Zed ${i}`));
      const list = names(await eventList(staff, { q: "The Zed" }));
      expect(list).toHaveLength(200);
      expect(list[0]).toBe("The Zed");
    });
  });
});

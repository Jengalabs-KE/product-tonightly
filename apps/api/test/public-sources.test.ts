/**
 * pdgmp fix2: no public read of `place_sources` returns a `google_maps_web` row. These checks need no
 * database: a fake `db` records the SQL and values of each read and shows the source is left out.
 */
import { describe, expect, it } from "vitest";
import { DbCatalog } from "../src/modules/ask/catalog";
import { NON_PUBLIC_SOURCE } from "../src/modules/places/public-sources";
import { placeHandlers } from "../src/modules/places/routes";
import type { Deps } from "../src/deps";

type Call = { sql: string; values: unknown[] };

/** A tagged-template stand-in for a postgres.js transaction; `reply` picks the rows for each call. */
function fakeDb(reply: (sql: string) => unknown[]) {
  const calls: Call[] = [];
  const tx = (strings: TemplateStringsArray, ...values: unknown[]) => {
    const sql = strings.join("?");
    calls.push({ sql, values });
    return Promise.resolve(reply(sql));
  };
  const run = async (_user: unknown, fn: (t: typeof tx) => unknown) => fn(tx);
  return { calls, db: { asCaller: run, service: run } };
}

const leavesOut = (c: Call) => /source\s*<>\s*\?/.test(c.sql) && c.values.includes(NON_PUBLIC_SOURCE);

describe("public reads of place_sources leave google_maps_web out", () => {
  it("getPlace credits: signed out and signed in", async () => {
    for (const auth of [null, { userId: "00000000-0000-0000-0000-000000000001" }]) {
      const { calls, db } = fakeDb((sql) => (sql.includes("public.places p") ? [{ id: "p1", name: "X", category: "food" }] : []));
      // The credits read is the second call; the rest of getPlace needs other tables, so stop there.
      const deps = { db } as unknown as Deps;
      await placeHandlers.getPlace!({ deps, auth, params: { placeId: "p1" } } as never).catch(() => undefined);
      const credits = calls.find((c) => c.sql.includes("public.place_sources"));
      expect(credits, "getPlace reads place_sources").toBeDefined();
      expect(leavesOut(credits!)).toBe(true);
    }
  });

  it("ask catalog sources", async () => {
    const { calls, db } = fakeDb(() => []);
    const catalog = new DbCatalog({ db } as unknown as Deps);
    await catalog.get("00000000-0000-0000-0000-000000000002");
    const read = calls.find((c) => c.sql.includes("public.place_sources"));
    expect(read, "the catalog reads place_sources").toBeDefined();
    expect(leavesOut(read!)).toBe(true);
  });
});

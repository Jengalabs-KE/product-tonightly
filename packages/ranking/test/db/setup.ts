import { buildWorld } from "@tonightly/fixtures";
import type pg from "pg";
import { createRanking } from "../../src/client.js";
import { connect } from "../../scripts/db.js";
import { loadFixtures } from "../../scripts/load-fixtures.js";

/** Friday 5 February 2027, 19:00 in Nairobi: the fixture world's launch-week evening. */
export const AT = "2027-02-05T16:00:00Z";
export const world = buildWorld();

export async function openDb(): Promise<pg.Client> {
  const db = await connect();
  const n = (await db.query<{ n: number }>("select count(*)::int as n from public.users where first_name = 'Amani'")).rows[0]!.n;
  if (n === 0) await loadFixtures(db);
  return db;
}

/** Run inside a transaction that is always rolled back, so tests can change data freely. */
export async function inTx<T>(db: pg.Client, fn: () => Promise<T>): Promise<T> {
  await db.query("begin");
  try {
    await db.query("select set_config('tonightly.source', 'staff', true)");
    return await fn();
  } finally {
    await db.query("rollback");
  }
}

export function ranking(db: pg.Client) {
  return createRanking({ db, cacheMs: 0 });
}

export const personId = (key: string) => world.tables.users.find((u) => u.fixture_key === `person:${key}`)!.id;

/** A made-up person, inserted for one test (rolled back). */
export async function newPerson(db: pg.Client, opts: { trust?: number; area?: string; adult?: boolean } = {}): Promise<string> {
  const id = (await db.query<{ id: string }>("select gen_random_uuid() as id")).rows[0]!.id;
  await db.query("insert into auth.users (id) values ($1)", [id]);
  await db.query(
    "insert into public.users (id, kind, first_name, city_id, declared_18_plus, trust_score) values ($1, 'member', 'Testy', (select id from public.cities where slug = 'nairobi'), $2, $3)",
    [id, opts.adult ?? true, opts.trust ?? 0.5],
  );
  await db.query(
    "insert into public.user_profiles (user_id, home_area_id) values ($1, (select id from public.areas where slug = $2))",
    [id, opts.area ?? "westlands"],
  );
  return id;
}

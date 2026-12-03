import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import pg from "pg";

/**
 * Before the collections flow: the b21 migrations and this part's SQL on the shared local database
 * (both idempotent), the demo staff from the seed, then made-up venues with known check dates and a
 * clean "New this month" collection. Everything is invented (repo rule 2).
 */
export const DB = process.env.ADMIN_SEED_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54422/postgres";
export const FRESH_VENUES = ["E2E Collection Venue 1", "E2E Collection Venue 2", "E2E Collection Venue 3", "E2E Collection Venue 4", "E2E Collection Venue 5"];
export const STALE_VENUE = "E2E Collection Stale Cafe";
export const UNCHECKED_VENUE = "E2E Collection Unchecked Cafe";

const id = (n: number) => `00000000-0000-4c0e-8000-${String(n).padStart(12, "0")}`;

export default async function globalSetup() {
  if (process.env.ADMIN_E2E_SKIP_SEED === "1") return;
  const cwd = fileURLToPath(new URL("..", import.meta.url));
  execFileSync("bash", ["scripts/db-apply.sh"], { cwd, stdio: "inherit" });
  const container = process.env.SUPABASE_DB_CONTAINER ?? "supabase_db_tonightly";
  execFileSync("docker", ["exec", "-i", container, "psql", "-U", "postgres", "-d", "postgres", "-X", "-q", "-v", "ON_ERROR_STOP=1", "--single-transaction"], {
    cwd,
    stdio: ["pipe", "inherit", "inherit"],
    input: readFileSync(fileURLToPath(new URL("../src/collections/sql/b21_02_collections.sql", import.meta.url))),
  });
  execFileSync("pnpm", ["exec", "tsx", "scripts/seed.ts"], { cwd, stdio: "inherit" });

  const c = new pg.Client({ connectionString: DB });
  await c.connect();
  try {
    await c.query("begin");
    await c.query("delete from public.curated_collections where slug = 'new-this-month'");
    await c.query("select set_config('tonightly.source', 'fx-vendor', true)");
    await c.query("select set_config('tonightly.admin_listing', 'on', true)");
    const venues: [number, string, number | null][] = [
      ...FRESH_VENUES.map((name, i): [number, string, number | null] => [i + 1, name, 1]),
      [20, STALE_VENUE, 60],
      [21, UNCHECKED_VENUE, null],
    ];
    for (const [n, name, daysAgo] of venues) {
      await c.query(
        `insert into public.places (id, name, category, location, status, listing_status, source_ids, booking_method)
         values ($1, $2, 'food', extensions.st_setsrid(extensions.st_makepoint(36.8108 + $3::numeric / 1000, -1.2676), 4326)::extensions.geography,
                 'open', 'live', '{}', 'whatsapp')
         on conflict (id) do update set listing_status = 'live', status = 'open'`,
        [id(n), name, n],
      );
      await c.query(
        `update public.places set last_verified = case when $2::numeric is null then null else now() - ($2::numeric * interval '1 day') end where id = $1`,
        [id(n), daysAgo],
      );
    }
    await c.query("commit");
  } catch (err) {
    await c.query("rollback");
    throw err;
  } finally {
    await c.end();
  }
}

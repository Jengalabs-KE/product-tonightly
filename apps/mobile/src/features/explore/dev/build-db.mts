/**
 * Builds B13's own preview and test database (default `tonightly_mobile_hub`) on the shared local
 * stack: every migration (apps/api/scripts/test-db.sh), then B33's made-up Nairobi through B25's
 * loader (places, events, deals, Takes, follows, menus), anchored to now so "tonight" is tonight,
 * then the search documents. The shared `postgres` database is never touched.
 *
 *   node --import ../api/node_modules/tsx/dist/esm/index.mjs src/features/explore/dev/build-db.mts
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { loadFixtures } from "../../../../../../packages/ranking/scripts/load-fixtures.ts";

// pg comes from B25's package (the app itself has no database driver).
const pg = createRequire(new URL("../../../../../../packages/ranking/package.json", import.meta.url))("pg");
const DB = process.env.HUB_DB ?? "tonightly_mobile_hub";
if (!/^tonightly_mobile_[a-z0-9_]{2,30}$/.test(DB)) throw new Error("HUB_DB must be tonightly_mobile_<name>, never postgres");

/** The demo sign-in number (mock SMS range +254 000 ...). */
export const DEMO_PHONE = "+254000000001";
/** A second made-up person who has never answered the location ask (consents are append-only). */
export const DEMO_PHONE_2 = "+254000000002";

const root = fileURLToPath(new URL("../../../../../../", import.meta.url));
execFileSync("bash", [`${root}apps/api/scripts/test-db.sh`], { env: { ...process.env, TEST_DB_NAME: DB }, stdio: "inherit" });

const db = new pg.Client({ connectionString: `postgresql://postgres:postgres@127.0.0.1:54422/${DB}`, application_name: "b13-build-db" });
await db.connect();
try {
  const counts = await loadFixtures(db as never, { anchor: new Date() });
  await db.query("select ranking.refresh_dirty()");
  // A made-up fixture person signs in with a made-up number in the mock-SMS range, so previews and
  // screenshots show the hub with live plans, follows and a saved allergy (peanut, to show the menu filter).
  await db.query(`update public.users set phone_hash = private.phone_hash($1)
                   where id = (select u.id from public.users u join public.user_sensitive s on s.user_id = u.id
                                where 'peanut' = any (s.allergies)
                                order by (select count(*) from public.plan_members pm join public.plans p on p.id = pm.plan_id
                                           where pm.user_id = u.id and p.status in ('gathering', 'voting')) desc, u.id limit 1)`, [DEMO_PHONE]);
  await db.query(`update public.users set phone_hash = private.phone_hash($1)
                   where id = (select u.id from public.users u where u.phone_hash is null
                                and not exists (select 1 from public.consents c where c.user_id = u.id and c.type = 'location')
                                order by u.id limit 1)`, [DEMO_PHONE_2]);
  console.log(`Built ${DB}:`, JSON.stringify(counts));
} finally {
  await db.end();
}

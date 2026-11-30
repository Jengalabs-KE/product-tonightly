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

const root = fileURLToPath(new URL("../../../../../../", import.meta.url));
execFileSync("bash", [`${root}apps/api/scripts/test-db.sh`], { env: { ...process.env, TEST_DB_NAME: DB }, stdio: "inherit" });

const db = new pg.Client({ connectionString: `postgresql://postgres:postgres@127.0.0.1:54422/${DB}`, application_name: "b13-build-db" });
await db.connect();
try {
  const counts = await loadFixtures(db as never, { anchor: new Date() });
  await db.query("select ranking.refresh_dirty()");
  console.log(`Built ${DB}:`, JSON.stringify(counts));
} finally {
  await db.end();
}

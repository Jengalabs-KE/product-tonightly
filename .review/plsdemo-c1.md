Check: 5
Fixed: 1
Still open: 4
Tests: pass
1. [fixed] major supabase/migrations/20261209120000_city_bbox_no_overlap.sql (file name) The city box migration now has version 20261209120000. A scan of all 1072 refs (origin/main, origin/oracle/*, origin/claude/*, origin/cloud/*) after a fresh fetch finds 20261209120000 only on origin/oracle/plsdemo and this check branch. The SQL is unchanged (same blob 191a9f59 as fix1's 20261207130000 file; rename at 100% similarity). Nothing live still names the old file: `git grep 20261207130000` at bf089a48 finds only the earlier hand-overs .handover/plsdemo-fix1.md and .handover/plsdemo-fix1b.md (history, not code); main names neither the old nor the new file; supabase/tests/city_bbox_overlap_test.sql names only the trigger, not a file. All 49 migrations build in order from zero with the new name, and the SQL test passes (11/11).
2. [still open, left on purpose] minor docs/ops/reviewer-login.md "Why staging" / "Still open" No reviewer path works end to end yet (production has no demo data; staging is not public and staging sign-in is unchecked). File unchanged by fix1b; its hand-over says the minors and lows were left untouched, as its brief asked. Needs Nilay (a public staging link) and a build setting.
3. [still open, left on purpose] minor apps/api/src/modules/auth/otp.ts:40-90 Anyone who learns the reviewer number can lock it for up to an hour with wrong tries. File unchanged by fix1b; named in the guide's Known limits.
4. [still open, left on purpose] low apps/api/scripts/seed-reviewer.ts:225 The test case still accepts any database ending in `_test` (not only `tonightly_*_test`), and apps/api/scripts/test-db.sh:18 still accepts a TEST_DB_NAME without the `_test` ending. Both files unchanged by fix1b.
5. [still open, left on purpose] low apps/api/.env.example and .env.example The two reviewer comment blocks still differ. Both unchanged by fix1b.

No new problem from fix1b.

## Look for, point by point

1. The major.
   - Unique: 20261209120000 is on no ref but origin/oracle/plsdemo (and this branch). Scan: `git ls-tree` of supabase/migrations on all 1072 refs after `git fetch origin --prune`.
   - Sorts after what it depends on: the file needs public.cities, public.areas, PostGIS in `extensions` and the `private` schema, all from 20261129-20261130 migrations. It also replaces the two functions from pex25, which is now on main as 20261207122000_pex_25_city_pack.sql and sorts before it. Main's newest migration is 20261207130000_pbp32_trending_feed_tracking.sql.
   - Nothing newer is overwritten: the two function blocks in the plsdemo file are text-identical to main's pex25 file (48 lines each, `diff` clean). No migration on any ref defines `private.city_bbox_no_overlap` or `private.place_set_city_area` except 20261130100200, 20261130101200, pex25 (as 20261206130000 or 20261207122000, the same blob ac6b2841 everywhere) and this file. Later stamps on other branches (20261209130000 pbp96, 20261210120000 plg3k) do not touch these functions. On main the plsdemo file is now a harmless re-apply.
   - pbp32b: its 20261207130000_pbp32_trending_feed_tracking.sql has already landed on main (db796e59) and is on origin/oracle/pbp32b. plsdemo now uses 20261209120000, so the two no longer clash. The only ref still carrying the old 20261207130000_city_bbox_no_overlap.sql is the superseded attempt branch origin/claude/plsdemo-fix1-a1-vvt626, which is not to be merged.
   - Staging records applied migrations by full file name (`staging_ops.applied`, infra/staging/deploy.sh:119-128) and deploys from main, which never had the old name, so the rename leaves no stale record there.
   - origin/oracle/plsdemo (bf089a48) merges into today's origin/main with no conflict (`git merge-tree --write-tree`).
2. Minors and lows: all four still open, left on purpose. The fix1b hand-over says: "The 2 minors and 2 lows from review round 1 are untouched, as asked." See items 2-5.
3. Scope: `git diff 323439c1 bf089a48 --stat` shows only the rename (0 lines changed) and .handover/plsdemo-fix1b.md (36 lines). Nothing else.
4. Demo data only on staging and test (Nilay, 4 Dec): still holds. seed-reviewer.ts is unchanged by fix1b. `checkSeedTarget` (seed-reviewer.ts:210-231) allows only `staging` + database `tonightly_staging` + `--confirm`, or `test` + a database ending in `_test`; everything else, `production` and the shared `postgres` database included, is refused. It runs first inside the seed's transaction on `select current_database()` (seed-reviewer.ts:252-256). The migration writes no rows, and the branch adds no seed.sql. The guard test (9/9) and the seed DB tests (in the 38/38 below) pass.

## Tests
All in this cloud box, at bf089a48 plus this branch's report files.
- `TEST_DB_REUSE=1 timeout 900 pnpm --filter @tonightly/api exec vitest run test/auth/reviewer-seed-guard.test.ts`: pass. `Test Files  1 passed (1)`, `Tests  9 passed (9)`.
- `pnpm --filter @tonightly/api typecheck`: pass (`tsc --noEmit`, no errors), after building `@tonightly/geo` and `@tonightly/huddle-engine` (build output not tracked).
- `supabase/tests/city_bbox_overlap_test.sql` with `pg_prove`: pass. `Files=1, Tests=11`, `Result: PASS`.
- `TEST_DATABASE_URL=<own stand-in> TEST_DB_REUSE=1 timeout 900 pnpm --filter @tonightly/api exec vitest run test/auth/reviewer-login.test.ts test/auth/reviewer-seed.test.ts`: pass. `Test Files  2 passed (2)`, `Tests  38 passed (38)`.
- Database: my own stand-in, not the real Supabase stack. Postgres 16 on 127.0.0.1:54442, database `tonightly_plsdemo_test`, PostGIS 3.4 and pgTAP from apt, pgvector 0.8.0 built from the PGXN source zip, stand-ins for `auth`, `storage`, `realtime` and `vault`, then all 49 migrations in order. No preset `TEST_DATABASE_URL` was used (none was set).

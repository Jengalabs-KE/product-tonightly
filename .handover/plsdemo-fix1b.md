Status: finished
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), medium
What I did: renamed the city-box migration to an unused version, SQL unchanged. Built my own database from zero and ran the pending tests: all pass.
Files changed: supabase/migrations/20261207130000_city_bbox_no_overlap.sql -> supabase/migrations/20261209120000_city_bbox_no_overlap.sql; .handover/plsdemo-fix1b.md
Wiring files touched: supabase/migrations/20261207130000_city_bbox_no_overlap.sql (old), supabase/migrations/20261209120000_city_bbox_no_overlap.sql (new)

Tests run and result (all through the heavy gate, database tonightly_plsdemo_test):
- `bash apps/api/scripts/test-db.sh`: pass. "Built tonightly_plsdemo_test from 49 migrations."
- `pnpm exec supabase test db --db-url <test db URL>`: pass. "All tests successful. Files=24, Tests=2678" / "Result: PASS". city_bbox_overlap_test.sql: ok.
- vitest, the three reviewer test files: pass. "Test Files 3 passed (3)", "Tests 47 passed (47)", none skipped.
  The first try failed in two files because `@tonightly/huddle-engine` was not built. After `pnpm --filter "@tonightly/api^..." build` (geo, huddle-engine) the run passed. No build output committed.
- `pnpm --filter @tonightly/api typecheck`: pass (tsc --noEmit, no errors).
- `pnpm --filter @tonightly/api lint`: pass (eslint, no findings).

Self-check against the brief:
- Version not used elsewhere: `git ls-tree` over 1288 refs after a fetch (local main and 418 local oracle/*; origin/main, 334 origin/oracle/*, 534 origin/claude/*). 20261209120000 appears only on oracle/plsdemo-fix1b-a1. Highest other stamp: 20261208123000.
- Sorts after main: last migration on origin/main is 20261207121100_pex_01_activities.sql.
- SQL unchanged: rename commit 271051e2 shows 100% similarity, 0 insertions, 0 deletions.
- No live reference to the old name: `git grep -n -e 20261207130000` finds only .handover/plsdemo-fix1.md (earlier hand-over, left as is). `city_bbox_no_overlap` otherwise appears only as the function and trigger names in the SQL and the new file name.
- Builds from zero: test-db.sh line above.
- Overlapping city boxes refused: city_bbox_overlap_test.sql ok.
- Seed guard and reviewer sign-in on a real database: 47/47.
- All pgTAP files ran: 24 files, no failures.

Known limits:
- The first `pnpm exec` ran an automatic install that ended with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp). The commands above still ran and passed. No tracked file changed.
- Only the api package was typechecked and linted, as the brief asks.

What is left or risky:
- The old file name stays on oracle/plsdemo until this branch is merged into it.
- I did not check any live or staging database. One that already recorded version 20261207130000 for this file would need its migration history looked at; the SQL itself is safe to run twice (create or replace, drop if exists).
- The 2 minors and 2 lows from review round 1 are untouched, as asked.
- The test database tonightly_plsdemo_test is left on the local server.

## Founder said
nothing

# pdbgate10-tests: database gate on oracle/pex20-merge-mac (e86cabeb)

Status: started
Model: opus (Opus 5.5), effort high
Session: pdbgate10-tests-a1, folder ~/Work/state/wt/pdbgate10-tests-a1, branch oracle/pdbgate10-tests-a1
Started: 2026-12-04 11:55 EAT

Report only. No product code or tests changed.

## Results

| step | command (database) | result | counts (passed, failed, expected fail, skipped; files) | failures | start (EAT) |
|---|---|---|---|---|---|
| 2 | pnpm install --frozen-lockfile; pnpm --filter "@tonightly/api^..." --filter "@tonightly/admin^..." build | pass | install: 1192 packages linked; build: 3 packages (geo, fixtures, huddle-engine) Done | none (install ended with the known `ERR_PNPM_IGNORED_BUILDS` for esbuild x3 and sharp; packages linked). The brace form `"@tonightly/{api,admin}^..."` matched no project in pnpm ("No projects matched the filters"), so I passed the two filters separately: same packages, set-up only. | 11:55 |
| 3 | TEST_DB_NAME=<db> bash apps/api/scripts/test-db.sh x3 (pdbgate10_tap, pdbgate10_api, pdbgate10_admin) | pass | `Built pdbgate10_tap from 60 migrations.` `Built pdbgate10_api from 60 migrations.` `Built pdbgate10_admin from 60 migrations.` (60 = main's 59 + pex_01) | none; `.test-db.log` holds only NOTICEs (extension/role/trigger/view already exists or does not exist, skipping) | 11:56 |
| 4 | node_modules/.bin/supabase test db --remote=<url of pdbgate10_tap> | pass | `Target: custom Postgres (127.0.0.1:54422)`; `All tests successful.` `Files=28, Tests=3311` `Result: PASS` (0 failed, 0 skipped; baseline 27 files / 3038, so +1 file pex_activities_test.sql and +273 tests) | none (only NOTICEs: relation "b27_purge_touched" already exists, skipping, in 005 and pex_activities) | 11:57 |
| 5 | apps/admin: ADMIN_TEST_DB_URL=<url of pdbgate10_admin> npx vitest run --project db | pass | `Test Files 5 passed (5)` `Tests 111 passed (111)` (0 failed, 0 skipped; baseline 110, so +1: actions.test "a thing to do can be a target ... (pex20)") | none | 11:58 |
| 5b | same command again with `--reporter=verbose`, only to get per-file counts (same database, not rebuilt) | pass | `Test Files 5 passed (5)` `Tests 111 passed (111)`; per file: review-fixes 34, queue 13, rights 31, actions 22, trending 11 | none | 11:58 |
| 5r | apps/admin test/db/rights.test.ts (from run 5b, pdbgate10_admin) | pass, 100% | 31 passed, 0 failed, 0 skipped (25 action role gates + 2 actor checks + 3 rights + 1 audit) | none | 11:58 |
| 6 | apps/api: TEST_DB_NAME=pdbgate10_api TEST_DATABASE_URL=<url of pdbgate10_api> TEST_DB_REUSE=1 npx vitest run | pass | `Test Files 49 passed (49)` `Tests 524 passed \| 15 expected fail (539)` (0 failed, 0 skipped; same as baseline). `Duration 511.80s` (baseline 270 to 290 s: the server was busy, two other sessions held the heavy slots just before; load only, nothing failed) | none. Clock: ran 11:59 to about 12:08 EAT, outside the 04:00 to 05:00 window; approvals-standing passed at hour 11/12 EAT | 11:59 (vitest `Start at 11:59:16`) |

## Founder said

nothing

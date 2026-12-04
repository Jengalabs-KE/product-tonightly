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
| 5 | admin vitest --project db (pdbgate10_admin) | not run yet | | | |
| 5r | admin test/db/rights.test.ts (pdbgate10_admin) | not run yet | | | |
| 6 | api vitest run, TEST_DB_REUSE=1 (pdbgate10_api) | not run yet | | | |

## Founder said

nothing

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
| 3 | test-db.sh x3 (pdbgate10_tap, pdbgate10_api, pdbgate10_admin) | not run yet | | | |
| 4 | supabase test db (pdbgate10_tap) | not run yet | | | |
| 5 | admin vitest --project db (pdbgate10_admin) | not run yet | | | |
| 5r | admin test/db/rights.test.ts (pdbgate10_admin) | not run yet | | | |
| 6 | api vitest run, TEST_DB_REUSE=1 (pdbgate10_api) | not run yet | | | |

## Founder said

nothing

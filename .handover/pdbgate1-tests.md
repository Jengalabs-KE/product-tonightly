Status: started

# pdbgate1-tests: server database test gate

Model: sonnet. Effort: high.

Folder: ~/Work/state/wt/pdbgate1-tests-a1, branch oracle/pdbgate1-tests-a1 (report only).

## Founder said

(nothing yet)

## Orchestrator added (mid-run)

- "add item 9 to your run: oracle/plg3v2-rev1-mac at 24815c6d (review-clean): the 4 apps/api DB tests for plg3v2; add its row to the result table."

## Results

| branch | SHA | command | passed / failed / skipped | first failure lines |
|---|---|---|---|---|
| oracle/plnight2-chk1-mac | 1232d05c | test-db.sh (database build) | 43 migrations applied | - |
| oracle/plnight2-chk1-mac | 1232d05c | notify `vitest --config vitest.db.config.ts test/db/delivery.test.ts` (NOTIFY_DB=1) | 32 / 0 / 0 | - |
| oracle/plnight2-chk1-mac | 1232d05c | apps/api `vitest run` night-homesafe, wiring2, privacy/no-leak, parties/privacy | 35 / 0 / 0 (4 files) | - |
| oracle/g2schema-mac | 6bb9afc3 | (not run) | skipped: merged | - |
| oracle/merge-pladmin-mac | d3df9f89 | test-db.sh (database build) | 48 migrations applied | - |
| oracle/merge-pladmin-mac | d3df9f89 | apps/admin `vitest run --project db` (ADMIN_TEST_DB_URL=pdbgate1_t3) | 99 / 0 / 0 (4 files, includes rights.test.ts) | - |
| oracle/pex24 | 090c7e8a | test-db.sh (database build) | 49 migrations applied | - |
| oracle/pex24 | 090c7e8a | `supabase test db --db-url <pdbgate1_t4a> supabase/tests/pex_dayparts_test.sql` | 102 / 0 / 0 | - |
| oracle/pex24 | 090c7e8a | apps/admin `vitest run --project db` | 99 / 0 / 0 (4 files) | - |
| oracle/pex24 | 090c7e8a | notify `vitest --config vitest.db.config.ts` (all test/db) | 70 / 0 / 0 (5 files) | - |

## Notes

- Notify tests refuse any database name outside `tonightly_b24*`, so they ran on my own `tonightly_b24_pdbgate1` (did not exist before), not a `pdbgate1_` name. It is dropped at the end.
- First API run on target 1 did not load (package `@tonightly/huddle-engine` not built in a fresh folder). Built the API's workspace packages and reran: the rows above are the rerun. Set-up cause, not a test failure.

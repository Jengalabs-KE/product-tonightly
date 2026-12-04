# Hand-over: pdbgate5-tests, attempt 1

Status: started
Model: opus (Opus 5.5), effort high
Subject: Plansy main at d10af459 (d10af459c294ab2aa9b2260550debf72c68e61a3). Report only.
Branch: oracle/pdbgate5-tests-a1
Started: 2026-12-04 05:15 EAT

## Results

| Step | Command (database) | Result | Counts (passed, failed, skipped; files) | First failures | Start (EAT) |
|---|---|---|---|---|---|
| 3a | `TEST_DB_NAME=pdbgate5_tap bash apps/api/scripts/test-db.sh` | pass | `Built pdbgate5_tap from 56 migrations.` | none | 05:15 |
| 3b | `TEST_DB_NAME=pdbgate5_api bash apps/api/scripts/test-db.sh` | pass | `Built pdbgate5_api from 56 migrations.` | none | 05:15 |
| 3c | `TEST_DB_NAME=pdbgate5_admin bash apps/api/scripts/test-db.sh` | pass | `Built pdbgate5_admin from 56 migrations.` | none | 05:16 |
| 4 | `supabase test db --remote=postgresql://postgres:postgres@127.0.0.1:54422/pdbgate5_tap` (pdbgate5_tap) | pass | 2873 passed, 0 failed, 0 skipped; 26 files. `All tests successful. Files=26, Tests=2873 ... Result: PASS` | none (one harmless NOTICE in 005: `relation "b27_purge_touched" already exists, skipping`) | 05:16 |
| 5 | apps/api `TEST_DB_NAME=pdbgate5_api TEST_DATABASE_URL=.../pdbgate5_api TEST_DB_REUSE=1 npx vitest run` (pdbgate5_api) | pass | 458 passed, 0 failed, 0 skipped; 39 files. `Test Files 39 passed (39) / Tests 458 passed (458) / Duration 193.17s` | none (`wiring.test.ts` "Events tonight" and `linkouts.test.ts` both passed: run was outside 04:00-05:00 EAT) | 05:17:33 |
| 6 | apps/admin `ADMIN_TEST_DB_URL=.../pdbgate5_admin npx vitest run --project db` (pdbgate5_admin) | pass | 110 passed, 0 failed, 0 skipped; 5 files. `Test Files 5 passed (5) / Tests 110 passed (110) / Duration 6.37s` | none (the `_b21_` re-apply in the rolled-back transaction raised no error on the fully built database) | 05:21:08 |
| 7 | services/notify `NOTIFY_DB_NAME=tonightly_b24_pdbgate5 NOTIFY_DB_URL=.../tonightly_b24_pdbgate5 pnpm test:db` (tonightly_b24_pdbgate5) | pass | `Built tonightly_b24_pdbgate5 from 56 migrations.` 72 passed, 0 failed, 0 skipped; 5 files. `Test Files 5 passed (5) / Tests 72 passed (72) / Duration 29.67s` | none | 05:21:36 |

## Not run

Nothing yet.

## Left or risky

Nothing yet.

## Founder said

nothing

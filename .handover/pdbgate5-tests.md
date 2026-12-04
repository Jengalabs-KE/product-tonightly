# Hand-over: pdbgate5-tests, attempt 1

Status: started
Model: opus (Opus 5.5), effort high
Subject: Plansy main at d10af459 (d10af459c294ab2aa9b2260550debf72c68e61a3). Report only.
Branch: oracle/pdbgate5-tests-a1
Started: 2026-12-04 05:15 EAT

## Results

| Step | Command (database) | Result | Counts (passed, failed, skipped; files) | First failures | Start (EAT) |
|---|---|---|---|---|---|
| 3a | `test-db.sh` (pdbgate5_tap) | not run yet | | | |
| 3b | `test-db.sh` (pdbgate5_api) | not run yet | | | |
| 3c | `test-db.sh` (pdbgate5_admin) | not run yet | | | |
| 4 | pgTAP `supabase/tests/*_test.sql` (pdbgate5_tap) | not run yet | | | |
| 5 | apps/api `vitest run` (pdbgate5_api) | not run yet | | | |
| 6 | apps/admin `vitest run --project db` (pdbgate5_admin) | not run yet | | | |
| 7 | services/notify `pnpm test:db` (tonightly_b24_pdbgate5) | not run yet | | | |

## Not run

Nothing yet.

## Left or risky

Nothing yet.

## Founder said

nothing

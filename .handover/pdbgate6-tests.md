# pdbgate6-tests: full database pass on main 041f2282 (report only)

Status: started
Model: opus (Opus 5.5), effort high
Branch: oracle/pdbgate6-tests-a1, folder ~/Work/state/wt/pdbgate6-tests-a1
Subject: main 041f2282 (041f22820cbcb6e615cf63c5903d1007f6bcce1c)
Started: 2026-12-04 05:42 EAT

## Results

| step | command (database) | result | counts | first failures | start (EAT) |
|---|---|---|---|---|---|
| 3 | `TEST_DB_NAME=<db> bash apps/api/scripts/test-db.sh` (pdbgate6_tap, pdbgate6_api, pdbgate6_admin) | pass | 3 of 3 built; `Built pdbgate6_tap from 58 migrations.` `Built pdbgate6_api from 58 migrations.` `Built pdbgate6_admin from 58 migrations.` | none | 05:43 |
| 4 | pgTAP supabase/tests (pdbgate6_tap) | not run yet | | | |
| 5 | apps/api vitest run (pdbgate6_api) | not run yet | | | |
| 6 | apps/admin vitest --project db (pdbgate6_admin) | not run yet | | | |
| 7 | services/notify test:db (tonightly_b24_pdbgate6) | not run yet | | | |
| 8 | packages/ranking test:db (tonightly_b25_pdbgate6) | not run yet | | | |

## Founder said

nothing

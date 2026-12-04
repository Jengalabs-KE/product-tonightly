Status: finished
Model and effort I ran as: Opus 5.5 (claude-opus-5-5), high

Clean-up done: both databases dropped (`tonightly_b27_pdbgate13`, `pdbgate13_api`; checked in `pg_database`), the
venv and all four `tmp-gate/` worktrees removed. Only this hand-over is committed. Nothing was pushed.

Batched database gate, round 1. Report only: no code changed. Each branch runs on the server's local
Supabase database container (`supabase_db_tonightly`), in this session's own databases only
(`pdbgate13_api`, `tonightly_b27_pdbgate13`).

Tips on origin at `git fetch` (18:40 server time): origin/main had moved to e395e6ad. plg3l still at cebe80e2.
plg3i moved to 25c8020b, plg3k to 3f0d6ea2, pbp23s to 6dccac1e. As the brief asked, the SHAs in the brief were
tested; the new tips were not. plg3l (52993859) and pbp23s (29680ec6) already appear on main as squash commits.

## (a) oracle/plg3l
| commit SHA | command | pass/fail | counts |
|---|---|---|---|
| cebe80e2 | `TEST_DB_NAME=pdbgate13_api bash apps/api/scripts/test-db.sh` | pass | 59 migrations applied |
| cebe80e2 | `VENDOR_DB=tonightly_b27_pdbgate13 bash services/vendor-import/bin/test-db.sh` | pass | 59 migrations applied |
| cebe80e2 | `... services/vendor-import/bin/test-db.sh pgtap` | pass | 27 files, 3127 ok, 0 not ok, 0 errors |
| cebe80e2 | `npx vitest run test/contract/plans-lifecycle.test.ts test/contract/plans-list.test.ts` | pass | 2 files, 45 tests passed |

Notes: the vitest list matches `git diff --name-status origin/main...cebe80e2 -- apps/api supabase` (no other test
file changed). No failures, no skips. The branch tip has not moved.

## (b) oracle/plg3i
| commit SHA | command | pass/fail | counts |
|---|---|---|---|
| 70a755aa | `TEST_DB_NAME=pdbgate13_api bash apps/api/scripts/test-db.sh` | pass | 61 migrations applied |
| 70a755aa | `VENDOR_DB=tonightly_b27_pdbgate13 bash services/vendor-import/bin/test-db.sh` | pass | 61 migrations applied |
| 70a755aa | `... services/vendor-import/bin/test-db.sh pgtap` | pass | 28 files, 3418 ok, 0 not ok, 0 errors |
| 70a755aa | `npx vitest run` on the 6 files in the brief | pass | 6 files; 84 passed, 1 expected fail (85) |

Notes: the vitest list matches the branch diff. The one "expected fail" is
`test/scenarios/shipped-app.test.ts` "the organiser can record their own booking" (`it.fails`, line 51): the
self-booking routes are not mounted in `buildApp`, a known gap that main also marks `it.fails`. On main the
"We're here" and check-in visits tests are `it.fails` too; on this branch they are real tests and pass.
Not run: the branch changed the helper `test/scenarios/driver.ts`, and the other scenario files that use it were
not run (outside this brief's list). The tip has moved to 25c8020b (rev2, fix2, chk2 and a merge of main); that
tip was not tested here.

## (c) oracle/plg3k
| commit SHA | command | pass/fail | counts |
|---|---|---|---|
| 54417f2e | `TEST_DB_NAME=pdbgate13_api bash apps/api/scripts/test-db.sh` | pass | 62 migrations applied (includes `20261210120000_plg3k_01_organiser_note.sql`) |
| 54417f2e | `VENDOR_DB=tonightly_b27_pdbgate13 bash services/vendor-import/bin/test-db.sh` | pass | 62 migrations applied |
| 54417f2e | `... services/vendor-import/bin/test-db.sh pgtap` | pass | 29 files, 3475 ok, 0 not ok, 0 errors |
| 54417f2e | pgTAP `plg3k_organiser_note_test.sql` (new) | pass | 48 ok, 0 not ok, 0 errors |
| 54417f2e | pgTAP `001_coverage_test.sql` (changed) | pass | 1541 ok, 0 not ok, 0 errors |
| 54417f2e | `npx vitest run test/contract/plans-cant.test.ts` | **fail** | 1 file; 2 failed, 16 passed (18) |

Notes: the vitest list matches the branch diff. Both pgTAP files use `no_plan()`, so the counts above are the
`ok` lines. The 2 vitest failures were the same on two runs (not flaky):
1. "a guest's Can't > Remove takes the place out; Keep puts the line on the decided card" (`plans-cant.test.ts:178`):
   `expected 'Test Place 0a2081 won. 2 of 4 said In…' to match / kept this place although 1 person said they can't\./`;
   received "… Someone kept this place although 2 people said they can't."
2. "a removed place is gone for everyone else > a kept place, a guest-only flag and the floor of 2 stay listed and
   votable" (`plans-cant.test.ts:281`): `expected { …(3) } to match object { removed: false }`; got `removed: true`
   for the organiser's Can't on place C.

Branch-caused: `plans-cant.test.ts` is new on this branch, so there is no base run on main. Not on main.
The tip has moved to 3f0d6ea2. Its fix2 (06c4a0e0, "order removals by first member Can't or the organiser's Remove")
changes `huddle-engine/src/v2/decide.ts`, `plans/loop.ts` and this test. It changes failure 1's expected text to
"2 people" (members plus guests). I only read that diff; I did not run the tip, so it is not proven to pass.

## (d) oracle/pbp23s
| commit SHA | command | pass/fail | counts |
|---|---|---|---|
| 28dafca8 | `TEST_DB_NAME=pdbgate13_api bash apps/api/scripts/test-db.sh` | pass | 62 migrations applied |
| 28dafca8 | `VENDOR_DB=tonightly_b27_pdbgate13 bash services/vendor-import/bin/test-db.sh` | pass | 62 migrations applied |
| 28dafca8 | `... services/vendor-import/bin/test-db.sh pgtap` | pass | 29 files, 3433 ok, 0 not ok, 0 errors |
| 28dafca8 | vitest | not run | the diff touches no `apps/api` and no `supabase/` file (checked) |
| 28dafca8 | in `services/ingest`: `DATABASE_URL=…/pdbgate13_api tmp-gate/venv/bin/python -m pytest tests/test_refresh_db.py -rs` | pass | 7 passed, 0 skipped |

Notes: the venv was made with the server's scratch `uv` (`uv venv --python /usr/bin/python3`, then
`uv pip install -r services/ingest/requirements-dev.txt`), because the server's python3 has no pip. I checked that
`tonightly_ingest` was imported from this worktree. No skips. The tip has moved to 6dccac1e (rev2 report, and the
hand-over and review files removed). `git diff --stat 28dafca8 6dccac1e` shows only 4 deleted `.handover/` and
`.review/` files, so the tested code is the same as the tip's code. The same change already appears on main as 29680ec6.

## Summary
- (a) plg3l at cebe80e2: **safe to merge on this gate.** Migrations, all pgTAP (3127 ok) and its 2 vitest files
  (45 tests) pass. The tip has not moved. It already appears on main as 52993859.
- (b) plg3i at 70a755aa: **safe on this gate at that SHA.** Migrations, all pgTAP (3418 ok) and its 6 vitest files
  pass (84 passed, 1 known expected fail, which main has too). The other scenario files that use the changed
  `driver.ts` were not run. The tip (25c8020b) moved on with rev2, fix2, chk2 and a merge of main, and was not run here.
- (c) plg3k at 54417f2e: **not safe at that SHA.** Migrations and all pgTAP pass, including its new
  `plg3k_organiser_note_test.sql` (48 ok) and the changed `001_coverage_test.sql` (1541 ok). But its own new
  `plans-cant.test.ts` fails 2 of 18 (branch-caused, the file is new). The tip (3f0d6ea2) has a fix2 aimed at
  this. It needs its own run of `plans-cant.test.ts` (and the huddle-engine tests) before merging.
- (d) pbp23s at 28dafca8: **safe to merge on this gate.** Migrations and all pgTAP (3433 ok) pass, and its Python
  database tests pass (7 passed, 0 skipped). It already appears on main as 29680ec6.

## Founder said
nothing

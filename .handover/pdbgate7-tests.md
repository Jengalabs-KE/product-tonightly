# Hand-over: pdbgate7 tests, round 1

Status: finished
Session: pdbgate7-tests-a1, branch `oracle/pdbgate7-tests-a1` (worktree `~/Work/state/wt/pdbgate7-tests-a1`)
Model: Opus 5.5 (claude-opus-5-5), effort high
Subject: main 16c15746 (plscen: API: plan scenario walks follow the lock timers)
Push: none. The session header says "commit there; never push", so this branch is committed only.

## Results

| step | command and database | result | counts | first failures | start time EAT |
|---|---|---|---|---|---|
| 1 | `git log -1`, `git diff --name-only 16c15746...HEAD` | ok | HEAD is 16c15746 plus the hand-over only | none | 06:45 |
| 2a | `heavy -- pnpm install --frozen-lockfile` | known exit 1 | 1192 packages | `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp), as in gate 6 | 06:45 |
| 2b | `heavy -- pnpm --filter "@tonightly/api^..." build` | pass | geo, huddle-engine built | none | 06:46 |
| 3 | `heavy -- env TEST_DB_NAME=pdbgate7_api bash apps/api/scripts/test-db.sh` | pass | "Built pdbgate7_api from 58 migrations." | none | 06:46 |
| 4 | `heavy -- vitest run test/scenarios --reporter=verbose`, db `pdbgate7_api`, reuse | pass | Files 7 passed (7); Tests 27 passed, 15 expected fail (42); 45.0 s | none; no "pending timers" failure | 06:46:45 (vitest 06:46:50) |
| 5 | `heavy -- vitest run` (whole `apps/api`), db `pdbgate7_api`, reuse | fail | Files 2 failed, 45 passed (47); Tests 2 failed, 494 passed, 15 expected fail (511); 323.7 s | `plans-lifecycle.test.ts:401` Let Tilly pick: proposed place not in the plan's places; `wiring2.test.ts:103` notify drain: row still `queued` | 06:48:03 (vitest 06:48:07) |
| 6a | rebuilt `pdbgate7_api` first (left-over data suspected): `test-db.sh` | pass | "Built pdbgate7_api from 58 migrations." | none | 06:54 |
| 6b | `heavy -- vitest run test/contract/plans-lifecycle.test.ts`, fresh db | pass | 22 passed (22); 14.6 s | none | 06:54:11 |
| 6c | `heavy -- vitest run test/contract/wiring2.test.ts`, fresh db | pass | 19 passed (19); 7.6 s | none | 06:54:28 |
| 7 | `drop database if exists pdbgate7_api with (force)`; `select count(*) from pg_database where datname = 'pdbgate7_api'` | ok | DROP DATABASE; count 0 | none | 06:56 |

## Outcome

Report: `.review/pdbgate7-r1.md`. Findings 2, blockers 0, majors 2. Tests: fail. Verdict: fix needed.

- **Gate 6's 23 failures are gone.** `test/scenarios`: 7/7 files, 27 passed, 15 expected fail, 0 failed, 0 skipped. No "pending timers" failure in either run.
- **The 10 skipped all run.** 1 real pass (sc-05 "the plan expires at K22 when nobody says anything"); 9 expected fail, all `it.fails` findings that predate plscen and were skipped only because their `beforeAll` hit the timer check:
  - shapes-bc (2): shape B and shape C "a slot tie goes to the earlier slot: the table time is that slot"
  - sc-05 (3): K22 expiry (pass); "the options keep the order the organiser offered them"; "an invited friend who never answered is also told at the lock"
  - sc-04 (1): "a tie on In and Pass goes to the shorter trip for whoever travels furthest"
  - sc-06 (1): "the decided line says it was the organiser's pick"
  - shipped-app (3): "the organiser can record their own booking"; "We're here moves the plan to happened"; "the check-in writes a visits row"
  - Gate 6's per-file list already sums to 10; there are no "other 2".
- **plscen keeps the timers checked**: nothing filtered; K13 and K22 are armed at each lock with their 1.6 times asserted, and both are fired and asserted to do nothing on a booked or happened plan. The `sc-05` change (`it.fails` to `it`) is earned.
- **Whole run beside gate 6** (511 tests each): gate 6 23 failed, 472 passed, 6 expected fail, 10 skipped, 246.6 s; now 2 failed, 494 passed, 15 expected fail, 0 skipped, 323.7 s.
- **The 2 new failures are test order faults, not product faults**: each file passes alone on a rebuilt database. `wiring2.test.ts:103` assumes the drain's 100-row batch holds its row; `plans-lifecycle.test.ts:401` assumes Kilimani holds only its own places, but `seedPlaces` puts every test's first place there. Both passed in gate 6, most likely because the scenario walks then stopped early and left less behind. Rated major as a guard red on main, as gate 6 rated its own.
- Nothing else changed: `git diff --name-only 16c15746...HEAD` shows only this hand-over and the report.

## Founder said

(nothing yet)

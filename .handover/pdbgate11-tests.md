Status: finished
Model and effort I ran as: Opus 5.5 (claude-opus-5-5), high

From 17:55 to about 19:30 EAT this hand-over said `Status: blocked`: other sessions' long vitest runs held both
heavy-gate slots. The orchestrator then said both slots were free. The queued (e) API steps and the main link-out run
finished, and the results are below.

Batched database gate, round 1. Report only: no code changed.
Branch tips after `git fetch origin` (4 Dec 2026): all five match the brief. `origin/main` is 328eac2b.
Container `supabase_db_tonightly`: up (healthy), port 127.0.0.1:54422.

## (a) oracle/pex25-chk1-mac
| commit SHA | command | pass/fail | counts |
|---|---|---|---|
| a01e0d35 | `VENDOR_DB=tonightly_b27_pdbgate11 bash services/vendor-import/bin/test-db.sh` | pass | built from 49 migrations |
| a01e0d35 | `... test-db.sh pgtap` (all 24 `supabase/tests/*_test.sql`) | pass | 2,750 ok, 0 not ok, 0 errors |
| a01e0d35 | `pex_city_pack_test.sql` alone, full TAP output | pass | `1..15`, 15 ok, 0 not ok |

Notes: `pex_city_pack_test.sql` ran (first time on a real database) and its plan is `1..15`, all ok. The
shared-edge case is test 5, "a box that shares an edge with another city's box is refused": ok, so `st_intersects`
does count the touching meridian on this PostGIS. `015_b09_api_test.sql` also passed here (36 ok). No failures.

## (b) oracle/plmon2-chk1-mac
| commit SHA | command | pass/fail | counts |
|---|---|---|---|
| ec3fb4d4 | `bash infra/monitoring/test.sh`, part 1 (no database) | pass | 31 ok, 0 failed |
| ec3fb4d4 | same run, part 2 (throwaway local Postgres on a unix socket) | did not run | 0 (no Postgres server binaries on jenga-cloud) |
| ec3fb4d4 | same run, part 3 (Supabase container, throwaway `tonightly_plmonmon<pid>`) | pass | 7 ok, 0 failed |
| ec3fb4d4 | whole run | pass | `Result: 38 passed, 0 failed`, no SKIP line printed |

Notes: The script prints no SKIP line here, but part 2 did not run: it found no `/usr/lib/postgresql/*/bin` and
said "part 2 runs against the Supabase container in part 3". Part 3 is not the same test set. It covers the fresh
drill, the account-id fill-in, a nightly dump and `--from-latest` on the real image. Part 2's checks did not run on
this gate. Those are the concurrent-write snapshot, the keep-3 pruning, the failed-dump cleanup, the cut-off backup
FAIL, the missing-table LOST, the runbook restore, the unknown-error FAIL, the missing-FK FAIL and the NOTRUN cases.
So those paths are untested here (a skipped database part is not a pass).
The deploy.sh schema comparison ran against `oracle/p2stage` and matched. Part 3 dropped its own databases (checked).

## (c) oracle/plg3p1
| commit SHA | command | pass/fail | counts |
|---|---|---|---|
| 2a4b7dbd | `VENDOR_DB=tonightly_b27_pdbgate11 bash services/vendor-import/bin/test-db.sh` | pass | built from 49 migrations (includes `g3_01_pilot_events`) |
| 2a4b7dbd | `... test-db.sh pgtap` (all 24 files) | pass | 2,806 ok, 0 not ok, 0 errors; `g3_pilot_events_test.sql` 71 ok |
| 2a4b7dbd | `TEST_DB_NAME=pdbgate11_api bash apps/api/scripts/test-db.sh` | pass | built from 49 migrations |
| 2a4b7dbd | `TEST_DB_REUSE=1 ... npx vitest run` in `apps/api` (after `turbo run build --filter=@tonightly/api^...`) | fail | 29 files: 28 passed, 1 failed; 327 tests: 324 passed, 3 failed |
| 2a4b7dbd | extra: `vitest run` in `packages/analytics` (the package this branch changes) | fail | 4 files: 3 passed, 1 failed; 102 tests: 101 passed, 1 failed |

Notes:
- API: the 3 failures are all in `test/contract/linkouts.test.ts`, "counting once per user per target per day":
  "4 different people on one IP ... count 4 (not 1)" (expected 6, got 7, line 205);
  "people who can't be made up are not capped: 30 `v` ... 30 each" (expected 30, got 21, line 233);
  "25 `v` people on one IP ... still count in full on a second listing" (expected 25, got 21, line 261).
  This branch does not touch the API or link-outs (it changes `packages/analytics` and adds one migration and one
  pgTAP file). These are the same 3 the plg3d builder saw. Base comparison: see "Main comparison" below.
- Analytics: `test/plan.test.ts` "covers every event named in docs/product/18" fails with "missing buzz_label_shown".
  Not caused by the branch. At its merge base (ad6fffae), `docs/product/18` already names `buzz_label_shown` and
  `plan.ts` does not have it. `origin/main` has since added it to `plan.ts` (line 292). Base comparison: see "Main
  comparison" below. Merging main into this branch should clear it. Both sides edit `plan.ts`, so watch for a conflict.

## (d) oracle/plg3v2
| commit SHA | command | pass/fail | counts |
|---|---|---|---|
| 01aeb58b | `VENDOR_DB=tonightly_b27_pdbgate11 bash services/vendor-import/bin/test-db.sh` | pass | built from 48 migrations (this branch adds none) |
| 01aeb58b | `... test-db.sh pgtap` (all 23 files) | pass | 2,735 ok, 0 not ok, 0 errors |
| 01aeb58b | `TEST_DB_NAME=pdbgate11_api bash apps/api/scripts/test-db.sh` | pass | built from 48 migrations |
| 01aeb58b | `TEST_DB_REUSE=1 ... npx vitest run` in `apps/api` (after `turbo run build --filter=@tonightly/api^...`) | fail | 30 files: 29 passed, 1 failed; 340 tests: 337 passed, 3 failed |

Notes:
- API: the same 3 `test/contract/linkouts.test.ts` per-IP failures as (c), with the same numbers (7 vs 6, 21 vs 30,
  21 vs 25). This branch changes the plan card (`plans/card.ts`, `loop.ts`, `read.ts`, `contracts/plans.ts`), not
  link-outs. Base comparison: see "Main comparison" below.
- The branch's new `test/contract/plans-card.test.ts` also ran alone (`... npx vitest run --reporter=verbose
  test/contract/plans-card.test.ts`): pass, 13 of 13.

## (e) oracle/plg3d
| commit SHA | command | pass/fail | counts |
|---|---|---|---|
| 40670832 | `VENDOR_DB=tonightly_b27_pdbgate11 bash services/vendor-import/bin/test-db.sh` | pass | built from 48 migrations (this branch adds none) |
| 40670832 | `... test-db.sh pgtap` (all 23 files) | pass | 2,735 ok, 0 not ok, 0 errors |
| 40670832 | `TEST_DB_NAME=pdbgate11_api bash apps/api/scripts/test-db.sh` | pass | built from 48 migrations |
| 40670832 | `TEST_DB_REUSE=1 ... npx vitest run` in `apps/api` (after `turbo run build --filter=@tonightly/api^...`) | fail | 29 files: 28 passed, 1 failed; 332 tests: 329 passed, 3 failed |

Notes:
- API: only the same 3 `test/contract/linkouts.test.ts` per-IP failures as (c) and (d), with the same numbers (7 vs 6,
  21 vs 30, 21 vs 25). This is the failure the plg3d builder saw. This branch's own changes (`plans/tilly-pick.ts`,
  `plans/routes.ts`, contracts, and the new cases in `plans-lifecycle.test.ts`) all pass inside the full run.
  The link-out code here is the base's, unchanged. Verdict: not branch-caused, see "Main comparison".
- The pgTAP run waited 70 min and the API database build waited 2 h 53 min for a heavy-gate slot.

## Main comparison (origin/main 328eac2b)
| commit SHA | command | pass/fail | counts |
|---|---|---|---|
| 328eac2b | `vitest run test/plan.test.ts` in `packages/analytics` | pass | 10 of 10 |
| 328eac2b | `TEST_DB_NAME=pdbgate11_api bash apps/api/scripts/test-db.sh` | pass | built from 59 migrations |
| 328eac2b | `TEST_DB_REUSE=1 ... npx vitest run test/contract/linkouts.test.ts` in `apps/api` (after `turbo run build --filter=@tonightly/api^...`) | pass | 29 of 29 |

Notes:
- The analytics failure on (c) is not on main: main passes `plan.test.ts`. It comes from (c) being behind main
  (main added `buzz_label_shown` to `plan.ts`). Verdict: not branch-caused; clears when main is merged in.
- Link-outs: (c), (d) and (e) carry the link-out code of their common base ad6fffae unchanged (`git diff` of
  `apps/api/src/modules/linkouts` and `linkouts.test.ts` from ad6fffae to each tip is empty). So the 3 per-IP failures
  cannot come from any of the three branches. Since then, main has rewritten that module and its test in c71c46ce
  ("link-out tracking mounted, with daily counts", pllomount: `visitor.ts`, `contract.ts`, `linkouts.test.ts` +247/-192).
  Main's `linkouts.test.ts` passes 29 of 29. Verdict: not branch-caused. The failure is in the base's link-out code
  and is fixed on main. It clears when each branch takes main.

Summary:
- (a) pex25-chk1-mac: safe to merge on this gate. All pgTAP pass, including the never-run `pex_city_pack_test.sql`
  (15 of 15, shared-edge case ok).
- (b) plmon2-chk1-mac: part 1 and part 3 pass (38 of 38). Part 2 (local Postgres) could not run on this server, so
  those drill and backup paths are untested here. Safe to merge on what ran. Part 2 needs local Postgres binaries
  (or the copied `postgres:16` binaries) to be covered.
- (c) plg3p1: safe on the database side (pgTAP 2,806 ok, new `g3_pilot_events_test.sql` 71 ok). Its API failures
  are the base's link-out failures, not this branch's. Its one analytics failure is fixed on main. Merge main in
  first (`plan.ts` is edited on both sides).
- (d) plg3v2: safe to merge on this gate. pgTAP clean. API failures are only the base's 3 link-out ones. New
  `plans-card.test.ts` 13 of 13.
- (e) plg3d: safe to merge on this gate. pgTAP clean. API failures are only the base's 3 link-out ones, which main
  has fixed. The builder's 3 `linkouts.test.ts` failures are therefore confirmed as base failures, not caused by plg3d.
- All three API branches, (c), (d) and (e), will show the 3 link-out failures until they take main.

Clean-up: both of my databases are dropped (`tonightly_b27_pdbgate11` and `pdbgate11_api`; none of
`%pdbgate11%` or `%plmonmon%` is left). All `tmp-gate/*` worktrees are removed (`git worktree list` shows none).
Only this hand-over is committed.

## Founder said
nothing

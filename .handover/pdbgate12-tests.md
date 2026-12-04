# pdbgate12: batched database gate for seven branches (round 1)

Status: started
Model and effort I ran as: Opus 5.5 (claude-opus-5-5), high

Report only: no code changed. Each branch tested at the tip named in the brief, in a detached worktree under
`tmp-gate/`, on my own databases (`pdbgate12_api`, `tonightly_b27_pdbgate12`) on the server's
`supabase_db_tonightly` container.

## Progress (16:05 EAT)
- `git fetch origin` done. Container `supabase_db_tonightly` is up (healthy).
- Branch tips now vs the brief: (a) plg3i 29d4ccf3, (b) plg3k 250383ac, (c) pbp96m 372b077c, (e) pbp23s a5d0daa6
  moved; each move is review notes only (`.handover/*-rev1.md`, `.review/*-r1.md`), no code. (d) pui41 dbf780ff,
  (f) pltdrn fd5879ee, (g) plg3s1 db4fc47c unchanged; origin/main 23b835ac. I test the brief's SHAs.
- Each branch's changed `apps/api` test files match the brief's lists; nothing to add.
- (a) plg3i worktree: install and package builds done. Its database build and 11 test files are queued on the
  heavy-test gate since about 14:35 EAT. (b) plg3k install and build queued too.
- Waiting: both gate slots have been held by full Transport OS vitest suites from other sessions
  (`tosrc0-wrk-a1` since 14:20, `ctrmain-fix1-a1` since 15:11), both still working. No test has run yet.
- Per the session brief I commit and do not push (the orchestrator reads this folder).
- 16:55 EAT: still no slot. The same two holders (`tosrc0-wrk-a1` vitest since 14:20, `ctrmain-fix1-a1` vitest since
  15:11) are alive and slowly using CPU. They belong to other sessions; I do not stop them. My two jobs stay queued.
- 17:28 EAT: still no slot after about 2 h 50 min of queueing. Status set to blocked (both slots held by other
  sessions' full vitest runs: pid 113820 in `tosrc0-wrk-a1/wrk-wt` since 14:20, pid 489836 in `ctrmain-fix1-a1`
  since 15:11).
- 18:11 EAT: a slot freed; (a) ran. Status back to started.

## (a) oracle/plg3i
| commit SHA | command | pass/fail | counts |
|---|---|---|---|
| 25f7a2fc | `TEST_DB_NAME=pdbgate12_api bash apps/api/scripts/test-db.sh` | pass | built from 61 migrations |
| 25f7a2fc | vitest (reuse `pdbgate12_api`), 11 files: `test/contract/plans-happened`, `bookings-self`, `wiring2`, `test/guests/guest-routes`, `test/scenarios/shipped-app`, `sc-01`, `sc-04`, `sc-05`, `sc-06`, `sc-19`, `shapes-bc` | pass | 11 of 11 files; 115 tests: 102 passed, 13 expected fail (`it.fails` markers for known gaps), 0 failed |

Per file (tests): bookings-self 23, plans-happened 17, wiring2 19, guest-routes 14, sc-01 6, sc-04 5, sc-05 5,
sc-06 3, sc-19 4, shapes-bc 16, shipped-app 3.

Notes: no failures, no skips. The 13 expected-fail tests are `it.fails` markers in the scenario files (gaps the
scenarios document); they count as "expected fail" and would turn red if the gap were closed. Ran 18:11 to 18:13 EAT.
Branch tip moved to 29d4ccf3 since the brief, by review notes only.
Summary: safe to merge on this gate: the branch's own tests and every scenario that uses the changed `driver.ts`
pass on a database built from its migrations.

## (b) oracle/plg3k
| commit SHA | command | pass/fail | counts |
|---|---|---|---|
| ab475390 | `VENDOR_DB=tonightly_b27_pdbgate12 bash services/vendor-import/bin/test-db.sh` | pass | built from 62 migrations |
| ab475390 | same, with `pgtap`: `plg3k_organiser_note_test.sql` | pass | 48 ok, 0 not ok, 0 errors |
| ab475390 | same run: `001_coverage_test.sql` | pass | 1541 ok, 0 not ok, 0 errors |
| ab475390 | same run: the other 27 `supabase/tests/*_test.sql` files | pass | all 0 not ok, 0 errors (script exit 0) |
| ab475390 | `TEST_DB_NAME=pdbgate12_api bash apps/api/scripts/test-db.sh` | pass | built from 62 migrations |
| ab475390 | vitest (reuse `pdbgate12_api`): `test/contract/plans-cant.test.ts` (first run ever) | pass | 1 file, 14 of 14 tests |

Notes: no failures, no skips. `plg3k_organiser_note_test.sql` uses `no_plan()`, so the 48 is the count of `ok`
lines, not checked against a plan. Ran 18:19 to 18:20 EAT. Branch tip moved to 250383ac since the brief, by review
notes only.
Summary: safe to merge on this gate: the new migration builds, its pgTAP file and the coverage file pass with the
whole suite, and the never-run `plans-cant` contract test passes.

## (c) oracle/pbp96m
| commit SHA | command | pass/fail | counts |
|---|---|---|---|
| 9e727f4b | `VENDOR_DB=tonightly_b27_pdbgate12 bash services/vendor-import/bin/test-db.sh` | pass | built from 60 migrations |
| 9e727f4b | same, with `pgtap`: `pbp96_tracking_plan_test.sql` (first run ever) | pass | 87 ok, 0 not ok, 0 errors |
| 9e727f4b | same run: `g3_pilot_events_test.sql` | pass | 71 ok, 0 not ok, 0 errors |
| 9e727f4b | same run: `b32_warehouse_test.sql` | pass | 96 ok, 0 not ok, 0 errors |
| 9e727f4b | same run: the other 25 `supabase/tests/*_test.sql` files (001_coverage 1498 ok) | pass | all 0 not ok, 0 errors (script exit 0) |
| 9e727f4b | `TEST_DB_NAME=pdbgate12_api bash apps/api/scripts/test-db.sh` | pass | built from 60 migrations |

Notes: no failures. No apps/api test changed, so no vitest run. The branch is older than main (60 migrations, no
`pex_activities_test.sql`); main's newer migrations were not part of this run, so the gate says nothing about the
merged result's ordering. `pbp96_tracking_plan_test.sql` uses `no_plan()`; 87 is the count of `ok` lines. Ran 18:23
to 18:25 EAT. Branch tip moved to 372b077c since the brief, by review notes only.
Summary: safe to merge on this gate: the new migration builds and its pgTAP file passes, with g3 and b32 and the whole
suite green.

## (d) oracle/pui41
| commit SHA | command | pass/fail | counts |
|---|---|---|---|

Notes:
Summary:

## (e) oracle/pbp23s
| commit SHA | command | pass/fail | counts |
|---|---|---|---|

Notes:
Summary:

## (f) oracle/pltdrn
| commit SHA | command | pass/fail | counts |
|---|---|---|---|

Notes:
Summary:

## (g) oracle/plg3s1
| commit SHA | command | pass/fail | counts |
|---|---|---|---|

Notes:
Summary:

## Founder said
- 2026-12-04 16:05 EAT: "No commit for 60+ min: if tests are still running, commit a progress note and push; if
  stuck or done, push your report and hand-over now (Status finished or blocked)."
  What I changed: committed this progress note at once. Tests are queued (not stuck on my side), so the status stays
  `started`. I did not push: the session brief says never push, and this folder's branch is what the orchestrator reads.

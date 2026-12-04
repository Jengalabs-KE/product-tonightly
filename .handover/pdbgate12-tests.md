# pdbgate12: batched database gate for seven branches (round 1)

Status: finished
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
| dbf780ff | `TEST_DB_NAME=pdbgate12_api bash apps/api/scripts/test-db.sh` | pass | built from 59 migrations |
| dbf780ff | vitest (reuse `pdbgate12_api`): `test/contract/buzz.test.ts` | **fail** | 14 tests: 13 passed, 1 failed |
| dbf780ff | same run: `test/buzz-map.test.ts` | pass | 16 of 16 |

Notes: one failure, **branch-caused** (both files are new on the branch, so there is no base run on main).
- Test: `buzz.test.ts > a labelled place and a labelled event return buzz and a sheet > place: the detail reply
  carries buzz, and the buzz route carries buzz and the sheet` (`test/contract/buzz.test.ts:97`).
- First error lines:
  ```
  AssertionError: expected [ { family: 'press', …(3) } ] to deeply equal [ { family: 'press', …(3) } ]
  -     "when": "5 hours ago",
  +     "when": "",
  ```
- Likely cause (read, not fixed): the API's database client turns column names into camelCase
  (`transform: { column: { from: postgres.toCamel } }`, `apps/api/src/lib/db.ts`), and the branch feeds that client to
  the ranking package through `rankingDb`. `readBuzzSources` (`packages/ranking/src/buzz.ts:188`) reads
  `r.observed_at`, which is then `undefined`; `String(undefined)` does not parse, so `agoText` returns "" for every
  link on the "Why it's buzzing" sheet. The row itself is right in the database (`observed_at` 5 hours before the
  run). The other one-word columns (family, source, url) are not affected, which is why only `when` is empty. So in
  the app, every sheet link would show an empty time. Not timing-dependent: it will fail on every run.
- Ran 18:27 to 18:28 EAT.
Summary: **not safe to merge** on this gate: the buzz sheet's link times are always empty when served by the API
(one contract test red). A fix is needed in the branch (read `observedAt` too, or alias the column), then a re-run of
`test/contract/buzz.test.ts`.

## (e) oracle/pbp23s
| commit SHA | command | pass/fail | counts |
|---|---|---|---|
| 35ad5d13 | `TEST_DB_NAME=pdbgate12_api bash apps/api/scripts/test-db.sh` | pass | built from 62 migrations |
| 35ad5d13 | in `services/ingest`: `DATABASE_URL=…/pdbgate12_api <venv>/bin/python -m pytest tests/test_refresh_db.py -rs -v` | pass | 4 collected, 4 passed, 0 skipped |

Notes: no failures and no skips: all four tests ran against the database (not the skip path). The code was imported
from the branch's worktree (checked). The first attempt could not make the venv: the server's `python3` has no
`ensurepip` (`python3.12-venv` is not installed) and no `pip`. I made the venv in `tmp-gate/venv` with the `uv`
0.9.5 binary an earlier session left in `~/Work/scratch/2026-11-30-b26-tools/uvbin/`, and installed
`services/ingest/requirements-dev.txt` into it; then re-ran. Ran 18:44 EAT. Branch tip moved to a5d0daa6 since the
brief, by review notes only.
Summary: safe to merge on this gate: the four new database tests for the "may have closed" mark pass on a real
database.

## (f) oracle/pltdrn
| commit SHA | command | pass/fail | counts |
|---|---|---|---|
| fd5879ee | `TEST_DB_NAME=pdbgate12_api bash apps/api/scripts/test-db.sh` | pass | built from 61 migrations |
| fd5879ee | vitest (reuse `pdbgate12_api`): `test/scenarios/drain.test.ts`, `test/scenarios/sc-19.test.ts` | pass | 2 of 2 files; 6 tests: 4 passed, 2 expected fail (sc-19's `it.fails` findings), 0 failed. drain 2 passed, sc-19 2 passed + 2 expected fail |
| fd5879ee | `sc-19.test.ts` repeat 1 (same reused database) | pass | 2 passed, 2 expected fail |
| fd5879ee | repeat 2 | pass | 2 passed, 2 expected fail |
| fd5879ee | repeat 3 | pass | 2 passed, 2 expected fail |
| fd5879ee | repeat 4 | pass | 2 passed, 2 expected fail |
| fd5879ee | repeat 5 | pass | 2 passed, 2 expected fail |

Notes: no failures, no skips; sc-19 is stable across 6 runs on one reused database (each 9 to 18 s). Ran 18:40 to
18:41 EAT.
Summary: safe to merge on this gate: the drain test and sc-19 (which uses the changed `driver.ts`) pass, and sc-19
repeats cleanly.

## (g) oracle/plg3s1
| commit SHA | command | pass/fail | counts |
|---|---|---|---|
| db4fc47c | `TEST_DB_NAME=pdbgate12_api bash apps/api/scripts/test-db.sh` | pass | built from 61 migrations |
| db4fc47c | vitest (reuse `pdbgate12_api`): `test/contract/plans-slots.test.ts` (first run ever) | pass | 1 file, 19 of 19 tests |

Notes: no failures, no skips. No test asserts an old refusal message that has changed since the conflicts were
resolved (all 19 pass). Ran 18:45 to 18:46 EAT.
Summary: safe to merge on this gate: the never-run slots contract test passes after the conflict resolution.

## Clean-up
- Every `tmp-gate/<name>` worktree removed with `git worktree remove --force`; `tmp-gate/venv` and the empty
  `tmp-gate/` folder removed. `git worktree list` shows none of them.
- Databases dropped: `tonightly_b27_pdbgate12` and `pdbgate12_api`; no `%pdbgate12%` database is left.
- One slip, no harm done: I first ran `bash services/vendor-import/bin/test-db.sh drop` without `VENDOR_DB`, so it
  aimed at the default `tonightly_b27`. That database did not exist ("does not exist, skipping"), so nothing was
  dropped. I then ran the right command.
- Only this hand-over is committed. Nothing pushed (the session brief says commit only; the orchestrator reads this
  folder).

## Overall
| branch | SHA tested | result | safe to merge on this gate |
|---|---|---|---|
| (a) plg3i | 25f7a2fc | 11 files, 102 passed + 13 expected fail | yes |
| (b) plg3k | ab475390 | pgTAP 48 + 1541 ok (whole suite green); plans-cant 14/14 | yes |
| (c) pbp96m | 9e727f4b | pgTAP pbp96 87 ok, g3 71, b32 96 (whole suite green) | yes |
| (d) pui41 | dbf780ff | buzz.test 13/14 (1 fail), buzz-map 16/16 | **no**: sheet link times always empty (branch-caused) |
| (e) pbp23s | 35ad5d13 | 4/4 database tests passed, none skipped | yes |
| (f) pltdrn | fd5879ee | drain + sc-19 pass; sc-19 stable over 5 repeats | yes |
| (g) plg3s1 | db4fc47c | plans-slots 19/19 | yes |

Server notes for whoever runs the next gate: the heavy gate was held for about 3 h 30 min (14:20 to about 18:10 EAT)
by two other sessions' full Transport OS vitest runs; and the server's `python3` cannot make a venv (no `ensurepip`),
so a `uv` binary is needed for Python gates.

## Founder said
- 2026-12-04 16:05 EAT: "No commit for 60+ min: if tests are still running, commit a progress note and push; if
  stuck or done, push your report and hand-over now (Status finished or blocked)."
  What I changed: committed this progress note at once. Tests are queued (not stuck on my side), so the status stays
  `started`. I did not push: the session brief says never push, and this folder's branch is what the orchestrator reads.

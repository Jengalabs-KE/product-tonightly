Status: started
Model and effort I ran as: Opus 5.5 (claude-opus-5-5), high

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
Notes:

## (d) oracle/plg3v2
| commit SHA | command | pass/fail | counts |
|---|---|---|---|
Notes:

## (e) oracle/plg3d
| commit SHA | command | pass/fail | counts |
|---|---|---|---|
Notes:

Summary:

## Founder said
nothing

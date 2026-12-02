Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the two majors of review round 1. Major 1: new migration 20261203130100_b46_03_buzz_first_seen.sql adds `first_observed_at` (set once by trigger) and redefines `ranking.refresh_buzz` to count a row if first seen by as_of and read its time as least(observed_at, as_of). Major 2: dropped the `buzz_runs` grant (in b46_02 and revoked in b46_03) and added `ranking.buzz_run_log()` (service key only), listed in b25_001.
Files changed:
- supabase/migrations/20261203130100_b46_03_buzz_first_seen.sql (new)
- supabase/migrations/20261203123000_b46_02_buzz_hourly.sql (grant line removed)
- packages/ranking/sql-tests/b46_002_buzz_hourly_test.sql (new cases 4b, 4c)
- packages/ranking/sql-tests/b25_001_rights_test.sql (buzz_run_log in the function list)
- .handover/b46buzz-fix1.md

| Finding | Change | Test |
|---|---|---|
| 1 major: signal seen again after the hour vanishes on re-run | first_observed_at + clamped time in refresh_buzz (b46_03) | b46_002 4b: re-record after the hour, re-run, label stays selling_fast, same labels/scores/counts, sheet not empty, first-seen did not move, a signal first seen after the hour is not counted |
| 2 major: service_role grant on ranking.buzz_runs | grant removed, revoke for DBs already migrated, buzz_run_log() | b25_001 check 3 and 5 (fail on the old schema: 2 not ok; pass now: 14/14); b46_002 4c |

Tests run and result (local Postgres 16 with Supabase roles/schemas stubbed, pgTAP, PostGIS, pgvector 0.6; all migrations applied):
- pgTAP on the fixed schema: b46_001 42 ok / 0 not ok; b46_002 27 ok / 0 not ok; b25_001 14 ok / 0 not ok; b25_002 9 ok; b25_003 36 ok; b25_004 2 ok.
- On the old schema (no b46_03, grant restored): b25_001 fails checks 3 and 5; b46_002 stops with an error at the first_observed_at check, so it fails too.
- pnpm --filter ./packages/ranking test: 8 files, 85 tests passed.
- services/warehouse pytest -m "not integration": 49 passed, 14 deselected.
Not run: ranking `test:db` and warehouse DB tests (need the Docker stack/roles), ui typecheck (no ui file touched), CI (rule 11).
Local-only workaround (not in the repo): pgvector 0.6 has no sparsevec or hnsw.iterative_scan, so for the test database I ran the b25 migrations from a temp copy with sparsevec replaced by text and those two `set` lines removed.

Self-check against the brief:
- Each major has a fix and a test: see the table; the tests were run on both schemas as above.
- No file outside the list changed: `git diff --stat` shows only the files above, all within the allowed list.
- Hand-over says Status: finished and is pushed: this file.
Known limits: first_observed_at for rows already in the table is set to their observed_at at migration time. A re-seen signal's "last seen" time (newest_at, ticket seen_at) reads as the run hour, not the later time. Rows first seen after a run hour are ignored when that hour is re-run (by design). Minors 3-10 left alone, as the brief says.
What is left or risky: the minors (UTC hour, migration file name order, block-list, press date, subpath export, docs wiring, keys, footer time). Apply b46_03 before the next hourly run. b46_02's timestamp still sorts before b28 (minor 4).

## Founder said
nothing

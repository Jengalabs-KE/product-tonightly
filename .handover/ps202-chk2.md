# ps202 chk2: hand-over

Status: finished
Model: opus, effort: high

Check of round 2's two majors after part fix2, on `origin/oracle/ps202` at 7187a98d. Report: `.review/ps202-c2.md`.

## Result

- Fixed: 1. Still open: 1. Tests: fail.
- Major 1 (chain branches merged when one is OSM-joined): fixed. The job reads a place's sources from all three
  places they live; both round 2 probes now ask instead of merge; the new database test passes on Postgres.
- Major 2 (the split deletes other merges' values): still open. The split code is right for all three cases on a
  real database (probe), and one merge after a reload is still exact. It stays open because:
  1. The pgTAP file does not pass on Postgres: a syntax error at line 95 (from the build), assertion 35 fails
     (fix2's section 5 change), section 8 aborts on a duplicate key (it reuses section 7's IDs), and with that
     changed, section 8's assertions 59 and 68 fail because its test values are never current, so nothing is copied.
  2. Fix2's second known limit is a wrong result in normal use: after B is split off and Y moves to A, a later split
     of C leaves Y, its credit and C's Overture data on A and shows C with no key. Fix: record that key move so the
     undo of C sends Y back.

## What ran

- `services/ingest` without a database: `31 passed, 23 skipped`; `ruff check`: `All checks passed!`
- A local database built in this container (PostgreSQL 16.16, PostGIS 3.4, pgvector 0.8.0 built from source,
  pgTAP, Supabase stand-in modelled on `packages/ranking/scripts/db-create.sh`). All 66 migrations loaded without
  error. Nothing about it is committed.
- Same pytest line with `DATABASE_URL`: `2 failed, 52 passed`. Both failures are older than fix2 (same failures on
  48a69b36).
- `supabase/tests/ps202_one_record_test.sql`: stops at line 95 (syntax error). Scratch copies with the bracket and
  section 8's IDs changed: `failed 3 tests of 73`.
- A scratch probe of the three cases, one merge after a reload and the known limit (results in the report).

## Database tests still owed

None for this check: the database tests ran here. They should be run again at the server gate once the pgTAP file is
fixed.

## Worth telling Nilay (outside this check, not caused by fix2)

- The duplicate job's automatic merge has never worked on a real database: `dedupe.py:402` sends the score as
  `double precision`, the function takes `real`, and Postgres refuses the call. Every planned merge fails.
- An OSM reload of a kept place drops OSM values another merge copied there (osm.py:409).

## Known limits of this check

- The test database is a stand-in, not the Supabase stack: `vault` is a plain table, no `storage` schema (the one
  migration that needs it skips itself).
- Major 2 judged against what the code does on Postgres, through my own probe with times set apart by hand, because
  the committed test does not exercise the time rule.
- Report only; nothing was fixed.

## Founder said

Nothing so far.

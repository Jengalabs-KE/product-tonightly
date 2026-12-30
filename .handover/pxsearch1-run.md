# pxsearch1-run

Status: finished

- Model: sonnet. Effort: low.
- Commit tested: f6747b16b2e1943dd924060de868c80046e08b20 (detached checkout, no code changed)
- Date: 2026-12-30 (UTC)

## Result

No red test. No test was run a second time.

## Test files, counted before and at the end

| Group | Before | Ran |
|---|---|---|
| supabase/tests (SQL) | 82 | 82 |
| apps/api test/ (4 parts) | 185 | 185 (47+46+46+46) |
| apps/api src/modules (own configs) | 58 | 58 |
| packages/ranking unit | 21 | 21 |
| packages/ranking database | 11 | 11 |
| packages/ranking sql-tests | 12 | 12 |
| services/agents | 61 | 61 |

## Count lines

Set-up: shared packages, api and agents built (exit 0). Database: 172 of 172 migrations, last 20261224090700.

SQL tests, four copies side by side:
  82 files ok=6092 notok=0 (every file: exit 0, no plan mismatch, no error)

Concurrency check, on a copy: 14 "ok" lines
  All concurrency checks passed. exit=0

scripts/test/role-rights.test.mjs:
  # tests 4
  # pass 4
  # fail 0
  # skipped 0
  exit=0

apps/api, four parts side by side, each on its own database built from 172 migrations:
- part 1/4
  Test Files  47 passed (47)
  Tests  666 passed (666)
- part 2/4
  Test Files  46 passed (46)
  Tests  610 passed | 5 expected fail (615)
- part 3/4
  Test Files  46 passed (46)
  Tests  791 passed | 4 expected fail (795)
- part 4/4
  Test Files  46 passed (46)
  Tests  638 passed (638)

apps/api module runs (each exit 0):
- ask
  Test Files  20 passed (20)
  Tests  202 passed (202)
- takes
  Test Files  11 passed (11)
  Tests  155 passed (155)
- seen
  Test Files  2 passed (2)
  Tests  20 passed (20)
- whatsapp
  Test Files  12 passed (12)
  Tests  142 passed (142)
- freshness
  Test Files  2 passed (2)
  Tests  20 passed (20)
- editorial
  Test Files  1 passed (1)
  Tests  6 passed (6)
- advisory
  Test Files  3 passed (3)
  Tests  39 passed (39)
- consents
  Test Files  1 passed (1)
  Tests  31 passed (31)
- offline
  Test Files  6 passed (6)
  Tests  53 passed (53)

packages/ranking, unit:
  Test Files  21 passed (21)
  Tests  386 passed (386)
packages/ranking, database:
  Test Files  11 passed (11)
  Tests  143 passed (143)
packages/ranking, sql-tests:
  total 299 checks, 0 failed, 0 files with problems

services/agents:
  Test Files  61 passed (61)
  Tests  2913 passed (2913)

Cost-map test files (apps/api/test/cost-map.test.ts, services/agents/test/cost-map.test.ts and
cost-map-check-script.test.ts) are inside the counts above; all files passed.

## Done when

- Every count line is in this file: yes.
- Pushed: yes.
- No test still runs: yes (test database containers and the container daemon stopped).

## How it was run (differences from the plain commands)

- Containers other than the database were stopped, because they held sessions that blocked copying it.
- The SQL tests ran with psql, file by file, on four copies of the migrated and seeded database (pgTAP added to each copy).
- The concurrency check has a fixed database name: a scratch copy of the script pointed at a copy. The repository's file is unchanged.
- The network for the local stack was made by hand first, because the start script stops when that network does not exist yet.
- The turbo build command failed to start on this machine ("Exec format error"); the same packages were built with pnpm's recursive run.

## Known limits

- The website's own tests were not run (another machine), as the task says.
- 9 tests are marked "expected fail" in apps/api (5 in part 2, 4 in part 3); they are part of the code.
- The session's assigned branch name does not follow the cloud/tonightly-<task> pattern in the repository rules; the assigned branch was used.
- The first commit on this branch and this one carry no credit or session lines.

## What is left

Nothing for this run. The orchestrator lands the work.

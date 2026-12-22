# Full test run of origin/main on the server (pf13test-p1)

Commit under test: `94c1f241db0c2be9a5e4f303a13243e473af3767` (origin/main)
Run id: pf13test-p1-a1. Model: haiku (claude-haiku-5-5), effort medium.
Logs: `/home/ubuntu/Work/run/pf13test-p1-a1/logs/` (one file per suite).

No fixes and no code changes were made. No CI, no workflow runs, no deploys. Staging was not touched.

## Test databases (throw-away)

- Built with `TEST_DB_NAME=<name> bash apps/api/scripts/test-db.sh`, which applies all 125 migrations from main to an empty database.
- Names: `pf13test_api` (API), `pf13test_db` (pgTAP), `pf13test_admin` (admin db tests), `pf13test_ing` (ingest pytest). Each suite that writes has its own database.
- Address used: `127.0.0.1:54422` on the server's local Supabase stack. Staging's database `tonightly_staging` is on the same Postgres server but is reached only on the Docker network (its `DATABASE_URL` host is `supabase_db_tonightly` on port 5432, not published). The test databases are not staging.
- **Deviation from the brief:** the brief asked for a throw-away database "on a free port". I did not start a second Postgres. Building a Supabase-compatible copy needs the managed schemas (auth, storage, realtime) from the stack, which is a larger job. The four test databases are separate databases with `pf13test` names on the stack's server. Nothing else was used.
- All four were dropped at the end of the run (`drop database ... with (force)`). No container or process I did not start was stopped.
- Not run against the shared databases on purpose: `tonightly_api_test`, `postgres`, `tonightly_b25*`, `tonightly_b32`.

## Run order and the pause

- Parts first ran side by side. The heavy gate then had 1 slot (load 3.67 per CPU), and another session held it.
- At about 21:50 the Mac orchestrator asked (MERGE-WAITING present in `~/Work/state/week-orch/`) that merges go first. I let the two running parts finish (mobile, API). I stopped my two queued parts that had not started (packages, services).
- After `MERGE-WAITING` was gone (about 22:15), I re-ran the parts one at a time: packages, services, root tests, then the failing files alone.
- Packages were re-run with `--continue`, because the first run stopped at the first failure.
- Parts that finished before the pause (web, admin, site, ingest, warehouse unit, pgTAP) were not re-run.

## Suites

Command prefix for all: `heavy -- ...` (through the gate). "Files" is the number of test files. Times are the vitest or turbo "Duration" lines.

| Suite | Command | Files | Passed | Failed | Skipped | Time |
|---|---|---|---|---|---|---|
| web | `pnpm --filter @tonightly/web test` | 94 | 1677 | 0 | 0 | 68 s |
| mobile | `pnpm --filter @tonightly/mobile test` | 104 | 1688 | 0 | 3 | 980 s |
| API | `pnpm --filter @tonightly/api test` (db `pf13test_api`) | 119 | 1362 (+10 expected fail) | 1 (passed on repeat) | 0 | see `logs/api.log` |
| packages | `pnpm turbo run test --force --continue '--filter=./packages/*'` | 105 across 10 packages | 3733 | 1 (analytics) | 0 | about 10 s turbo time plus vitest |
| services (agents, notify, payments, trust, whatsapp) | `pnpm turbo run test --force --continue --filter=./services/...` | agents 46, notify 15, payments 7, trust 5, whatsapp 27 (plus the 1-file copies, see table below) | see row details below | see below | 0 | see `logs/services-node.log` |
| site | `pnpm --filter @tonightly/site test` (node --test) | 23 tests | 23 | 0 | 0 | 11 s |
| root tests | `pnpm --filter @tonightly/tests test` | 26 | 392 (+4 expected fail, 48 todo) | 2 | 0 | see `logs/root-tests.log` |
| admin unit | `pnpm --filter @tonightly/admin test` | unit project | 93 | 0 | 0 | 6 s |
| admin db | `ADMIN_TEST_DB_URL=... pnpm --filter @tonightly/admin test:db` (db `pf13test_admin`) | db project | 148 | 0 | 0 | 14 s |
| database (pgTAP) | `supabase test db --remote=...pf13test_db` | 62 | 5317 | 0 (Result: PASS) | 0 | 27 s |
| ingest (Python) | `bash services/ingest/bin/run.sh --pytest -rs` (db `pf13test_ing`) | pytest | 1112 | 0 | 17 | 48 s |
| warehouse unit | `bash services/warehouse/bin/run.sh --pytest -m "not integration"` | pytest | 49 | 0 | 15 deselected (integration, not run) | 4 s |

Service rows, as printed by turbo. Each of notify, payments, trust and whatsapp also prints the agents cost-map suite (54 tests) inside its own run, so there are two summaries per package:

| Package | Summary 1 (tests) | Summary 2 (tests) |
|---|---|---|
| agents | 46 files: 2160 passed, 3 failed (2163) | - |
| notify | 54: 51 passed, 3 failed (the agents cost-map copy) | 268: 267 passed, 1 failed (15 files) |
| payments | 54: 52 passed, 2 failed (the agents cost-map copy) | 191: 190 passed, 1 failed (7 files) |
| trust | 54: 52 passed, 2 failed (the agents cost-map copy) | 69: 68 passed, 1 failed (5 files) |
| whatsapp-gateway | 54: 52 passed, 2 failed (the agents cost-map copy) | 843: 841 passed, 2 failed (27 files) |

## Failures (every failing file, with its repeat run alone)

| Suite | File | Test name | First error line | Fails twice? | Likely shared cause |
|---|---|---|---|---|---|
| API | test/contract/plans.test.ts | chat > post, page backwards, members only, limit 30 a minute | not captured in my summary (see `logs/api.log`) | passed on repeat (10/10) | timing or rate-limit flake in the full run; not confirmed |
| analytics | test/explore-events.test.ts | one name per alert > every alert type in the catalogue has a tracked name | `catalogue alert "freed_up" has no tracked name: expected undefined to be defined` | **fails twice** | catalogue has an alert type with no tracked name |
| agents | eval/bakeoff/hosts.test.ts | the comparison of three fake hosts > re-running one host keeps the others' last results | not captured | passed on repeat (31/31) | not confirmed |
| agents | test/cost-map.test.ts | cost map: calls outside the agents package > still reads real node:net use as an outbound call; and > reads the outbound calls the old pattern missed | `TestTimeoutError: Test timed out in 5000ms` | flaky: passed 54/54 on the first repeat, then 1 or 2 timeouts in the other runs (the copies inside trust and whatsapp) | 5 s test timeout under load; the same two tests flip |
| notify, payments, trust, whatsapp | test/cost-map.test.ts (agents copy, 54 tests) | the same two tests as above, plus "lists every paid call" in some | `TestTimeoutError` | flaky, as above | same as above |
| trust | test/cost-map.test.ts | lists every paid call in this package in the cost map | `AssertionError` (cost-map check script exits 1: expected 1 to be 0) | **fails twice** | the repo's cost-map check script finds paid calls not listed in the cost map |
| whatsapp-gateway | test/cost-map.test.ts | lists every paid call in this package in the cost map | same as trust | **fails twice** | same as trust |
| whatsapp-gateway | test/people/machine.test.ts | the message cap > a random run of 400 mixed inputs never sends a friend more than 4 | not captured | passed on repeat (35/35) | random inputs; not confirmed |
| agents | eval/tilly/swahili.test.ts (picks/asks checker) | printed lines `FAIL A15 [en] first pick not good`, `FAIL S03 [sheng] ...`, and others | these are printed report lines, not vitest failures in the summary | passed on repeat (swahili 8/8, tilly 7/7, explore-asks 7/7) | source of the printed lines not pinned down |
| tests (root) | unit/store-listing.test.ts | feature table > every row cites at least one file and each cited path exists | `F01: apps/mobile/app/sign-in.tsx: expected false to be true` | **fails twice** | the feature table cites a file path that does not exist |
| tests (root) | unit/visible-name.test.ts | the old name is not shown to anyone > no line of screen text, message, template or store copy says it | 8 hits, e.g. `apps/mobile/src/features/onboarding/phoneKept.ts:18: export const PHONE_SAVES_KEY = "tonightly.phone.saves";` | **fails twice** | storage-key strings with the name in mobile and web are flagged by the check |

Totals in the failing files: 1 API test (passed on repeat), 1 analytics (fails twice), 3 agents cost-map cases (flaky), 2 trust cost-map (1 fails twice), 2 whatsapp cost-map (1 fails twice), 1 whatsapp machine (passed on repeat), 2 root-test files (both fail twice).

## Skipped suites and why

- **Ingest, 17 skipped:** 15 in `tests/test_staging_runbook.py` ("docs/ops/STAGING.md not mounted" in the container), 2 in `tests/test_city.py` ("the migrations are outside services/ingest"). The database-backed ingest tests ran (they had `pf13test_ing`).
- **Mobile, 3 skipped:** `describe.skipIf` in `sheet.test.tsx` (SHOTS_HTML not set) and `store-graphics.test.ts` (no Chromium present). Exact three not named in the log.
- **Warehouse unit, 15 deselected:** integration tests (`-m "not integration"`). Not run, see below.
- **API, 10 expected fail; root tests, 48 todo and 4 expected fail:** these are not skips; they are marked by the tests.

## Not run

- **Ranking `test:db` and `test:sql`:** the ranking database scripts refuse any name that is not `tonightly_b25*`. They would have needed the shared `tonightly_b25`.
- **Warehouse integration tests and `test.sh`:** the warehouse test script rebuilds `tonightly_b32` on the shared stack, and its database script refuses other names.
- **API `test:db`:** it is only a database-building script (default `tonightly_api_test`, shared). The API tests themselves ran against `pf13test_api`.
- **Web and mobile end-to-end (Playwright) files under `_e2e`:** not part of the `test` scripts. Not run.
- **Ingest integration against the real stack, and the Docker images:** `tonightly-ingest:dev` and `tonightly-warehouse:dev` were built by `run.sh` on first use. They are kept as cache; no container was left running.

## Environment notes

- `pnpm install --frozen-lockfile` ran in the worktree (1193 packages). The `sharp` install step ran; nothing approved.
- Turbo used the shared worktree cache for the builds (`@tonightly/api^...`, `@tonightly/web^...` and others). Test runs used `--force`.
- The `services/warehouse` and `services/ingest` Python runs used their Docker images. Those runs were not through `npm`.
- Two heavy calls from other sessions were in the queue during the run. Mine waited for slots; none failed for lack of a slot.

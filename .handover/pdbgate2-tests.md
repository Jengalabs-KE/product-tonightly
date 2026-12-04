# pdbgate2-tests hand-over

Status: finished

Model: Sonnet 5.5 (claude-sonnet-5-5), effort high.

Server database test gate 2 for the merge seat. Report only: no product code or test changes.
Full table, notes and migration report: `.handover/pdbgate2-results.md`.

## Short summary

- Passed: item 0 (main b31b48f3, then 86ccbc8f), plb43 (ingest 77, 0 skipped), plself2 (57), pguest (24 API, 20
  real-API browser, 22 mock browser), pladmin (99).
- pltrend: its three migrations apply after main, trending tests pass, ranking SQL 213 passed. 1 known pgTAP failure
  (`015_b09_api_test.sql`: 6 recurring jobs, 5 expected). `pltrend_01` sorts before main's latest migration.
- plg3t merged onto main 86ccbc8f: 105 passed, 1 failed ("Let Tilly pick" now also schedules `plan_expire` and
  `walkin_offer`; plain main passes). pgTAP 2873 passed.
- `20261205140000`: `b29`, `b44v` and `plsblock` still use it and need new numbers.

## Not run, or run differently

- No venv for the ingest tests (no pip here; running the downloaded installer was refused). They ran in the local
  `tonightly-ingest:dev` image, which has the pinned versions.
- The apps/admin collections database tests, and buzz tests in packages/ranking and services/warehouse on main.
- The item named `.review/pdbgate2-results.md`; the kit refuses `.review/` files on a build part, so the table is in
  `.handover/pdbgate2-results.md`.

## Added during the run

- Orchestrator message (4 Dec): item 0, run first. One full database pass on main `b31b48f3` (pex24, pllomount,
  plg3p1, plg3v2, plg3d merged together): test-db.sh build, whole pgTAP suite, all apps/api vitest, apps/admin
  `--project db`, notify database tests. Main's buzz analytics test is expected to fail until the plmon fix: report
  it, do not chase it.
- Second orchestrator message (4 Dec): item 0 moves to main `86ccbc8f` (plnight2 landed). `b31b48f3` had already
  been run in full, so on `86ccbc8f` only: database build, apps/api night-homesafe, wiring2 and privacy tests, and
  notify `delivery.test.ts`. The apps/mobile shell-walk theme check is a known flake on main (not part of this run).
- Third orchestrator message (4 Dec): added item 6 ("plg3t"; the brief's own step 6 is the migration report).
  `oracle/plg3t` at `33c15097`, tested merged onto main `86ccbc8f` in a throwaway local branch (never pushed):
  database build, apps/api plans tests (plans-lifecycle, plans-card, loop) and pgTAP.

## Founder said

(nothing)

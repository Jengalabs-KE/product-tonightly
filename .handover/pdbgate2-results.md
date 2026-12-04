# pdbgate2: server database test results

Run on jenga-cloud, 4 Dec 2026, against the local Supabase Postgres (127.0.0.1:54422), own databases only.
No product code or test was changed. No branch tip moved from the SHA tested.

## Summary

| target | result |
|---|---|
| item 0: main b31b48f3, then 86ccbc8f | all passed |
| 1. plb43 | passed, 0 skipped |
| 2. plself2 | passed |
| 3. pguest | passed (API, real-API browser, mock browser) |
| 4. pltrend | migrations apply after main; trending tests pass; **1 known pgTAP failure** (015, 6 jobs against 5 expected) |
| 5. pladmin | passed, no conflict markers |
| item 6: plg3t merged onto main 86ccbc8f | **1 failure that the merge causes** ("Let Tilly pick" timers); pgTAP passes |

**Needs action before merging plg3t:** merged onto main, locking a "Let Tilly pick" plan also schedules `plan_expire`
and `walkin_offer` (from plg3t's new `apps/api/src/modules/plans/timers.ts`). Main's test expects only
`plan_rsvp_by`. Plain main passes. Whether the test or the code should change was not decided here.

**Needs action before merging pltrend:** update the job count in `supabase/tests/015_b09_api_test.sql`, and see the
migration report (`pltrend_01` sorts before main's latest).

## Results

| branch | SHA | command | passed / failed / skipped | first failure lines |
|---|---|---|---|---|
| main (item 0) | b31b48f3 | `TEST_DB_NAME=pdbgate2_main bash apps/api/scripts/test-db.sh` | built from 52 migrations, 0 failed | none |
| main (item 0) | b31b48f3 | `supabase test db "--remote=postgresql://postgres:postgres@127.0.0.1:54422/pdbgate2_main?sslmode=disable"` (CLI 3.4.0; it has no `--db-url`) | 2873 / 0 / 0 (26 files, PASS) | none |
| main (item 0) | b31b48f3 | apps/api `vitest run` (all), `TEST_DB_REUSE=1`, fresh `pdbgate2_main` | 351 / 0 / 0 (30 files) | none |
| main (item 0) | b31b48f3 | apps/admin `vitest run --project db`, `ADMIN_TEST_DB_URL` on fresh `pdbgate2_main` | 99 / 0 / 0 (4 files) | none |
| main (item 0) | b31b48f3 | notify `vitest run --config vitest.db.config.ts` on `tonightly_b24_pdbgate2` | 70 / 0 / 0 (5 files) | none |
| main (item 0) | b31b48f3 | notify `scripts/run-sql-tests.sh` on `tonightly_b24_pdbgate2` | 27 / 0 / 0 | none |
| main (item 0) | 86ccbc8f | `TEST_DB_NAME=pdbgate2_main bash apps/api/scripts/test-db.sh` | built from 52 migrations, 0 failed | none |
| main (item 0) | 86ccbc8f | apps/api `vitest run` night-homesafe, wiring2, contract/privacy, parties/privacy, privacy/no-leak | 46 / 0 / 0 (5 files) | none |
| main (item 0) | 86ccbc8f | notify `vitest run --config vitest.db.config.ts test/db/delivery.test.ts` | 32 / 0 / 0 (1 file) | none |
| oracle/plb43 | 9964860d | `TEST_DB_NAME=pdbgate2_plb43 bash apps/api/scripts/test-db.sh` | built from 48 migrations, 0 failed | none |
| oracle/plb43 | 9964860d | `DATABASE_URL=…/pdbgate2_plb43 PYTHONPATH=services/ingest python -m pytest services/ingest/tests -rs -p no:cacheprovider`, run in a throwaway `tonightly-ingest:dev` container (see note 1) | 77 / 0 / 0 (includes test_match.py and test_osm_load.py) | none |
| oracle/plself2 | f8a5d926 | `TEST_DB_NAME=pdbgate2_plself2 bash apps/api/scripts/test-db.sh` | built from 48 migrations (all of the branch, up to `20261205130000_plfeeds_event_collections`, with `20261204130000`–`130200` g2 and `20261205120000_g4_01_self_booking`) | none |
| oracle/plself2 | f8a5d926 | apps/api `vitest run` bookings-self, bookings-self-checkin, approvals-standing, `TEST_DB_REUSE=1` | 57 / 0 / 0 (3 files) | none |
| oracle/pguest | e4687b4f | `TEST_DB_NAME=pdbgate2_pguest bash apps/api/scripts/test-db.sh` | built from 48 migrations, 0 failed | none |
| oracle/pguest | e4687b4f | apps/api `vitest run test/guests`, `TEST_DB_REUSE=1` | 24 / 0 / 0 (3 files) | none |
| oracle/pguest | e4687b4f | `pnpm --filter @tonightly/web build` | built | none |
| oracle/pguest | e4687b4f | playwright `real-api.playwright.config.ts`, `GUEST_REAL_DB_URL` on `pdbgate2_pguest`, ports 5183/5184 | 20 / 0 / 0 (phone-390 and desktop-1440) | none |
| oracle/pguest | e4687b4f | playwright `playwright.config.ts` (mock, no database), port 5186, `--trace off` | 22 / 0 / 0 | none |
| oracle/pltrend | 65bdb0f5 | plain `test-db.sh` build of the branch (`pdbgate2_pltrend`) | built from 52 migrations, 0 failed | none |
| oracle/pltrend | 65bdb0f5 + main 5f50a40d | main-only build (`pdbgate2_pltrend_after`), then the three pltrend files with `psql -v ON_ERROR_STOP=1`, in order | 52 main migrations, then 3 of 3 applied (log below) | none |
| oracle/pltrend | 65bdb0f5 + main 5f50a40d | `test-db.sh` on a merged folder, name order (`pdbgate2_pltrend_merged`) | built from 55 migrations, 0 failed | none |
| oracle/pltrend | 65bdb0f5 | whole `supabase test db --remote=…/pdbgate2_pltrend` | **2687 / 1** / 0 (24 files) | `015_b09_api_test.sql` test 24 "five recurring jobs are scheduled": have 6, want 5 (known minor) |
| oracle/pltrend | 65bdb0f5 | rerun alone: `… supabase/tests/015_b09_api_test.sql` | **34 / 1** / 0 | same failure, so not a flake. This file passes on main b31b48f3 (item 0), where there are 5 jobs |
| oracle/pltrend | 65bdb0f5 | `packages/ranking/scripts/run-sql-tests.sh` on `tonightly_b25_pdbgate2` (see note 2) | 213 / 0 / 0 (9 files, includes pltrend_001..003 and b25_001) | none |
| oracle/pltrend | 65bdb0f5 | ranking `vitest run test/trending.test.ts` | 27 / 0 / 0 | none |
| oracle/pltrend | 65bdb0f5 | ranking `vitest run --config vitest.db.config.ts test/db/trending.test.ts`, `RANKING_DB_URL` | 5 / 0 / 0 | none |
| oracle/pltrend | 65bdb0f5 | apps/api `vitest run test/contract/trending.test.ts test/worker/trending-job.test.ts`, fresh `pdbgate2_pltrend` | 12 / 0 / 0 | none |
| oracle/pltrend | 65bdb0f5 | apps/admin `vitest run --project db test/db/trending.test.ts test/db/rights.test.ts` | 42 / 0 / 0 | none |
| oracle/pltrend | 65bdb0f5 | apps/admin `vitest run --project unit test/unit/trending.test.tsx` | 16 / 0 / 0 | none |
| oracle/pladmin | a1a0b673 (still the newest tip) | `git grep -nE "^(<<<<<<<\|>>>>>>>)" a1a0b673` | no hits | none |
| oracle/pladmin | a1a0b673 | `test-db.sh` build (`pdbgate2_pladmin`) | built from 49 migrations, 0 failed | none |
| oracle/pladmin | a1a0b673 | apps/admin `vitest run --project db`, `ADMIN_TEST_DB_URL` | 99 / 0 / 0 (4 files) | none |
| oracle/plg3t (item 6) | 33c15097 merged onto 86ccbc8f | `git merge --no-ff 33c15097` on a throwaway local branch (deleted afterwards, never pushed) | merged cleanly, no conflicts | none |
| oracle/plg3t (item 6) | 33c15097 + 86ccbc8f | `test-db.sh` build of the merged tree (`pdbgate2_plg3t`) | built from 52 migrations, 0 failed | none |
| oracle/plg3t (item 6) | 33c15097 + 86ccbc8f | apps/api `vitest run` plans-lifecycle, plans-card, plans-timers, plans, plan-rules, integration/plan-flow, worker (see note 3) | **105 / 1** / 0 (7 files) | `plans-lifecycle.test.ts:440` "“Let Tilly pick” shows one place, stores nothing, and one tap makes a locked shape D plan": expected `["plan_rsvp_by"]`, received `["plan_expire","plan_rsvp_by","walkin_offer"]` |
| oracle/plg3t (item 6) | 33c15097 + 86ccbc8f | rerun alone: plans-lifecycle | **21 / 1** / 0 | same failure, so not a flake |
| main (comparison) | 86ccbc8f | the same file on plain main | 22 / 0 / 0 | none |
| oracle/plg3t (item 6) | 33c15097 + 86ccbc8f | whole `supabase test db --remote=…/pdbgate2_plg3t` | 2873 / 0 / 0 (26 files, PASS) | none |

## Notes

1. **Ingest tests did not run in a venv.** This server has no pip or `ensurepip`, and running the downloaded pip
   installer was refused by the session's permission check. The local `tonightly-ingest:dev` image already holds the
   pinned versions of `requirements-dev.txt` (pytest 9.2.0, duckdb 2.0.1, psycopg 3.3.9, Python 3.12.16), so the
   tests ran there: `docker run --rm --network host`, worktree mounted read-only, `PYTHONPATH=services/ingest`.
2. The ranking scripts only accept `tonightly_b25*` names and the notify tests only `tonightly_b24*`. Own names
   `tonightly_b25_pdbgate2` and `tonightly_b24_pdbgate2` were used. pgTAP was added to the first by hand.
3. No test file is named `loop`. All plans files were run, plus `worker.test.ts`, which plg3t also changes. The whole
   API suite was not run on the merged tree.
4. Main's expected buzz analytics failure did not appear in any suite item 0 names. Buzz tests in
   `packages/ranking` and `services/warehouse` are not in those suites and were not run on main.
5. The apps/mobile shell-walk flake was not part of any run.
6. Gate 1's 3 `linkouts.test.ts` failures on plain main did not appear: the whole API suite passed on b31b48f3.
7. plb43, plself2 and pguest were tested on their own migrations (48 files), without main's later ones
   (`g2_04_review_fixes`, `pex_02_dayparts`, `lo_01_linkout_counts`, `g3_01_pilot_events`), and not merged with
   newest main. pladmin had 49 (up to `g2_04`).

## pltrend: migrations after main (log)

Main-only build from `origin/main` 5f50a40d: `Built pdbgate2_pltrend_after from 52 migrations.`
Then the three files, in order, each exit code 0. Last lines of each log:

```
20261205160000_pltrend_01_trending_now          (19 lines)   CREATE FUNCTION ×4, REVOKE, GRANT
20261206160000_pltrend_02_trending_schedule     (1 line)     INSERT 0 1
20261206160100_pltrend_03_inputs_people_rsvp    (1 line)     CREATE FUNCTION
```

Merged folder in name order: `Built pdbgate2_pltrend_merged from 55 migrations.` Last lines of its log:

```
NOTICE:  view "admin_queue" does not exist, skipping
NOTICE:  role "postgres" has already been granted membership in role "tonightly_discovery" by role "postgres"
NOTICE:  role "service_role" has already been granted membership in role "tonightly_discovery" by role "postgres"
```

## Migration report

Checked against `origin/main` 5f50a40d (latest migration `20261206121200_g3_01_pilot_events.sql`) and all 282
`origin/oracle/*` refs.

**Migrations added** (`git diff --name-only --diff-filter=AR origin/main...<SHA> -- supabase/migrations`):

| branch | added |
|---|---|
| plb43, plself2, pguest, pladmin, plg3t | none |
| pltrend | `20261205160000_pltrend_01_trending_now`, `20261206160000_pltrend_02_trending_schedule`, `20261206160100_pltrend_03_inputs_people_rsvp` |

**Clashes and order for pltrend**

- None of its three numbers is used by a file on main, or by a different file name on any `origin/oracle/*` ref.
- `20261205160000_pltrend_01` **sorts before main's latest**, so it would apply out of order on a database that
  already has main. The other two sort after. It applied on top of main with `psql`; how the Supabase migration tool
  treats the order was not tested.
- `origin/oracle/merge-pltrend-mac` (older, tip 7f822daf) holds an earlier copy: `pltrend_01` as `20261204130000`
  (the number of main's `g2_01_group_loop`) and a different `pltrend_03`. It should not be merged.

**`20261205140000`**: not on main. Five different files use it:

| file | held by | state |
|---|---|---|
| `b29_booking_agent` | oracle/p10b29-part3-mac | not on main; sorts before main's latest |
| `b44v_01_venue_routes` | oracle/b44v | not on main; sorts before main's latest |
| `plsblock_01_comment_blocks` | oracle/plsblock | not on main; sorts before main's latest |
| `g3_01_pilot_events` | oracle/plg3p1, oracle/plg3p1-rev1-mac | main holds it renumbered as `20261206121200` |
| `lo_01_linkout_counts` | oracle/pllomount | main holds it renumbered as `20261206121100` |

So `b29`, `b44v` and `plsblock` still need new numbers after `20261206121200` before they merge. `schema_migrations`
has the version as its primary key.

**`git ls-tree -r --name-only <ref> supabase/migrations/`**, lines with the numbers above (main has none):

```
origin/oracle/b44v: supabase/migrations/20261205140000_b44v_01_venue_routes.sql
origin/oracle/merge-pltrend-mac: supabase/migrations/20261206160000_pltrend_02_trending_schedule.sql
origin/oracle/merge-pltrend-mac: supabase/migrations/20261206160100_pltrend_03_inputs_people_rsvp.sql
origin/oracle/p10b29-part3-mac: supabase/migrations/20261205140000_b29_booking_agent.sql
origin/oracle/plg3p1: supabase/migrations/20261205140000_g3_01_pilot_events.sql
origin/oracle/plg3p1-rev1-mac: supabase/migrations/20261205140000_g3_01_pilot_events.sql
origin/oracle/pllomount: supabase/migrations/20261205140000_lo_01_linkout_counts.sql
origin/oracle/plsblock: supabase/migrations/20261205140000_plsblock_01_comment_blocks.sql
origin/oracle/pltrend: supabase/migrations/20261205160000_pltrend_01_trending_now.sql
origin/oracle/pltrend: supabase/migrations/20261206160000_pltrend_02_trending_schedule.sql
origin/oracle/pltrend: supabase/migrations/20261206160100_pltrend_03_inputs_people_rsvp.sql
```

**Other duplicate numbers seen on old branches** (not part of this gate): `20261201130000` (tonightly-whatsapp-live,
tonightly-parties), `20261203140000` (plmon-fixe-mac `b46_04_buzz_tracking_plan`, against `g2_01` copies on
p11schema, plg3g-dbtest-a2, plg3g-fix1-mac), `20261204130000` (main `g2_01`, against files on plg3c, plg3c-fix1-a2,
plfeeds, merge-pltrend-mac). `plmon-fixe-mac`'s file also sorts before main's latest and may need a new number.

## Left out

- The `apps/admin/test/collections` database tests (own vitest config, not picked up by the named command).
- Full repository run, CI and GitHub Actions.

## Clean-up

All 11 databases made for this run were dropped (9 `pdbgate2_*`, plus `tonightly_b24_pdbgate2` and
`tonightly_b25_pdbgate2`). A `pg_database` query for names like `pdbgate2%` or `%pdbgate2` returns 0.

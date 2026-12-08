# Database test gate 3: results

Server jenga-cloud, 4 Dec 2026, about 04:05 to 04:15 Nairobi time. Postgres: container `supabase_db_tonightly`,
127.0.0.1:54422. Own databases only.

## Summary

- **main 7cc048bb:** all passed except one API test. That test fails only between 04:00 and 05:00 Nairobi time,
  which is when this gate ran. It is a fault in the test's timing.
- **pltrend fb3d5a0c:** every named test passed.
- **plmon 5718ddaa:** passed, with the drill's failure checks untested. Part 2 of the monitoring script did not
  run, and 13 of its 16 tests ran nowhere (list under "Notes on plmon"). Part 3 is not a stand-in for part 2.
- **Migration numbers:** no duplicates. One pltrend migration sorts **before** main's newest (see below).

## Results

| # | branch | SHA | command | passed / failed / skipped | first failure lines |
|---|---|---|---|---|---|
| 0.1 | main | 7cc048bb | `test-db.sh` build (`pdbgate3_main`, `_api`, `_admin`) | built, 52 migrations | none |
| 0.2 | main | 7cc048bb | `supabase test db` (whole pgTAP suite, 26 files) | 2873 / 0 / 0 | none |
| 0.3a | main | 7cc048bb | apps/api `npx vitest run` (32 files) | 380 / **1** / 0 | `wiring.test.ts` > feeds > "Events tonight holds a live event tonight": `expected [] to include '88088e82-…'` (line 93) |
| 0.3b | main | 7cc048bb | rerun alone on a rebuilt database: `npx vitest run test/contract/wiring.test.ts` | 15 / **1** / 0 | same test, same assertion |
| 0.3c | main | 7cc048bb | **diagnostic only, not a pass:** same file, with `ranking.tonight_end` replaced in the throwaway database by "now + 1 day" | 16 / 0 / 0 | none |
| 0.4 | main | 7cc048bb | apps/admin `npx vitest run --project db` (4 files) | 99 / 0 / 0 | none |
| 0.5 | main | 7cc048bb | notify `vitest run --config vitest.db.config.ts`, `NOTIFY_DB=1` (5 files, all `test/db`) | 72 / 0 / 0 | none |
| 1.0 | oracle/pltrend | fb3d5a0c | `test-db.sh` build from the branch (`pdbgate3_pltrend`, `_pltrend_api`, `tonightly_b25_pdbgate3`) | built, 55 migrations | none |
| 1.1 | oracle/pltrend | fb3d5a0c | apps/admin `vitest run --project db test/db/rights.test.ts` | 31 / 0 / 0 | none |
| 1.2 | oracle/pltrend | fb3d5a0c | pgTAP `supabase/tests/015_b09_api_test.sql` | 35 / 0 / 0 | none |
| 1.3 | oracle/pltrend | fb3d5a0c | apps/api `vitest run test/contract/trending.test.ts test/worker/trending-job.test.ts` | 12 / 0 / 0 | none |
| 1.4 | oracle/pltrend | fb3d5a0c | apps/admin `vitest run --project db test/db/trending.test.ts` | 11 / 0 / 0 | none |
| 1.5 | oracle/pltrend | fb3d5a0c | apps/admin `vitest run --project unit test/unit/trending.test.tsx` | 16 / 0 / 0 | none |
| 1.6 | oracle/pltrend | fb3d5a0c | packages/ranking `vitest run --config vitest.db.config.ts test/db/trending.test.ts` (`RANKING_DB=1`, `RANKING_DB_URL`) | 5 / 0 / 0 | none |
| 1.7 | oracle/pltrend | fb3d5a0c | packages/ranking `vitest run test/trending.test.ts` (no database) | 27 / 0 / 0 | none |
| 2.0 | oracle/plmon | 5718ddaa | `test-db.sh` build from the branch (`pdbgate3_plmon`) | built, 53 migrations | none |
| 2.1 | oracle/plmon | 5718ddaa | pgTAP `supabase/tests/g3_pilot_events_test.sql` | 67 / 0 / 0 | none |
| 2.2 | oracle/plmon | 5718ddaa | pgTAP `supabase/tests/001_coverage_test.sql` | 1480 / 0 / 0 | none |
| 2.3 | oracle/plmon | 5718ddaa | `bash infra/monitoring/test.sh`, parts 1 and 3 | 30 / 0 / 0 | none |
| 2.4 | oracle/plmon | 5718ddaa | `infra/monitoring/test.sh` part 2 (throwaway Postgres) | **not run** | no Postgres server binaries on this server; 13 of part 2's 16 tests ran nowhere (list under "Notes on plmon") |

## Notes on main

- **The one API failure depends on the time of day.** The test starts its event one hour from now. "Events
  tonight" ends at 05:00 Nairobi time (`ranking.tonight_end`,
  `supabase/migrations/20261201120200_b25_03_feeds.sql:292`). Checked in the database during the run:

  ```
          nairobi_now         |        event_start         |    tonight_ends
   2026-12-04 04:10:02.546876 | 2026-12-04 05:10:02.546876 | 2026-12-04 05:00:00
  ```

  Row 0.3c moved only that cut-off and the whole file passed, so the cut-off is the cause. The test was not run
  unchanged outside the 04:00 to 05:00 window. By the SQL it should pass then.
  The line to fix later is `apps/api/test/contract/wiring.test.ts:91`. Nothing was changed here.
- Gate 1's three `linkouts.test.ts` failures did not happen: every `linkouts` test passed.
- The `shell-walk.test.tsx` theme check is not part of any command above, so it did not run.

## Notes on pltrend

- All named paths exist at fb3d5a0c; none moved. The branch tip is still fb3d5a0c.
- The ranking database scripts read `RANKING_DB_URL` and refuse any name outside `tonightly_b25*`
  (`packages/ranking/scripts/db.ts`). So row 1.6 ran on a new database of this gate's own,
  `tonightly_b25_pdbgate3`, not a `pdbgate3_*` name.
- The branch forked from main at 78d1ac25, so it does not hold main's latest commit (7cc048bb, pbp17). These
  results are for the branch alone, not for the branch merged with main.

## Notes on plmon

- The branch tip is still 5718ddaa. It forked from main at b31b48f3, so it lacks everything that landed after
  that. These results are for the branch alone.
- Monitoring script: the settings file was forced to `/nonexistent` by the script itself, `docker` and `curl`
  were stand-ins in the alert tests, and part 3 built and dropped its own `tonightly_plmonmon<pid>` databases.
  The script fixes that name, so it could not be a `pdbgate3_*` name. None is left.
- The script's last line says "30 passed, 0 failed" and does not mention that part 2 did not run.
- Part 2 holds 16 tests. 13 of them ran nowhere in this gate. Part 3 holds 7 tests, all success paths, so it
  does not cover them. Nothing in this gate shows that the backup drill fails when it should. The 13 tests:
  1. the drill passes while a writer inserts into staging (same snapshot)
  2. the ranking and pseudo schemas are counted
  3. the drill dump is deleted
  4. a failed `pg_dump` leaves no file
  5. nightly pruning keeps 3
  6. nightly backup does not touch the deploy.sh folder
  7. a backup cut to 85% FAILS
  8. the health check flags that cut backup
  9. a table missing from the restore FAILS
  10. a `pg_restore` error outside the allow-list FAILS
  11. a foreign key into a missing table FAILS
  12. an unreachable staging database is logged NOTRUN
  13. the health check shows WARN after a NOTRUN
- I checked this list against `infra/monitoring/test.sh` at 5718ddaa. It matches the script. The other 3 part 2
  tests are the one-account PASS cases, which have success-path counterparts in part 3.
- Run part 2 where Postgres server binaries exist (set `PGBIN`) before anyone relies on the drill detecting a
  bad backup.

## Migration numbers

main's newest migration (origin/main 7cc048bb, 52 files):

```
$ git ls-tree -r --name-only origin/main supabase/migrations/   (last three)
supabase/migrations/20261206121000_pex_02_dayparts.sql
supabase/migrations/20261206121100_lo_01_linkout_counts.sql
supabase/migrations/20261206121200_g3_01_pilot_events.sql
```

```
$ git diff --name-only --diff-filter=AR origin/main...fb3d5a0c -- supabase/migrations
supabase/migrations/20261205160000_pltrend_01_trending_now.sql
supabase/migrations/20261206160000_pltrend_02_trending_schedule.sql
supabase/migrations/20261206160100_pltrend_03_inputs_people_rsvp.sql

$ git diff --name-only --diff-filter=AR origin/main...5718ddaa -- supabase/migrations
supabase/migrations/20261207100000_b46_04_buzz_tracking_plan.sql
```

| branch | version added | after main's newest (20261206121200)? | used by main? | used by the other branch? |
|---|---|---|---|---|
| pltrend | 20261205160000 | **No, sorts before it** | no | no |
| pltrend | 20261206160000 | yes | no | no |
| pltrend | 20261206160100 | yes | no | no |
| plmon | 20261207100000 | yes | no | no |

- **For the merge seat:** `20261205160000_pltrend_01` is older than migrations main already has. A fresh build
  applies it in name order and passed. Applying it to a database that already holds main's newer migrations was
  **not tested**.
- If plmon (20261207100000) merges before pltrend, all three pltrend numbers will sort before main's newest.
- Only these two branches were compared with main. Other open branches were not checked.

## Left out (not asked for by this gate)

- apps/admin `test/collections/*.db.test.ts`: they have their own config, so `--project db` does not run them.
- Other database tests with their own config or runner: API module folders (for example whatsapp), the rest of
  packages/ranking and its `sql-tests` (including pltrend's three new SQL files), warehouse, vendor-import.
- Tests from the landed parts that are not database tests of the five commands: browser (Playwright) tests from
  pguest and pladmin, mobile and web tests from plnight2, agents tests from pbp17, ingest Python tests from plb43,
  notify tests outside `test/db`.
- No CI, no `gh workflow`.

## Set-up notes

- `pnpm turbo` was not used. Packages were built with
  `pnpm --filter "@tonightly/api^..." --filter "@tonightly/admin^..." --filter "@tonightly/notify^..." build`.
- `pnpm-lock.yaml` is the same at all three SHAs, so there was no reinstall between them.
- **One slip:** `pnpm exec supabase test db --help`, run to read the options, first ran a full `pnpm install` in
  this folder outside the `heavy` gate. It ended with the known `ERR_PNPM_IGNORED_BUILDS` and changed no tracked
  file. Every test, build and database build after that went through `heavy`.
- pgTAP used `node_modules/.bin/supabase test db --db-url <own database>`. A probe first confirmed that it
  connects to the named database and not to `postgres`. The CLI (3.4.0) warns that `--db-url` is deprecated in
  favour of `--remote=<url>`.
- All of this gate's databases are dropped. `pg_database` query after the drop, for `%pdbgate3%` and
  `tonightly_plmonmon%`: `(0 rows)`.

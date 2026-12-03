Status: finished

# pdbgate1-tests: server database test gate

Model: sonnet. Effort: high.

Folder: ~/Work/state/wt/pdbgate1-tests-a1, branch oracle/pdbgate1-tests-a1 (report only).

## Summary

- The only test failures are 3 tests in `apps/api/test/contract/linkouts.test.ts`. They fail on plain main (2064bc0c) and on plg3d (da621116) with the same numbers.
- Every other test run passed.
- Five branches each add a migration numbered `20261205140000`. Renumber before merging (see below).
- Not run: item 2 (merged), item 3 on its new tip (skipped by the orchestrator).

## Founder said

(nothing yet)

## Orchestrator added (mid-run)

- "add item 9 to your run: oracle/plg3v2-rev1-mac at 24815c6d (review-clean): the 4 apps/api DB tests for plg3v2; add its row to the result table."
- "SKIP item 3 (merge-pladmin-mac d3df9f89): pladmin has a newer tip coming; write 'skipped: newer tip pending' in its row."

## Results

| branch | SHA | command | passed / failed / skipped | first failure lines |
|---|---|---|---|---|
| oracle/plnight2-chk1-mac | 1232d05c | test-db.sh (database build) | 43 migrations applied | - |
| oracle/plnight2-chk1-mac | 1232d05c | notify `vitest --config vitest.db.config.ts test/db/delivery.test.ts` (NOTIFY_DB=1) | 32 / 0 / 0 | - |
| oracle/plnight2-chk1-mac | 1232d05c | apps/api `vitest run` night-homesafe, wiring2, privacy/no-leak, parties/privacy | 35 / 0 / 0 (4 files) | - |
| oracle/g2schema-mac | 6bb9afc3 | (not run) | skipped: merged | - |
| oracle/merge-pladmin-mac | d3df9f89 | apps/admin `vitest run --project db` | skipped: newer tip pending (see Notes: an earlier run exists) | - |
| oracle/pex24 | 090c7e8a | test-db.sh (database build) | 49 migrations applied | - |
| oracle/pex24 | 090c7e8a | `supabase test db --db-url <pdbgate1_t4a> supabase/tests/pex_dayparts_test.sql` | 102 / 0 / 0 | - |
| oracle/pex24 | 090c7e8a | apps/admin `vitest run --project db` | 99 / 0 / 0 (4 files) | - |
| oracle/pex24 | 090c7e8a | notify `vitest --config vitest.db.config.ts` (all test/db) | 70 / 0 / 0 (5 files) | - |
| oracle/pllomount (the newer tip, as asked) | e1f90ecd | test-db.sh (database build) | 49 migrations applied | - |
| oracle/pllomount | e1f90ecd | apps/api `vitest run test/contract/linkouts-db.test.ts` | 9 / 0 / 0 | - |
| oracle/pllomount | e1f90ecd | `supabase test db --db-url <pdbgate1_t4b> supabase/tests/001_coverage_test.sql` | 1480 / 0 / 0 | - |
| oracle/pllomount | e1f90ecd | apps/admin `vitest run --project db` (rebuilt database) | 99 / 0 / 0 (4 files) | - |
| oracle/pllomount | e1f90ecd | notify `vitest --config vitest.db.config.ts` (all test/db) | 70 / 0 / 0 (5 files) | - |
| pllomount + b44v migrations | e1f90ecd + 110fa2fe | test-db.sh on a throwaway folder with both sets | 51 migrations applied (not a sign it is safe, see below) | - |
| oracle/plmon (origin/main bbbc46b5 has no infra/monitoring/) | 0039613c | `bash infra/monitoring/test.sh` on Linux | 30 / 0 / 0 (part 2 not applicable: no local Postgres binaries, part 3 ran it on the Supabase image) | - |
| oracle/plg3d-rev1-mac | da621116 | test-db.sh (database build) | 48 migrations applied | - |
| oracle/plg3d-rev1-mac | da621116 | `supabase test db --db-url <pdbgate1_t6>` (whole suite) | 2667 / 0 / 0 (23 files) | - |
| oracle/plg3d-rev1-mac | da621116 | apps/api `vitest run` (all, rebuilt database) | **329 / 3 / 0** (29 files, 1 failed) | `test/contract/linkouts.test.ts`: "4 different people on one IP, each with their own id, count 4" expected 7 to be 6 (line 205); "people who can't be made up are not capped" expected 21 to be 30 (line 233); "25 `v` people on one IP..." expected 21 to be 25 (line 261) |
| oracle/plg3d-rev1-mac | da621116 | rerun alone: `vitest run test/contract/linkouts.test.ts` | **22 / 3 / 0** | same three, same numbers: not a load flake |
| oracle/plg3d-rev1-mac | da621116 | apps/api `vitest run --config src/modules/ask/vitest.config.ts` (own database; the pick imports Ask code) | 48 / 0 / 0 (3 files) | - |
| oracle/plg3p1-rev1-mac | a26e0491 | test-db.sh (database build) | 49 migrations applied | - |
| oracle/plg3p1-rev1-mac | a26e0491 | `supabase test db --db-url <pdbgate1_t7>` (whole suite, includes g3_pilot_events_test.sql) | 2734 / 0 / 0 (24 files) | - |
| origin/main (newest) | 2064bc0c | test-db.sh (database build) | 49 migrations applied | - |
| origin/main (newest) | 2064bc0c | apps/api `vitest run test/contract/linkouts.test.ts` (same command as the two files below) | **22 / 3 / 0** | "4 different people on one IP, each with their own id, count 4" expected 7 to be 6 (line 205); "people who can't be made up are not capped" expected 21 to be 30 (line 233); "25 `v` people on one IP..." expected 21 to be 25 (line 261) |
| origin/main (newest) | 2064bc0c | apps/api approvals: `test/contract/approvals-standing.test.ts` and `test/contract/places-approvals-system.test.ts` | 21 / 0 / 0 (2 files): the Mac expiry failure does **not** happen here | - |
| oracle/plg3v2-rev1-mac | 24815c6d | test-db.sh (database build) | 48 migrations applied | - |
| oracle/plg3v2-rev1-mac | 24815c6d | apps/api `vitest run` plans-card, plans-lifecycle, privacy/no-leak, route-table | 43 / 0 / 0 (4 files) | - |

## Migration number clash: CONFIRMED

Checked after `git fetch origin`, with `git ls-tree -r --name-only <ref> supabase/migrations/` (the lines from `20261205` on):

origin/oracle/pllomount (e1f90ecd):

```
supabase/migrations/20261205120000_g4_01_self_booking.sql
supabase/migrations/20261205130000_plfeeds_event_collections.sql
supabase/migrations/20261205140000_lo_01_linkout_counts.sql
```

origin/oracle/b44v (110fa2fe):

```
supabase/migrations/20261205120000_g4_01_self_booking.sql
supabase/migrations/20261205130000_plfeeds_event_collections.sql
supabase/migrations/20261205140000_b44v_01_venue_routes.sql
supabase/migrations/20261205140100_b44v_02_photo_bucket.sql
```

origin/main (bbbc46b5):

```
supabase/migrations/20261205120000_g4_01_self_booking.sql
supabase/migrations/20261205130000_plfeeds_event_collections.sql
supabase/migrations/20261205150000_g2_04_review_fixes.sql
```

- Both branches use version `20261205140000`. origin/main holds neither file.
- Both sets applied together on one fresh database with the test-db.sh loop (51 migrations, no error). The loop runs files by name and does not look at version numbers.
- Supabase would not be fine with it: `supabase_migrations.schema_migrations` has `PRIMARY KEY (version)` (read from the local server), so two files with one number cannot both be recorded. I did not run `supabase db push` or `migration up` to show the failure.
- main now also holds `20261205150000_g2_04_review_fixes.sql`, which is later than the clashing number. A database already migrated from main would see `20261205140000` as out of order (not tested here).
- main moved to 2064bc0c during the run; it still holds none of the files with this number.

### Wider than asked: five branches use `20261205140000`

Found with `git log --all` and confirmed with `git ls-tree` on each branch tip. origin/main holds none of them.

| file | branch |
|---|---|
| `20261205140000_lo_01_linkout_counts.sql` | oracle/pllomount |
| `20261205140000_b44v_01_venue_routes.sql` | oracle/b44v |
| `20261205140000_g3_01_pilot_events.sql` | oracle/plg3p1-rev1-mac |
| `20261205140000_plsblock_01_comment_blocks.sql` | oracle/plsblock |
| `20261205140000_b29_booking_agent.sql` | oracle/p10b29-part3-mac |

At most one of the five can keep the number. Giving each a new number after `20261205150000` is the safe choice.

## Notes

- Item 3 (merge-pladmin-mac): the orchestrator said to skip it after it had already run. That earlier run at d3df9f89 was: build 48 migrations; admin database tests 99 passed, 0 failed, 0 skipped. It says nothing about the newer tip.
- Item 8, linkouts: the 3 failures on plain main are the ones the Mac saw by count, and the same three appear on plg3d (da621116). So plg3d did not add them. I did not look for the cause.
- Item 8, approvals: the item does not name the file. A search of apps/api tests for an approval's expiry finds only these two files, so I ran both. A possible reason for the Mac failure (not checked): `places-approvals-system.test.ts` line 64 compares the database's expiry time with the test process's clock, which can drift apart under Docker on a Mac.
- plg3d: module test configs left out: `seen`, `takes`, `whatsapp`, `whatsapp/test-offline` (not bookings or group-loop code). `ask` was run.
- plg3v2: the item says "the 4 apps/api DB tests". I took the four files named in `.handover/plg3v2-rev1.md` on that branch. The builder saw 43 of 43 on a stand-in database; the server gives the same.
- pgTAP used `supabase test db --db-url`. A read-only probe first confirmed the runner connects to my database, not `postgres`.
- `pnpm install` ends with `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp build scripts not run). I changed nothing for it; the tests ran.
- Notify tests refuse any database name outside `tonightly_b24*`, so they ran on my own `tonightly_b24_pdbgate1` (did not exist before), not a `pdbgate1_` name. It is dropped at the end.
- First API run on target 1 did not load (package `@tonightly/huddle-engine` not built in a fresh folder). Built the API's workspace packages and reran: the rows above are the rerun. Set-up cause, not a test failure.

## Clean-up

Dropped the eleven databases this run created: `pdbgate1_t1`, `_t3`, `_t4a`, `_t4b`, `_clash`, `_t6`, `_t6ask`, `_t7`, `_t8`, `_t9` and `tonightly_b24_pdbgate1`. Afterwards `select datname from pg_database where datname ~ 'pdbgate1|plmonmon|tonightly_b24'` returned no rows.

No product code or tests changed. Nothing pushed.

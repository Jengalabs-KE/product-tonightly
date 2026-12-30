# pxgrant1-fix1: repair of round 1

Status: finished
Model and effort: opus, medium.
Base: `9f8000e95` (pxgrant1), which starts from origin/main `08a821019`. The review is copied in as `.review/pxgrant1-r1.md`.
Nothing was run on a shared or live database. Nothing new for public, anon or authenticated.

## What changed

| Finding | What was done | Where |
| --- | --- | --- |
| 1, views for the weekly re-check | Closed. The migration gives the collector three columns of the weekly views (place, week, views) and a read policy of its own, with `drop policy if exists` first. `OPEN` is empty. The two lines that asked that the right is missing are gone; the check that holds it to three columns stays. The sql file and its README line say that the migration does it now. | migration `20261224090500`; `scripts/test/role-rights.test.mjs`; `services/discovery/tests/test_b26lite.py`; `services/discovery/sql/002_top_recheck_views.sql`; `services/discovery/README.md` |
| 2, the pause rule | Closed. It holds every login that is a member of the collector's role. The owner, the service key and the platform's own admin are left out by name, so the console can still lift a pause. Three new checks do it for real. | the migration; `supabase/tests/pxgrant1_role_rights_test.sql`, checks 12 to 14 |
| 3, columns of the sources | Closed. Check 15: exactly name, paused, reliability, schedule, updated_at, url_or_handle. | the same test |
| 4, computed columns | Closed. They are asked for changed rows too. Check 1 now also has to find one, on a made-up table inside the test. | the same test |
| 5, nothing runs the role test | Named, not closed. The repository has no list of what a landing runs: `plan/06` section 5 lists CI jobs, and CI is switched off. So it is a row in `docs/OPEN-ITEMS.md` with the command. | `docs/OPEN-ITEMS.md` |
| 6, what the test cannot see | Closed. A note under "What it cannot see": the console's screens, the map and the site's forms. | `scripts/test/role-rights.test.mjs` |

- One check more than asked: check 16 holds the weekly views to the three columns in the SQL tests too.
- The sql file 002 now holds only words, no statement. The test in test_b26lite.py runs what is in that file, so it now tests the right that the migration gives.
- The two old pxgrant1 rows in `docs/OPEN-ITEMS.md` are out: both are mended.

## Check 14 of the ranking rights test

- The right it found is `private.comment_across_block`, for signed-in people. It was the only name missing.
- Since: `20261224090200_pxblock_01_comment_blocks.sql`, commit c21119746 of 28 December 2026.
- Why it is meant: the read rule of comments on Takes runs as the reader, and asks it whether a block stands between reader and author. It answers yes or no. `supabase/tests/001_coverage_test.sql` already names it.
- So the list was mended, with one name and a comment. The check is green.

## Tests run

| What | Count line |
| --- | --- |
| Database from zero (`supabase db reset`) | 170 migrations, last `20261224090500` |
| Migration on a database of main with made-up rows (3,000 places, 3,015 sources, 3,000 weekly views), three times over | no error; every row of the three tables the same before and after; one trigger, one policy; tables and rights the same as a build from zero (the one differing line is a build time that an older migration writes) |
| All SQL tests, database from zero | `Files=80, Tests=5961` `Result: PASS` |
| services/discovery whole, on that main database with rows, three parts, each on its own copy | `713 passed, 1 failed`; `1227 passed, 1 skipped`; `609 passed` |
| the first part again, without the made-up sources, the made-up places still in | `714 passed` |
| services/discovery whole, on main's database with the migration, before the rows were in | `714 passed`; `1227 passed, 1 skipped`; `609 passed` = 2550 passed, 0 failed |
| services/discovery whole, on the database from zero | three parts, each ended without a failure; this run printed no count line |
| Role test (`node --test scripts/test/role-rights.test.mjs`) | `tests 4` `pass 4` `fail 0` `skipped 0` |
| Ranking SQL tests | `total 299 checks, 0 failed, 0 files with problems` |
| Cost map (services/agents, 2 files) | `Tests  61 passed (61)` |
| Lint of the two role test scripts | clean |
| Lint of test_b26lite.py | 12 notes, the same number as on main |

- The one failure is made by the made-up rows, not by the change: `test_the_migrations_leave_the_rows_the_ops_check_reads` asks that the sources are exactly those the migrations make, and 3,000 more were in. Without them it passes.
- The skipped test is for Postgres only and has a half for the local file store.
- Not run: API, web, phone, notify and warehouse tests, and types. None of their code changed.

The new checks go red when they should (each tried on a throwaway copy):

| Changed | Red checks |
| --- | --- |
| nothing | none |
| one more column of the sources given | 15 |
| one more column of the weekly views given; the views right taken away | 16; 16 |
| the pause rule by role name only, as before | 12, 13 |
| the pause rule without the exception for the service key | 11, 14 |
| a computed column on a table the collector may only change, with a function nobody was given | 2 |

## Done when

- Findings 1 to 6 closed or named: yes. 1, 2, 3, 4 and 6 closed, 5 named in a row.
- Check 14 settled: yes, the right is meant and the list is mended.
- Counts here: yes.
- Pushed, and no test runs any more: yes. The local database and its container are stopped and removed.

## Known limits

- The pause rule names the logins it leaves out. A new staff login that is a member of the collector's role would be held until it is named there.
- A role with every right on the whole server counts as a member of every role. The platform's own admin is the only one today and is named.
- The two comments in services/discovery that point to `sql/002` (`toprecheck.py`, README line 33) were left: that file now points to the migration.
- `STATUS.md` was not changed: it is not one of this piece's files.
- The branch's name was given by the session and has a word that repo rule 8 forbids. Rename it when it lands.

## Left

- The row for finding 5. Then the last check, 2 of 2.

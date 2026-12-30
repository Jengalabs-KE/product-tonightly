# pxgrant1, review round 1 of 2: the event collector's role may run what its code runs

Reviewed commit: `9f8000e95`, against `origin/main` `08a821019` (looked up again at the end: neither has moved, and the branch starts from it).
Blockers: 0
Majors: 1 (main has it too; the author found it and wrote it down)
Minors: 5
Tests: pass
Verdict: may it land: **no, not yet**, for one reason only: a right that the collector's own code asks for is still missing, and the brief calls that a major. The fix is four lines and is tried (finding 1).

I did not write this work. Report only: nothing was fixed. "Tried" means a throwaway database or a trial change with made-up rows; none is committed. The repository is public, so triggers are in general words.

**One thing for whoever lands it.** The three new rights are right, needed and small. Without them the collector can not write one place. Finding 1 is not made by this work and does no harm: the job says "views not readable" and goes on. If that is read as a known open row and not as a major, nothing else stands in the way of landing today.

## Findings

1. **[major by the brief's words, main too] The weekly re-check of the most-viewed places still may not read the views.** `services/discovery/src/discovery/toprecheck.py` (`most_viewed_places`); `scripts/test/role-rights.test.mjs`, the list `OPEN`.
   - Trigger: the weekly re-check runs on a real database. It looks at no place.
   - Why it was left: a test in `services/discovery/tests/test_b26lite.py:470` first checks that the right is missing, and that file was not the author's to change.
   - Smallest fix, tried: put the two statements of `services/discovery/sql/002_top_recheck_views.sql` into this migration, with `drop policy if exists` before the policy; take lines 469-470 out of that test; empty `OPEN`. It is three columns (place, week, views), nothing about who looked, and the same test holds it to those three.
   - Tried, result: `test_b26lite.py` 42 passed; the role test 4 of 4; the other SQL tests stay green. With `OPEN` left as it is, the role test goes red and asks for the line to go, as it should.

2. **[minor] The pause rule knows the collector only by its exact role name.** `supabase/migrations/20261224090500_pxgrant1_01_role_rights.sql:28`. New with this work.
   - Trigger: somebody later gives the job a login of its own that is a member of the role, the way the warehouse job is planned. Until that login changes to the role, the rule does not see it.
   - Tried: such a login could pause another source and lift a pause. No such login exists, and the job's code always changes to the role, so nothing is open today.
   - Smallest fix, tried: in the rule, `pg_has_role(current_user, 'tonightly_discovery', 'MEMBER') and current_user not in ('postgres', 'service_role', 'supabase_admin')` in place of the name. The member login is then held, its own pause works, and the service key can still lift it. Or write down that the role itself gets the login, never a member.

3. **[minor] No test notices when the collector gets more on the sources than it should.** `supabase/tests/pxgrant1_role_rights_test.sql`. Main too.
   - Tried: with every column of `public.sources` given to the collector, the new test and eight older ones stay green. (A new right for a signed-in person is noticed, by `001_coverage_test.sql`.)
   - Smallest fix, the question tried, the check not written: one check that the columns it may change are exactly `name, paused, reliability, schedule, updated_at, url_or_handle`.

4. **[minor] A computed column is looked at for new rows only, not for changed ones.** `supabase/tests/pxgrant1_role_rights_test.sql:51-53`. New with this work.
   - Trigger: a later step adds a computed column that uses one of our functions, on a table a role may change but not add to. There is none today.
   - Tried: the test stays green. Smallest fix, tried: ask for changed rows too when the column is computed (`attgenerated <> ''`). It is then red for this case and green for the rest.

5. **[minor] Nothing runs the code-reading test by itself.** `scripts/test/role-rights.test.mjs`. The author says so. The SQL half runs with all SQL tests and would have caught the fault that started this. The other half (a right the code asks for and nobody gave) is caught only when somebody starts it by hand.
   - Smallest fix, not tried: name it in the list of what a landing runs.

6. **[minor] The list of roles leaves some reads out.** `scripts/test/role-rights.test.mjs`, `JOBS`. The console's screens read 54 tables and views as the signed-in member of staff; the map and the site's forms go to the database as a visitor. The code reader does not look at them, and the hand-over does not name them.
   - Tried: staff may read all 54 (by table, not by column). The map and the forms are held by `001_coverage_test.sql` and `007_site_forms_test.sql`, both green. So no right is missing there today.
   - Smallest fix, not tried: a line under "What it cannot see", or read `.from("...")` too.

## 1. Each new right

Every right of every role was listed on a database built from main and on one built from the branch, and the two lists compared (about 56,650 lines each). What is new is this and nothing else:

| Role | Right | Needed by | What it can do now | Smallest? |
| --- | --- | --- | --- | --- |
| collector | run `private.is_kept_out` | two trigger rules on places | write places again, with the rights it has had all along; the function gives yes or no about a word | yes |
| collector | run `private.place_field_columns` | the rule that keeps a removed place, and a removed event, as it was | its change to a removed one is ignored, no longer an error; the function gives a fixed list | yes |
| service key | run `private.place_field_columns` | the same rule, for the API | the same | it also comes to it through the collector's role, of which it is a member; to say it outright does no harm and is clearer |
| collector | change `sources.paused` | `discovery/trends/store.py`, `pause_source` | pause its own trends source, and nothing else | yes, but see finding 2 |

- Nothing new for public, anon or authenticated. The new trigger function can be run by its owner only.
- Tried on the last one: another source, lifting a pause: refused. Of the functions the collector may run, only one writes to the sources, and it does not touch the pause.
- A pause also hides what only that source names. The collector could hide a place or an event before, so that is not more than it had.
- Tried with the collector's own code: on main `pause_source` is refused, and the next statement on that connection fails too, so by reading the alert written after it was lost as well. On the branch it pauses, and the next statement works.

## 2. Is the list of roles whole

- Roles made by our migrations: the collector and the warehouse. Both are in the list, with the service key, the signed-in person, the visitor and the owner. The scrapers use the collector's connection, which always changes to its role. `services/scrapers/venue-events` has tests only, as the author says.
- A second look that does not use the author's test: every SQL text in the code that can be read whole was planned by the database under its own role, which checks each table, column and function.

| Role | Planned, allowed | Refused | Could not be planned |
| --- | --- | --- | --- |
| collector | 328 | 1 (finding 1) | 40 |
| service key | 1,516 | 0 | 87 |
| signed-in person | 47 | 0 | 7 |
| visitor | 6, and 15 of those shared with a signed-in person | 0 | 3 |

- The last column is SQL put together while the code runs, and ordinary sentences. For the 40 of the collector I took the tables out by hand and asked the database for each: 33 rights on tables and the listing status of places and events, none missing. The rest are tables of the local file store only, or plain sentences.
- Functions that run in the caller's name and name a table that the caller may not reach: none. Views that read with the caller's own rights: none.

## 3. The migration

| What | Result |
| --- | --- |
| Empty database, from zero | 170 steps, last `20261224090500` |
| Database of main with 3,000 made-up places and sources, one of them paused | runs; not one row of either table changed |
| Run three times | no error, one trigger, and the same rights as a build from zero |
| Number | after main's last (`20261224090400`); no other branch has this number or a later one |
| Locks | a short full lock on `public.sources` only, a small table. None on places or events |
| Order | the rule is made before the right is given, so there is no moment without it on the first run |

## 4. The new test

Red without the migration: 5 of the 11 SQL checks, and 2 of the 4 tests of the code reader.

One right taken away at a time, SQL test:

| Taken away or changed | Red checks |
| --- | --- |
| nothing | none |
| `is_kept_out` from the collector | 2, 5, 6, 7 |
| `place_field_columns` from the collector | 2, 7 |
| `place_field_columns` from the service key only | none, and rightly: it still has it through the collector's role, and check 7 does it for real |
| the same from both | 2, 7 |
| `is_kept_out` from the service key only; from both | none, for the same reason; 2, 5, 6, 7 |
| `is_kept_out` from the visitor; from the signed-in person | 2; 2 |
| the column `paused` | 9 |
| the pause rule gone; switched off | 8, 10; 8, 10 |
| the rule lets a pause be lifted; lets any source be paused | 10; 8 |
| `is_category`; the schema `ranking`; `ranking.norm` | 2, 5, 6, 7; 2; 2 |
| the collector's read rule on sources; on places | 4, 8, 9, 10; 4, 5, 6, 7 |
| writing places; the column `last_seen` | 5, 6, 7; 6 |
| a new trigger rule, or a new check, with a function nobody was given | 2; 2 |
| a new trigger that reads a closed table in the writer's name | 3 |
| a new computed column, changed rows only | **none**: finding 4 |
| all of the sources, or the opt-out column alone, given to the collector | **none**: finding 3 |
| `place_field_columns` given to everybody | none here; `001_coverage_test.sql` goes red when a signed-in person gets it |

Code reader, 14 rights taken away at once: it names all 12 that its roles' code uses, for all four roles. The other two (deleting from `discovery_queue`, one column of `field_reports`) no code uses.

## 5. Tests

| What | Count line |
| --- | --- |
| All SQL tests, database from zero | `Files=80, Tests=5956` `Result: PASS` |
| services/discovery whole | `2550 passed, 1 skipped` (whole, on four copies at once, the same each time) |
| services/discovery whole, on main's database, in four parts | `2 failed, 493 passed, 16 errors`; `1 failed, 391 passed, 1 skipped, 27 errors`; `413 passed`; `1179 passed, 28 errors`: together 3 failed, 71 errors, all from `is_kept_out` |
| scripts/test/role-rights.test.mjs | `tests 4` `pass 4` `fail 0` `skipped 0` |
| Cost map (services/agents, 2 files) | `Tests 61 passed (61)` |
| Notify SQL tests | `total 27 checks, 0 failed` |
| Ranking SQL tests | `total 299 checks, 1 failed` |
| The same on main | `total 299 checks, 1 failed`: the same check 14, an old list |
| Lint of the two new scripts | clean |

- The skipped test is the local-file half of a test for Postgres only.
- The red ranking check is on main too and has its row in docs/OPEN-ITEMS.md already.
- With the trial fix of finding 1, on a side database: 79 of 80 SQL files green. The other, `pxterms_terms_records_test.sql`, reads the migration tool's own table, which a side database does not have. It stops there on main's side database too.
- The author's counts are the same as mine.

Not checked:
- A real or shared database, and how its own roles are set up. All of this is on the local stack.
- The API, web and phone tests: no code of theirs changed. No right of theirs was taken away.
- Which columns the console's screens name, and the service key's 87 texts that could not be planned, one by one.
- Types: no typed file changed.
- The word in the branch's name that repo rule 8 forbids: the author names it. Rename it when it lands.

## Ready rows for docs/OPEN-ITEMS.md

If finding 1 is mended, take out the row "pxgrant1, views for the weekly re-check". If not, it stays as it is.

| Source | Where | What | How bad |
| --- | --- | --- | --- |
| pxgrant1 round 1, #2 | `.review/pxgrant1-r1.md`; supabase/migrations/20261224090500_pxgrant1_01_role_rights.sql | Before the event collector gets a login of its own: the pause rule knows only the role's exact name, not a login that is a member of it. Fix, tried: ask for membership and leave the owner and the service key out, or give the role itself the login. | before that login |
| pxgrant1 round 1, #3 | `.review/pxgrant1-r1.md`; supabase/tests/pxgrant1_role_rights_test.sql | No test notices when the collector is given more columns of `public.sources` than its six. Fix: one check with the list. | minor |
| pxgrant1 round 1, #4 | `.review/pxgrant1-r1.md`; supabase/tests/pxgrant1_role_rights_test.sql | The rights test looks at a computed column for new rows only, not for changed ones. There is none today. Fix, tried: ask for changed rows too when the column is computed. | low |
| pxgrant1 round 1, #5 | `.review/pxgrant1-r1.md`; scripts/test/role-rights.test.mjs | Nothing runs this test by itself. Fix: name it in what a landing runs. | minor |
| pxgrant1 round 1, #6 | `.review/pxgrant1-r1.md`; scripts/test/role-rights.test.mjs (`JOBS`) | The test does not read what the console's screens, the map and the site's forms ask of the database. All have their rights today. Fix: say so in the file, or read those calls too. | low |

# pxgrant1, review round 2 of 2, the last: the repair of round 1

Reviewed commit: `34699ce5c`, against `origin/main` and against `9f8000e95`.
Main is at `c54ae9121` now, one commit after the branch's start (`08a821019`). That commit changes no SQL, no service and no role test, and the two merge without a conflict. Looked up again at the end: neither has moved.
Blockers: 0
Majors: 0
Minors: 3 (one is on main too)
Tests: pass
Verdict: may it land: **yes**.

I did not write this work. Report only: nothing was fixed. "Tried" means a throwaway local database with made-up rows; none is committed. The repository is public, so triggers are in general words.

## Findings

1. **[minor, main too] No test notices a wider kind of right for the collector than a column to change or to read.** `supabase/tests/pxgrant1_role_rights_test.sql:198-208` (checks 15 and 16).
   - Trigger: a later migration lets the collector delete from the sources, or delete from the weekly views, or read another weekly table. All 80 SQL files stay green.
   - Tried: yes, each on its own copy with all SQL tests. With the right to delete a source, the pause rule could be passed by: take the row away and add it again.
   - None of these rights exists today, on main or here. Finding 3 of round 1 asked for the columns only, and that is closed. So this is a wish for more, not a hole in the repair.
   - Smallest fix, tried: one check more, that the collector may only read, add and change on `public.sources`, and only read on `public.mart_place_momentum`. It is true today and goes false in both trials that touch those tables. It does not look at other tables; that would need the whole list.

2. **[minor, new] While the migration waits for the weekly views, nobody can read the sources.** `supabase/migrations/20261224090500_pxgrant1_01_role_rights.sql:28` and `:41`.
   - Trigger: the migration runs in one piece while the warehouse job is writing its weekly tables. Part 3 has already locked the sources when part 4 starts to wait.
   - Tried: a writer held the views for 6 seconds; the migration waited 5.1 seconds, and a plain read of the sources 4.1 seconds. Alone, the migration takes 0.09 seconds.
   - Smallest fix, tried: put part 4 before part 3. The migration still waits, the read of the sources takes 0.08 seconds. Or do not land it while the warehouse job runs. No row is at risk either way.

3. **[minor, new] Lines without use are left in a test.** `services/discovery/tests/test_b26lite.py:468-473`.
   - The test changes to the role and straight back, then runs the statements of `sql/002`, which has none any more. It still tests the right thing: on main's database it is red.
   - Smallest fix, not tried: take those lines and the reading of the file out.

## 1. Findings 1 to 6 of round 1, by their triggers

| Finding | Tried | Closed |
| --- | --- | --- |
| 1, weekly views | With the job's own code, on a real connection, 2,000 made-up places: 300 come back. On main: not readable. The rest of the job (page memory, re-check rows, queue) is tested under the same role and is green | yes |
| 2, pause rule and a member login | A login that is a member, directly or through another role, with and without changing to the role: held each time | yes |
| 3, columns of the sources | One column more, two different ones, and all of them: check 15 is red each time | yes |
| 4, computed column on a changed row | A computed column with a function nobody was given, on a table the collector may only change: check 2 is red | yes |
| 5, nothing runs the role test | A row in docs/OPEN-ITEMS.md with the command. The row is right | named |
| 6, what the test cannot see | The note is there and is right | yes |

Check 14 of the ranking rights test: the added name is right. The read rule of comments asks that function in the reader's name, and `001_coverage_test.sql` has the same name in its list.

## 2. Every right of every role

About 25,000 lines from each of two databases, one built from main and one from the branch: tables, columns, functions, schemas, read rules, memberships, defaults for new tables, triggers. The difference is this and nothing else:

| Role | New | Needed by | Smallest |
| --- | --- | --- | --- |
| collector | run `private.is_kept_out` | two trigger rules on places | yes, yes or no about a word |
| collector | run `private.place_field_columns` | the rule that keeps a removed place as it was | yes, a fixed list |
| service key | run `private.place_field_columns` | the same rule, for the API | yes |
| collector | change `sources.paused` | the trends job's pause | yes, with the pause rule |
| collector | read `place_id`, `week`, `views` of the weekly views, and a read rule for this role only | the weekly re-check | yes |

- Nothing new for public, anon or authenticated. The new trigger function can be run by its owner only.
- No right was taken away from anybody.
- A right that the code asks for and that is still missing: none found. The list `OPEN` is empty and the role test is green.

## 3. The most-viewed right

- Of the 17 columns the collector can read three: place, week, views. The other 14, and `select *`, are refused. So are adding, changing and deleting.
- The table holds sums per place and week. It has no column about a person.
- The raw events, saves, visits and the cost table are refused.

## 4. The pause rule

| Who | Pause another source | Pause the trends source | Lift a pause |
| --- | --- | --- | --- |
| the collector's role | refused | works | refused |
| a member login; a member of a member; a member that passes row rules | refused | works | refused |
| a member that does not inherit | refused | refused, it has no right until it changes to the role | refused |
| the service key | works | works | works |
| the owner | works | works | works |
| the platform's admin | not tried | not tried | works |
| signed-in person, visitor, warehouse | refused | refused | refused |

- Other ways round, tried and refused: "add or change on conflict", "merge", giving another source the trends key, the opt-out column, deleting, switching the rule off.
- The console's own function, called with the service key as the founder: it lifts a pause that the job had set. It runs as the owner, so it is the owner's name in the rule that lets it through, not the service key's as the comment in the migration says. Both are named, so it works.
- Changing a name or a schedule, or writing the same value again, is not held.

## 5. The migration

| What | Result |
| --- | --- |
| Empty database, from zero | 170 steps, last `20261224090500` |
| Main's database with 2,000 made-up places, 2,016 sources (some paused), 2,000 weekly rows | runs three times over, no error |
| Rows after three runs | not one changed in the three tables, no history row added |
| After three runs | one trigger, one read rule, and the same rights as a build from zero |
| Number | after main's last (`20261224090400`); no other branch has it or a later one, but for the first pxgrant1 branch, which is this same piece |
| Locks | a full lock on `sources` and on `mart_place_momentum`, both small, 0.09 seconds. None on places or events. See finding 2 |

## 6. Tests

| What | Count line |
| --- | --- |
| All SQL tests, database from zero, three parts, each on its own copy | `Files=27, Tests=3185` `Result: PASS`; `Files=27, Tests=1481` `Result: PASS`; `Files=26, Tests=1295` `Result: PASS` = 80 files, 5961 |
| Role test | `tests 4` `pass 4` `fail 0` `skipped 0` |
| services/discovery whole (48 files), four parts, each on its own copy | `1231 passed`; `444 passed, 1 skipped`; `426 passed`; `449 passed` = 2550 passed, 1 skipped, 0 failed |
| Ranking SQL tests | `total 299 checks, 0 failed, 0 files with problems` |
| Cost map (services/agents, 2 files) | `Test Files  2 passed (2)` `Tests  61 passed (61)` |
| Lint of the two role test scripts | clean |

The counts are the same as the author's.

New tests without their change:

| Without | Red |
| --- | --- |
| the whole migration (main's database) | SQL checks 2, 5, 6, 7, 9, 13, 15, 16; `test_b26lite.py`: 2 failed, 40 passed, one of them the weekly views test |
| part 4 only | role test 2 of 4 red, it names the missing right; SQL check 16 |

One thing changed at a time, SQL test:

| Changed | Red checks |
| --- | --- |
| nothing | none |
| `is_kept_out` taken away | 2, 5, 6, 7 |
| `place_field_columns` taken away | 2, 7 |
| the column `paused` taken away | 9, 13, 15 |
| the pause rule gone; switched off | 8, 10, 12, 13; the same |
| the rule by role name only, as before | 12, 13 |
| the rule without the service key's name | 11, 14 |
| the rule without the owner's name | none here, but at least 10 older SQL files stop |
| the rule without the platform admin's name | none. By hand it can lift a pause |
| the rule asks for "inherits" in place of "is a member" | none, and rightly: who does not inherit has no right to the column |
| the rule lets any source be paused; lets a pause be lifted | 8, 12; 10, 13 |
| one column more of the sources; all of them | 15; 15 |
| the views right taken away; its read rule taken away | 16; 4 |
| one column more of the views; all of them | 16; 16 |
| add or delete on the views, without a rule for it | 4; 4 |
| a computed column, changed rows only | 2 |
| delete on the sources; delete with a rule on the views; read another table with a rule | **none**: finding 1 |

Older tests, none weaker:
- `test_b26lite.py` lost the two lines that asked that the right is missing. They had to go. SQL check 16 and the role test hold the right now.
- `b25_001_rights_test.sql` got one name in an exact list. It is still exact.
- Nothing else in an older test changed.

## Not checked

- A real or shared database, and how its own roles are set up. All of this is on the local stack.
- The API, web, phone, notify and warehouse tests, and types: none of their code changed.
- services/discovery on the database with rows: the author did that. Mine ran on the database from zero.
- The tests on the merged tree: main's one newer commit touches none of these files but docs/OPEN-ITEMS.md.
- The word in the branch's name that repo rule 8 forbids. The author names it. Rename it when it lands.

## Ready rows for docs/OPEN-ITEMS.md

The row "pxgrant1 round 1, #5" that the branch adds stays as it is. If finding 2 is taken care of when it lands, leave its row out.

| Source | Where | What | How bad |
| --- | --- | --- | --- |
| pxgrant1 round 2, #1 | `.review/pxgrant1-r2.md`; supabase/tests/pxgrant1_role_rights_test.sql (checks 15 and 16) | No test notices when the event collector is given a right to delete sources or weekly views, or to read another table. It has none of these today. Fix, tried: one check that it may only read, add and change on `public.sources` and only read on `public.mart_place_momentum`. For other tables it would need the whole list. | minor |
| pxgrant1 round 2, #2 | `.review/pxgrant1-r2.md`; supabase/migrations/20261224090500_pxgrant1_01_role_rights.sql | Do not run this migration while the warehouse job writes its weekly tables: it would wait, and nobody could read the sources meanwhile. Fix, tried: part 4 before part 3. Delete this row once it has run everywhere. | low |
| pxgrant1 round 2, #3 | `.review/pxgrant1-r2.md`; services/discovery/tests/test_b26lite.py (`test_top_recheck_reads_views_from_the_mart_with_the_narrow_grant`) | The test still reads `sql/002` and runs its statements, and there are none any more. Take those lines out with the next change there. | low |

# pxgrant1-rev: check of pxgrant1, round 1 of 2

Status: finished
Model and effort: the model this brief names, effort high. No sub-sessions.
Reviewed: `9f8000e95` against `origin/main` `08a821019`. Nothing was run on a shared or live database.

## Result

- Report: `.review/pxgrant1-r1.md`. Blockers 0, majors 1, minors 5. Tests pass.
- May it land: **no, not yet**, for one reason: the right to read the weekly views is still missing for the event collector, and the brief calls a missing right a major. Main has it too, the author wrote it down, and the job goes on without it. The fix is four lines and is tried.
- If the orchestrator reads that as a known open row, nothing else stands in the way.

## What changed

- `.review/pxgrant1-r1.md` and this file. No code, no migration, no test.
- Ready rows for docs/OPEN-ITEMS.md are at the end of the report. I did not add them.

## Tests run

| What | Count line |
| --- | --- |
| All SQL tests, database from zero | `Files=80, Tests=5956` `Result: PASS` |
| services/discovery whole | `2550 passed, 1 skipped` |
| the same on main's database, four parts | `2 failed, 493 passed, 16 errors`; `1 failed, 391 passed, 1 skipped, 27 errors`; `413 passed`; `1179 passed, 28 errors` |
| scripts/test/role-rights.test.mjs | `tests 4` `pass 4` `fail 0` `skipped 0` |
| the same without the migration | `pass 2` `fail 2` |
| Cost map | `Tests 61 passed (61)` |
| Notify SQL tests | `total 27 checks, 0 failed` |
| Ranking SQL tests, and on main | `total 299 checks, 1 failed`, both the same known check |
| The new SQL test with one change at a time | 27 changes, each listed in the report; what it does not notice is findings 3 and 4 |
| Trial fix of finding 1 | role test `pass 4`; `test_b26lite.py` `42 passed` |

## Done when

- The report is pushed: yes.
- No test runs any more: yes. The local database and its containers are stopped, and the throwaway copies are gone.

## Known limits

- Local stack only. How the roles are set up on a real database was not looked at.
- 87 SQL texts of the service key are put together while the code runs, so the database could not plan them. Listed under "Not checked" in the report.
- My first two tries to split the discovery run did not split it: each of the four copies ran the whole suite. The four counted runs were all green. The four before them printed no count line, so I do not count them.
- This session's branch name was given and has a word that repo rule 8 forbids. Rename it when it lands.

## Left

- Round 2, after finding 1 is mended or read as an open row.

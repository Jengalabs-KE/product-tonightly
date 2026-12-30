# pxgrant1-chk2: check of the repair, round 2 of 2, the last

Status: finished
Model and effort: the model the brief set; effort high. No helpers.
Reviewed: `34699ce5c` against `origin/main` (`c54ae9121`) and `9f8000e95`.
Result: 0 blockers, 0 majors, 3 minors. May it land: **yes**. The report is `.review/pxgrant1-r2.md`.

## What changed

Only two files, both new: `.review/pxgrant1-r2.md` and this one. No code was touched. Nothing was run on a shared or live database.

## Tests run

| What | Count line |
| --- | --- |
| All SQL tests, three parts | `Files=27, Tests=3185` `Result: PASS`; `Files=27, Tests=1481` `Result: PASS`; `Files=26, Tests=1295` `Result: PASS` |
| Role test | `tests 4` `pass 4` `fail 0` `skipped 0` |
| services/discovery whole, four parts | `1231 passed`; `444 passed, 1 skipped`; `426 passed`; `449 passed` |
| Ranking SQL tests | `total 299 checks, 0 failed, 0 files with problems` |
| Cost map | `Tests  61 passed (61)` |
| Lint of the two role test scripts | clean |

Not run: API, web, phone, notify and warehouse tests, and types. None of their code changed.

## Done when

- Findings 1 to 6 by their triggers: yes. Five closed, number 5 named in a row.
- Every right of every role against main: yes. Five new lines, each needed and small. Nothing for public, anon or authenticated.
- The most-viewed right: yes. Place, week and views, nothing else.
- The pause rule with a member login, the service key and the owner: yes, and with the console's own function.
- The migration on an empty database, on one with rows, three times over, its number and its locks: yes.
- All tests asked for: yes, green. New ones red without their change, older ones none weaker.
- The report is pushed: yes, with this commit.
- No test runs any more: yes. The local database and its containers are stopped and removed.

## Known limits

- All on the local stack. A real database's own roles were not looked at.
- `scripts/db-start.sh` does not start on a newer Docker: it reads an empty line before the word "missing" and stops. I made the local network by hand with the same setting. It is on main too and has nothing to do with this piece.

## Left

- Landing it. Best not while the warehouse job runs (finding 2).
- The three ready rows for `docs/OPEN-ITEMS.md` are at the end of the report.

# pxsearch1-chk2

Status: finished

Kind: review, round 2 of 2. Ran as: opus, effort high.
Reviewed: `1b1f1e9c7` against `origin/main` at `73f414ba8`.

## Result

Report: `.review/pxsearch1-r2.md`. Blockers 0, majors 1 (main has it too, in a phone file this work does not touch), minors 3. **May it land: yes**, with the ready rows added. The major needs its own small piece before any site is filled with real places.

The major: on the phone, a list without words gets stuck once the server has left 20 bars and clubs out of it. "Can book" shows 71 of 207. A one-line fix was tried and gives all 207.

## What changed

Only `.review/pxsearch1-r2.md` and this file. No code.

## Tests run

| Tests | Count line |
| --- | --- |
| SQL test of the step | `ok 41`, `not ok 0` |
| Ranking, unit | `Test Files  21 passed (21)`, `Tests  386 passed (386)` |
| Ranking, database | `Test Files  11 passed (11)`, `Tests  143 passed (143)` |
| Ranking, SQL | `total 299 checks, 0 failed, 0 files with problems` |
| The other SQL test that names the function | `ok 66`, `not ok 0` |
| API, three parts | `Tests  99 passed (99)`, `Tests  97 passed (97)`, `Tests  186 passed (186)` |
| Phone, search | `Test Files  7 passed (7)`, `Tests  53 passed (53)` |
| Web, search | `Test Files  4 passed (4)`, `Tests  62 passed (62)` |
| New tests without their change | red: 3 of 3, 7 of 7, 3 of 3, 4 of 4 new; SQL 4 on round 1's step, 39 on main's function |

Beside these: 838 lists walked through the API against a count on the tables, 0 wrong; 274 lists walked for their page edges, 0 wrong.

## Done when

1. The first commit is the same change, and nothing else came with it: yes.
2. Round 1's findings by their own trigger and near forms; the seven filters, alone, in pairs, with a word, no kind, one and both, 6,000 and 20,000 places: yes. 0 wrong as the website asks; the phone's way of asking gives the major.
3. Page edges, a second run, the database's other ways: yes. At 20,000 places three extreme settings were not finished.
4. Rights: yes, nothing found.
5. The step on data, twice, while people search: yes.
6. Speed against main: yes.
7. New tests red without their change, older ones none weaker: yes.
8. Report pushed, no test running: yes.

## Known limits

- Made-up places, one machine. No real phone or browser.
- `main` moved to `c4c1100f9` during the check. Landing meets one conflict, in `STATUS.md`, text only.

## What is left

- Landing, by the orchestrator, with the ready rows of the report.
- A small piece for the phone: major 1 and minor 2 together.

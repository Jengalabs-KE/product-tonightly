# pwfix-chk-c

Status: finished

Model: the one the brief names (left unwritten here, under the rule that nothing in git names it). Effort: high.

One check of two fixes: staff sign-in (`pwfix-signin`, M9) and collections (`pwfix-collections`, M7 and M8).
Report: `.review/pwfix-chk-c.md`. Result: no blockers, no majors, 8 minors. Both are ready to land.

## What changed

Only this file and the report. No code. The merge of both branches with `origin/main` (`43482c62a`) stayed on this machine.

## Tests (merged code)

- Console, unit: `Tests  209 passed (209)`. Collections, unit: `Tests  47 passed (47)`.
- Ranking, unit: `Tests  357 passed (357)`.
- Console, database: `Tests  242 passed (242)`. Collections, database: `Tests  53 passed (53)`.
- Ranking, database: `Tests  138 passed (138)`, with one test-data table skipped on this machine only (old fault on main).
- API, the four files that touch collections and staff actions: `Tests  90 passed (90)`. Web, collections: `Tests  10 passed (10)`.
- Browser: collections flow `5 passed`. Staff flow 9 passed, 3 failed: the test's list of screens is out of date on main.
- Type checks (console, ranking, API) and lint (console, ranking): clean.

## Done when

- Both hand-overs read, both branches merged locally with main, nothing of it pushed: yes.
- Each fix closes its walk majors: yes, M7, M8 and M9, each seen in a browser.
- Breaks nothing: yes. The only failures also happen on plain main.
- Nobody gets in who should not: yes, nobody does. 46,080 mixes compared with main, and five accounts on all 20 screens.
- Tests of changed files and neighbours, database tests, type checks: yes, above.
- One report with blockers, majors and minors counted apart: yes.

## Known limits

- The second-factor step was not walked in a browser, because authenticator codes are off locally.
- Taking an event out of an events collection was checked by unit tests and by reading, not clicked.
- The console ran in development mode, not as a production build.

## What is left

- At landing: `STATUS.md` conflicts between `pwfix-signin` and main. Keep both entries.
- Two old faults on main need their own tasks: the ranking test data does not load, and the staff browser test's list of
  screens is out of date.

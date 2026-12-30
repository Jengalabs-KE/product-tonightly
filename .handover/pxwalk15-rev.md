# pxwalk15-rev: check round 1 of the staff-console minors

Status: finished

Model and effort: opus, high.
Reviewed: `63f87822c` against main `467162255`. Report: `.review/pxwalk15-r1.md`.

## Result

May it land: no. Blockers 0, majors 3, minors 10. All three majors are new sentences that can be untrue:
1. A takedown says "Not saved yet" after a save that worked, when the listing has a merged record.
2. An appeal can show the reason of another decision on the same item.
3. A search says "Nothing found" for a listing that is there, when its whole name with a bracket or comma is typed.

Each has a small fix that I tried in a scratch copy.

## What changed

Only this file and the report. No code changed.

## Tests run

- Console, unit: `Test Files  26 passed (26)` / `Tests  262 passed (262)`
- Console, database: `Test Files  12 passed (12)` / `Tests  270 passed (270)`
- Console production build: exit 0
- API staff tests on a fresh database: `Test Files  8 passed (8)` / `Tests  170 passed (170)`
- The web test that holds N13: `Test Files  1 passed (1)` / `Tests  14 passed (14)`
- New tests without their change: console `Tests  34 failed (34)`; API `Tests  3 failed (3)`
- My tries with the fixes: `Test Files  7 passed (7)` / `Tests  52 passed (52)`

The API tests were started three times, not once. The first two runs could not load 6 of 8 files, because shared packages were not built on this machine (`6 failed | 2 passed (8)`, `Tests  32 passed (32)`). The third run is whole.

## Done when

- The report is pushed: yes, to the assigned branch only. No pull request.
- No test runs any more: yes. The database, Docker and the scratch copies are stopped and removed.

## Known limits

- The browser specs were not run, and no page was opened in a real browser.
- The whole suites were not run again with the three fixes.
- The walk's blockers and majors are not part of this piece; B2, M3 and M5 were taken from `STATUS.md`.

## What is left

A fix of the three majors, then check round 2. Ready rows for the minors are at the end of the report.

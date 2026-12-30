# pxwalk9-rev: check of pxwalk9, round 1 of 2

Status: finished

Ran as: model opus, effort high as the brief asks (the effort setting was not read back from the session).
Report: `.review/pxwalk9-r1.md`. Reviewed commit: 2eb9cc501, against main at 467162255.

## Result

Blockers 0, majors 2, minors 6. May it land: **no**, not before the two majors are closed. Both are small.

1. On a phone with a notch, the new Back button on the search page sits under the status bar. The fix was tried in a browser and works.
2. "Write a Take" was taken off the place page because "there is no screen it could open". There is one, and another page still sends people to the place page to write a Take.

## What changed

Two files: the report and this one. No app code, no tests, no change to `docs/OPEN-ITEMS.md` (ready rows are in the report).

## Tests run

- The whole phone app, once, nothing beside it: `Test Files  196 passed (196)` / `Tests  3110 passed | 2 skipped (3112)`
- The five new or changed test files on main's source, red as they should be: `Test Files  5 failed (5)` / `Tests  29 failed | 14 passed (43)`
- `services/agents/test/ask-words.test.ts`: `Test Files  1 passed (1)` / `Tests  12 passed (12)`
- The search folder with the trial fix, in a scratch copy: `Test Files  1 failed | 4 passed (5)` / `Tests  1 failed | 41 passed (42)`
- The one that was red, repeated alone (7 tests a run): trial fix 5 of 5 green, this commit 16 of 17 green, main 12 of 12 green. It is row n5 of the report.
- In a browser with made-up answers: search, filters, Save from a link, Explore, the place page.

## Done when

| Point | State |
| --- | --- |
| The report is pushed | Done, with this commit |
| No test runs any more | Done |

## Known limits

- No real phone, screen reader, font setting or database.
- The largest text was looked at in dark only, and normal size at 320 wide in light only.
- Types and lint were not run again.
- This branch does not follow the repository's naming rule. The session was given it.

## What is left

- A fix round for the two majors, then round 2.
- The five ready rows for `docs/OPEN-ITEMS.md`, by whoever lands the work.

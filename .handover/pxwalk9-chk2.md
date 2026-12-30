# pxwalk9-chk2: check of the repair, round 2 of 2

Status: finished

Ran as: the model and effort named in the brief (stated in the session's reply; not written here).

## What changed

Only two files: `.review/pxwalk9-r2.md` (the report) and this one. No code was changed.

Result: 0 blockers, 0 majors, 5 minors. May it land: yes.

## Tests run

- The whole phone app at 06500406d, once, no other test beside it:
  `Test Files  1 failed | 198 passed (199)` / `Tests  1 failed | 3124 passed | 2 skipped (3127)`
  The red one is in `features/me/__tests__/goneFromScreen.test.tsx`. This work does not touch it.
- That file alone, 4 times here and 4 times on main, each: `Tests  28 passed (28)`
- New and changed tests on the source without the repair: `Test Files  5 failed | 1 passed (6)` / `Tests  17 failed | 34 passed (51)`
- `premium.test.tsx`, 6 times, each: `Tests  7 passed (7)`
- My own tests of "Write a Take", not kept: `Test Files  1 passed (1)` / `Tests  9 passed (9)`
- Types: exit 0. Lint of the changed files: exit 0.
- In a browser, with made-up answers: the Back buttons at insets of 0, 24 and 59, Explore, its map, and "Write a Take".

By mistake, two runs of my own tests started the whole phone app a second time. Each was cut off by its time limit (100 and 170 seconds) and gave no count. The second ran beside the red check above.

## Done when

| Point | State |
| --- | --- |
| The report is pushed | Done, with this commit |
| No test runs any more | Done |

## Known limits

- No real phone, screen reader, server or database.
- r4, the reason for r5, and the two "main too" points are by reading only.

## What is left

- Land the repair, and add the ready rows of the report to `docs/OPEN-ITEMS.md`.

# pxsearch1-rev: check of the filtered search, round 1 of 2

Status: finished

Ran as: opus, effort high. Subject: pxsearch1 at `b28acffdd`, against `58fc73450` and main at `b8ba3f4b8`. Report: `.review/pxsearch1-r1.md`.

## Result

May it land: **yes**, with the rows in the report added to `docs/OPEN-ITEMS.md`. 0 blockers, 2 majors, 3 minors. Main has both majors; this step did not cause them. Both are in `packages/ranking/src/client.ts` and should be mended before any site is filled with real places.

1. **Major, known, now confirmed for the phone's search.** With no kind named and a filter only places have, the list ends after about one page: 40 of 187.
2. **Major, new.** Two places with almost the same score can swap at a page edge: one shows twice, the other never. 3 of 2,904 lists.

## What changed

Only two files, both new: this one and the report. No code, test or database step was changed. The fixes named in the report were tried in a scratch copy and taken out again.

## Tests run

| Tests | Count line |
| --- | --- |
| New database test, with / without the step | `ok 36`, `not ok 0` / `ok 0`, `not ok 36` |
| New API test, with / without the step | `Tests  3 passed (3)` / `Tests  3 failed (3)` |
| Text tests of the search steps | `Test Files  2 passed (2)`, `Tests  7 passed (7)` |
| API, search and who may see what, two parts | `Tests  62 passed (62)`, `Tests  47 passed (47)` |
| Finder, freshness, takes: the files that search | `Tests  5 passed (5)`, `Tests  2 passed (2)`, `Tests  44 passed (44)` |
| Ranking, on a database with the step | `Test Files  10 passed (10)`, `Tests  140 passed (140)` |
| The other database test that names the function | `ok 66`, `not ok 0` |
| Own walks through the API | 2,904 lists, 11,562 calls, 3 wrong (major 2) |
| Own comparison with the old function, 309 and 1,500 places | 3,808 lists, the same but for more rows with "dinner" |

## Done when

- The report is pushed: yes, with this file.
- No test runs any more: yes. The local database and its container service were stopped.

## Known limits

- Made-up places on one machine. The phone app and the website were not run; the phone's question was read and sent to the API.
- Not the whole test suite: only what these points need.

## What is left

- Add the five rows to `docs/OPEN-ITEMS.md`. The first replaces the row "pxwalk1 round 2, A".
- Mend the two majors, each with a test, then round 2.
- The branch starts from `58fc73450`, which is not on main yet, so landing it lands that work too.

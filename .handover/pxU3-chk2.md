# pxU3-chk2: check of the web pages Today, Explore, search, map, place and event (round 2 of 2)

Status: finished
Ran as: the model the brief sets for this task, effort high (not read back from the session). Branch `claude/product-tonightly-review-e08y5x`.
Reviewed commit: `ee8d685ab`, against `origin/main` at `73f414ba8`.

**May it land: no, not as it is.** 0 blockers, 1 major, 3 minors. The mend is one line and was tried. Everything is in `.review/pxU3-r2.md`.

## What changed

Only two files: `.review/pxU3-r2.md` and this one. No product code. The trial edit was made in a scratch copy, which is deleted.

## Tests run

```
apps/web part 1   Test Files  130 passed (130)   Tests  1683 passed (1683)
apps/web part 2   Test Files  129 passed (129)   Tests  1794 passed (1794)
packages/ui-web   Test Files  31 passed (31)     Tests  1408 passed (1408)
size check        First screens: 67 measured, 0 over 300.0 KB; biggest /activity at 298.9 KB.
new tests on the older source   Tests  108 failed | 69 passed (177)
today-day, old call put back    Tests  19 failed | 73 passed (92)
today-day with the tried fix    91 passed, 1 failed (its expectation must change)
```

`lint` and the separate `typecheck` were not run.

## Done when

| Line | State |
| --- | --- |
| The report is pushed | Yes, with this file |
| No test runs any more | Yes. Both sites, the server, the database and the browser are stopped, and the ports are free |

## Known limits

- Made-up data, one machine, Chromium only.
- `main` moved by two commits during the check. The branch merges without a clash; the joined code was not built or tested.
- The full list is under "Not checked" in the report.

## What is left

1. Mend major 1: the one line in `apps/web/src/consumer/lib/today.ts:28`, the one test expectation, a new test for "Our picks" at 1am on a weekday, and the sentence in `docs/OPEN-ITEMS.md`.
2. Join with today's `main` and run the web tests, types, lint and size check there.
3. Copy the ready rows into `docs/OPEN-ITEMS.md`.
4. This was the last round. The orchestrator decides who looks at the mend.

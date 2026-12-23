# pwfix-chk-b

Status: finished

Ran as: opus, effort high, as the brief set. No helpers.

Report: `.review/pwfix-chk-b.md`

| | Blockers | Majors | Minors |
| --- | --- | --- | --- |
| pwfix-nightfacts | 0 | 1 | 3 |
| pwfix-cantcome | 0 | 0 | 3 |

Tests: pass

## In short

- **pwfix-cantcome** closes its major. It can land.
- **pwfix-nightfacts** closes the booked time (M2). The closed place (M5) is right on the plan and night pages, but the guest's link page still says "It's on.". The fix went into an older page that guests no longer get. The smallest fix is 9 lines in 4 files. It is described in the report.

## What changed

Only the report and this file. No code. The two branches were merged with `origin/main` (`d08d1609e`) on this machine only, and not pushed.

## Tests run (merged code)

- API, five groups: `Tests  125 passed (125)`, `Tests  153 passed (153)`, `Tests  111 passed (111)`, `Tests  53 passed (53)`, `Tests  128 passed (128)`
- API, WhatsApp: `Tests  82 passed (82)`
- Web: `Test Files  67 passed (67)`, `Tests  1204 passed (1204)`
- Phone: `Test Files  21 passed (21)`, `Tests  395 passed | 2 skipped (397)`
- Contracts: `Test Files  27 passed (27)`, `Tests  362 passed (362)`
- Type checks: clean in contracts, API, web and phone.
- Web first-screen check: `First screens: 63 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 297.3 KB.` `/me` was over on the start branch only. `main` has fixed it.

## Done when

- Both hand-overs read, both branches merged locally with main, not pushed: done.
- Each fix checked against its majors, web and phone: done. Web in a real browser at two widths. Phone by tests and code only.
- Tests of changed files and neighbours, type checks, first-screen check: done, all pass.
- One report with the counts for each fix apart: done.

## Known limits

- The phone app was not run on a phone.
- The full test suite and lint were not run.
- The booking assistant's tables and the bill were not walked.

## What is left

- Fix the nightfacts major, with its own test, then a short second check of the guest page.
- The minors are for the orchestrator to place.
- This branch's name breaks the repository's naming rule (decision 146). It was assigned, so it was kept.

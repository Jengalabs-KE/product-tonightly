# Hand-over: pwfix-chk-d

Status: finished

Kind: one check of two branches, pxclosevote and pxneworg (organiser and member rights).
Ran as: the model on the brief's Model line, effort as set by the session (the brief asks for high).
Branch: the one this session was assigned. Its name breaks decision 146; rename it on landing.

## Result

| Branch | Blockers | Majors | Minors |
| --- | --- | --- | --- |
| pxclosevote | 0 | 0 | 1 |
| pxneworg | 0 | 0 | 4 |
| The two together | 0 | 0 | 1 |

Tests: pass. Both can land. The report is `.review/pwfix-chk-d.md`.

## What changed

Only two files: the report and this hand-over. No product code was changed. The merge was local and was not pushed.

## Tests run

On both branches merged onto `oracle/stack-1224c-land` at `43482c62a`.

- API: `Tests  264 passed (264)`, `Tests  422 passed (422)`, `Tests  435 passed | 10 expected fail (445)`
- API module WhatsApp: `Tests  82 passed (82)`; offline, with a database: `Tests  38 passed (38)`
- Extra tests for this check: `Tests  12 passed (12)`
- Database, 11 files: 483 checks, 0 failed
- Notify: `Tests  279 passed (279)`; database `Tests  116 passed (116)`; SQL `total 27 checks, 0 failed`
- Contracts: `Tests  365 passed (365)`. Engine: `Tests  273 passed (273)`
- WhatsApp service, people: `Tests  242 passed (242)`
- Web: `Tests  684 passed (684)` and `Tests  556 passed (556)`
- Phone, plan and settings: `Tests  177 passed | 2 skipped (179)`
- Site: 26 pass, 0 fail; 0 errors
- Type checks and lint of the changed files: clean
- `First screens: 63 measured, 0 over 300.0 KB`

## Done when

- Both hand-overs read: done.
- Both merged locally with the stack, not pushed: done. Three small conflicts, listed in the report.
- Each does what its hand-over says: done.
- Nobody gets a right they should not have, nobody loses a plan: done, tested on a real database.
- They work together: done, tested.
- Database step run twice and on existing data: done. On existing data it applies cleanly. A second run is refused and undone (minor 3).
- Tests of the changed files and neighbours, database tests, type checks, first-screen check: done.
- One report with counts for each apart and "Tests: pass/fail": done.

## Known limits

- Screens were checked by tests, not by eye.
- The other API modules and the rest of the phone and web tests were not run.
- The 12 extra tests are described in the report, not kept in the repository.

## What is left

- Landing: renumber one of the two decisions numbered 58, and settle the three conflicts as the report says.
- Worth a small fix: old plans whose night has passed also get the "new organiser" message (pxneworg minor 1).
- Nilay: should a friend who said yes come before one who never answered, when a new organiser is chosen? It is the same on `main` today.

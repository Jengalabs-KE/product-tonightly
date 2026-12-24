# pwfix-chk-g hand-over

Status: finished

Ran as: the model named in the brief, effort high. Kind: review.

## What changed

- `.review/pwfix-chk-g.md`: the report. No product code was changed.
- Both fixes were merged with `oracle/stack-1224d` (`7debf0ce3`) in a local copy only. Nothing of that merge was pushed.

## Result

| | Blockers | Majors | Minors |
| --- | --- | --- | --- |
| pwfix-squarephone | 0 | 0 | 1 |
| pwfix-takeundo | 0 | 1 | 1 |

Tests: pass

- Majors A, B and C of `pwalk11-r1` are closed.
- Delete-and-post does not get round a moderation hide.
- The one major: a Take that was reported but not hidden yet stops counting once its author deletes it, so the same words can go back up with no report on them. A three-line fix was tried and works. It is described in the report.

## Tests run

- Takes module, database: `Test Files  11 passed (11)`, `Tests  145 passed (145)`
- SQL tests, 5 files: 157 checks, 0 failed
- Square-up and neighbours, database: `Tests  9 passed (9)`, `Tests  13 passed (13)`, `Tests  57 passed (57)`
- Trust rules: `Tests  69 passed (69)`
- Phone, night folder: `Test Files  9 passed (9)`, `Tests  225 passed (225)`
- Web square-up: `Test Files  2 passed (2)`, `Tests  50 passed (50)`
- Type checks of `apps/api`, `apps/mobile` and `packages/contracts`, and lint of the changed folders: no errors

## Done when

- Both hand-overs read, both fixes merged locally with stack d, not pushed: yes.
- Each closes its majors: yes, A, B and C.
- Breaks nothing: one major in takes, above. Nothing found in square-up.
- Delete-and-post does not get round a hide: yes, checked for a moderator's hide, a removal and an automatic hide.
- Tests of changed files and neighbours, takes database tests, type checks: yes, all pass.
- One report with counts for each and a tests line: yes.

## Known limits

- Not walked in the running apps or on a phone.
- The full suite was not run, as the brief asks.

## What is left

- Fix the major in takes, with a test, then check that change again.
- When square-up lands on stack d, keep stack d's `SquareUp.tsx`. The report says why.

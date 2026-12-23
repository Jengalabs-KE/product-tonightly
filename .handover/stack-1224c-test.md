Status: finished
Model: sonnet, effort medium

## What changed
No code. Added `.review/stack-1224c.md` and this file, on top of `4b04a107c6`.
Verdict: PASS.

## Tests run (only those the brief names and those beside the changed files)
- Database step `20261224060000` twice in a row: exit 0, exit 0.
- admin `test:db`: Test Files 9 passed (9), Tests 242 passed (242)
- claims db: Test Files 1 passed (1), Tests 13 passed (13)
- claims unit: Test Files 1 passed (1), Tests 45 passed (45)
- api console-actions + listings: Test Files 2 passed (2), Tests 81 passed (81)
- api admin route + parity: Test Files 2 passed (2), Tests 67 passed (67)
- admin unit, six contract-facing files: Test Files 6 passed (6), Tests 63 passed (63)
- WhatsApp: Test Files 10 passed (10), Tests 82 passed (82)
- WhatsApp offline: Test Files 5 passed (5), Tests 37 passed (37)
- Type checks admin and api: exit 0
- `db-apply.sh` once on a reset local database: exit 0
- Web first-screen: 63 measured, 0 over 300.0 KB
The full suite was not run.

## Done when
- Checked out `4b04a107c6` exactly: done.
- First step (fetch, "started", commit, push): done.
- New database step twice: done (on a database the local start had already built with all steps).
- admin `test:db` and claims db tests: done.
- api console-actions, listings, WhatsApp tests: done.
- Type checks of admin and api: done.
- `db-apply.sh` once on a fresh local database: done.
- Web first-screen check: done.
- `.review/stack-1224c.md` with commit, counts, failures, verdict: done.

## Known limits
- No browser end-to-end tests and no look at the pages.
- Three set-up problems on this machine are listed in the review. The `db:start` one may also hit other fresh machines.
- The assigned branch name does not follow the `cloud/tonightly-<task>` rule in the repo rules. It was used because the brief says to push only to the assigned branch.

## What is left
Nothing for this task.

## Founder said
(nothing)

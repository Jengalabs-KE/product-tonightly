# pxrefresh-chk hand-over

Status: finished
Ran as: opus, effort high.

First review of `claude/pxrefresh-cache-key-reuse-8lh9i9` at `53c5b475b`, merged locally with `origin/main` at `ce15cfbc15dbe0c4f4889925a77819d54b07d83b`. The merge was not pushed.

## Result

**Not ready to land: 0 blockers, 1 major, 2 minors.** The full report is `.review/pxrefresh-r1.md`.

- A phone that lost a renewal answer stays signed in. Signing out still ends everything. No key is stored. The database step is right.
- Major: after a lost answer, a copied sign-in can stay in while its owner is signed out. Main ends the session for both. The branch's hand-over says this is caught; it is not.
- Minor: for 10 seconds after a renewal the old key works again even when the new one was already used. A one-condition fix was tried and passes.
- Minor: the branch's hand-over gives too much detail for a public repository.

## What changed

Two files: `.review/pxrefresh-r1.md` and this one. No code.

## Tests run

- API, whole suite in four parts: `Tests  499 passed | 1 expected fail (500)`, `Tests  396 passed | 5 expected fail (401)`, `Tests  1 failed | 515 passed | 4 expected fail (520)`, `Tests  523 passed (523)`
- API modules: ask `124 passed (124)`, takes `143 passed (143)`, seen `20 passed (20)`, whatsapp `82 passed (82)`, whatsapp offline `29 passed (29)`, advisory `39 passed (39)`, consents `31 passed (31)`, editorial `6 passed (6)`, freshness `20 passed (20)`
- contracts: `Tests  357 passed (357)`
- phone: `Tests  1 failed | 2112 passed | 2 skipped (2115)`; against the real API: `Tests  7 passed (7)`
- web sign-in files: `Tests  30 passed (30)`
- database: `Files=71, Tests=5693`, `Result: PASS`
- type checks: API, phone, contracts, web: exit 0

The two failures are old. Both fail the same on main without this branch.

## Done when (the task, line by line)

- Merge with main locally, not pushed: done, no conflicts.
- A phone that lost an answer stays signed in: yes.
- No other use of an old key is looser than before: no, two cases are (findings 1 and 2).
- No key is stored: yes.
- Signing out and ending sessions still end everything: yes.
- Database step checked against main's: done.
- Tests of each changed package, all API module tests with their own settings, database tests, type checks: done.
- Sha of main: given above.
- Report in `.review/pxrefresh-r1.md` with counts and the tests line at the top: done.
- No steps to abuse anything: kept to results only.

## Known limits

- Nothing ran on a real phone or in a browser. Most web tests were not run, because no web file changes.
- The fix suggested for the major was not tried.

## What is left

- A fix round for findings 1 to 3, then a second check.
- Owners for the two tests that fail on main: `plans-late-close.test.ts` (one test) and the phone's "Ask (answer)" picture.

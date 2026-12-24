# pwfix-needs-fix1

Status: finished

Ran as: the model and effort set in the brief. The model is not named here, because no AI vendor or tool may be named in a file.

## What changed

Privacy fault, details held back. Found: yes. Fixed: yes.

The reviewer's own details were never seen, so please have that session confirm privately that it is the same fault.

The branch is `pwfix-needs-privacy-l41gq4` with `oracle/stack-1224d` merged in (no conflict). Phone app only: no server change, no migration, no new wording.

## Tests

A new test file with 10 tests. 9 of them failed on the old code. The other one passed there too and is kept as a guard. All 10 pass now.

- Phone, sign-up, Me and the plan page's age question: `Test Files  15 passed (15)`, `Tests  297 passed (297)`
- Phone, settings and app shell: `Test Files  27 passed (27)`, `Tests  346 passed (346)`
- Type check of the phone app: clean. Lint of the changed files: clean.

## Done when

- `origin/oracle/stack-1224d` merged: yes.
- Sign-up tried as two people in turn, with a no, a change of mind, a slow or lost connection, and a save tried again: yes, in tests.
- With the app closed between steps: by reading the code and through the tests that were already there. No new test.
- What was found is fixed, with a test that failed first: yes.
- Tests of changed files and neighbours, type checks: yes.
- No details of the fault in this file or the commit messages: yes.

## Known limits

- No real phone and no browser walk. The pages were driven in tests against the stand-in for the server.
- The tests against the real server code were not run: they need a database, and the server is not changed here.
- The web app's own sign-up was not looked at.

## What is left

- The four minors in `.review/pwfix-needs-chk.md` are not part of this task and are still open. Until minor 3 is fixed, do not run the consent clean-up with `--delete`.
- `STATUS.md` was not touched, to keep the merge clean.

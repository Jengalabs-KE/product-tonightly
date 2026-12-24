# pxphonec-test

Status: finished

Ran as: sonnet, effort medium.

## What changed
Only `.review/pxphonec-test.md` and this file. No code or test changed.

## Tests run (count lines)
- Without the change (`a34668c06` + three test files): `Test Files  3 failed (3)` / `Tests  26 failed | 8 passed (34)`
- `fe6446b9a`, three files: `Test Files  2 failed | 1 passed (3)` / `Tests  3 failed | 33 passed (36)`
- `fe6446b9a`, all phone tests: `Test Files  2 failed | 165 passed (167)` / `Tests  3 failed | 2558 passed | 2 skipped (2563)`
- `fe6446b9a`, phone type check: exit 0. Lint of 23 changed phone code files: exit 0.
- Extra, `91183dae1`, three files: 34 passed, 3 failed (37).

The full phone run was asked for by the brief.

## Done when
1. Three files without the change, every test listed by name with messages: done. `onePersonSignIn` did not load, as expected.
2. `fe6446b9a`, three files all pass: **not met**, 3 fail. All phone tests: ran, same 3 fail. Type check: pass. Lint of changed files: pass.
3. Counts in `.review/pxphonec-test.md`: done.

## Known limits
- The causes of the 3 failures were not looked into.
- The branch tip `91183dae1` is newer than the brief's commit and got only the three files.
- Nothing was walked on a phone build.
- The assigned branch name does not follow the `cloud/tonightly-<task>` rule in the repo's instructions. The brief says to push only to the assigned branch, so it was kept. Rename it when landing.

## Left
Fix or explain the 3 failing tests, then run them again.

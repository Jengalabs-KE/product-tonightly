# pxphonef-test

Status: finished (the check ran; the result is not all green)

Ran as: claude-sonnet-5-6, effort medium.

## What changed

Only `.review/pxphonef-test.md` (the report) and this note. No code or test.

## Tests run

- Three new files at `a34668c06`: `Tests 35: 9 passed, 26 failed`; a third file could not load.
- Three new files at `7ae7a8538`: `Tests 37: 36 passed, 1 failed`.
- `onePersonSignIn.test.tsx` again, 5 times: `Tests 1 failed | 1 passed (2)` each time.
- Throwaway copy of it with `newAccount: false`: `Tests 2 passed (2)`.
- All phone tests at `7ae7a8538`: `2564 tests, 2559 passed, 3 failed, 2 skipped; 167 files, 3 failed`.
- `lostAnswer.test.tsx` and `screens.test.tsx`, 3 times on each commit: `Tests 61 passed (61)` each time.
- Phone type check: exit 0. Lint of the 24 changed phone files: exit 0.

## Done when, line by line

1. Three files run on `a34668c06`, every test listed by full name with messages: done, in the report.
2. Same files on `7ae7a8538` "should all pass": **they do not**. One fails because of its own setup.
   All phone tests: run, 3 failed. Type check: pass. Lint of changed files: pass.
3. Both named tests fail without the change: yes, both.

## Known limits

- The full suite ran once, only with the change. The two older failures are not proven to be from load.
- Not seen working on a phone or in a browser; tests only.

## What is left

- Add `newAccount: false` in `onePersonSignIn.test.tsx` (line with `harness({ signedIn: false, ...`), on the change's branch.
- Watch the two food-need tests when the merged result is tested.

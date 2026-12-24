# pxphoneb-test

Status: finished

Ran as: the model set in the brief, effort medium. The model name is left out because the repository is public.

## What changed
Only `.review/pxphoneb-test.md` (the report) and this file. No code, no test.

## Tests run (count lines)
- 8f0dcadcd, the two files: `33 tests, 25 failed, 8 passed` (from the JSON report)
- 38db5a70e, the two files: `33 tests, 31 passed, 2 failed` (from the JSON report)
- 38db5a70e, all phone tests:
  - `Test Files  1 failed | 165 passed (166)`
  - `Tests  2 failed | 2556 passed | 2 skipped (2560)`
- 38db5a70e, pages file again, three times: `Tests  2 failed | 16 passed (18)` each time
- 38db5a70e, `pnpm run typecheck` in apps/mobile: exit 0
- 38db5a70e, eslint on the 21 changed code files: exit 0, no messages

## Done when, line by line
- Shared packages built first: done.
- Step 1, the two files at 8f0dcadcd, every failed and passed test listed: done. 25 of 33 failed.
- Step 2, the two files at 38db5a70e: done. 2 fail.
- All phone tests: done. The same 2 fail.
- Phone type check: done, passes.
- Lint of the changed files: done, passes.
- Counts in .review/pxphoneb-test.md: done.

## Known limits
- Failure messages are cut to their first line.
- The newer commits on the branch (up to 91183dae1) were not tested.
- The full suite was run because the brief names "all phone tests".

## What is left
- The two "an answer for one person is not drawn for the next" tests (Parties, a party) fail at 38db5a70e. Check them at the branch tip before landing.

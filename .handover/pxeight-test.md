# pxeight-test

Status: finished

Model and effort: sonnet, medium.

## What changed

Only `.review/pxeight-test.md` (the results) and this file. No code or test changed.

## Result

5893 tests: 5890 pass, 1 fails, 2 skipped. API type check clean.
The failure is `apps/api/test/contract/fix1-read-links.test.ts` (line 31). It passes on `origin/main`.

## Tests run and count lines

See "Count lines" in `.review/pxeight-test.md`.

## Done when

- Takes module test files, last one included: done, 154 of 154.
- Upload tests: done, 209 of 210 (and ask 53 of 53, seen 16 of 16).
- API type check: done, clean.
- All web tests: done, 2906 of 2906.
- All website tests: done, 38 of 38.
- All phone tests, database ones included: done, 2507 pass and 2 skipped, plus 7 of 7 against the database.
- Pass and fail counts in `.review/pxeight-test.md`: done.
- Each failing test named, and checked on `origin/main`: done.
- No code or test changed: done.

## Known limits

- Not run, because not asked: the database (pgTAP) test files, the rest of the API tests, web and phone type checks, browser end-to-end tests, the web first-screen check.
- The failing test stops at line 31, so its later checks did not run.
- This session's assigned branch name has the AI vendor's name in it, which `CLAUDE.md` forbids. The work was pushed there as told. Rename it when landing.

## What is left

Decide on the failing test: update it to the new rule, or change what the branch returns to viewers.

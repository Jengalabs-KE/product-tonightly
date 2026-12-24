# pxphoned-test

Status: finished

Ran as: sonnet, effort medium.

## What changed

Only two files added: this one and `.review/pxphoned-test.md`. No code or test changed.

## Tests run

```
a34668c06, three files copied in:   Tests  26 failed | 9 passed (35)     (3rd file could not load)
91183dae1, three files:             Tests  3 failed | 34 passed (37)     (same in 3 runs)
91183dae1, all phone tests:         Tests  5 failed | 2557 passed | 2 skipped (2564)
91183dae1, screens + premium alone: Tests  72 passed (72)                (twice)
a34668c06, screens + premium alone: Tests  72 passed (72)
```

Also a temporary copy of the sign-in test without the page wrapper on `a34668c06`: 2 failed (2). Removed after the run.
Type check: passed. Lint of the 24 changed phone files: passed.

## Done when

- Shared packages built first: done (through `pnpm --filter`, not `turbo`).
- Step 1, three files without the change, names and messages listed: done.
- Step 2, three files "all should pass": **not met**, 34 passed and 3 failed.
- All phone tests: run, 5 failed (the 3 above and 2 that pass when run alone).
- Type check: passed.
- Lint of changed files: passed.
- Report in `.review/pxphoned-test.md`: done.

## Known limits

- The causes of the failures were not looked into beyond what the report says.
- Nothing was walked on a phone build.
- The assigned branch name does not follow the `cloud/tonightly-<task>` rule in the repository's notes. The session's assignment was followed.

## Left to do

- Fix or explain the 3 repeating failures on `mac/one-phone-one-person`, then run the three files again.
- Decide whether the 2 load-only failures need work.

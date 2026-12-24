# pxneedskept6-test

Status: finished

Model and effort: as set in the task brief (effort medium).

## What changed

Added .review/pxneedskept6-test.md and this file. No code or test changed.

## Tests run

Only apps/mobile/src/features/onboarding/__tests__/twoPeople.test.tsx, 10 times. The full suite was not run.

```
run 1:  Test Files 1 failed (1); Tests 1 failed | 9 passed (10);
run 2:  Test Files 1 failed (1); Tests 1 failed | 9 passed (10);
run 3:  Test Files 1 failed (1); Tests 1 failed | 9 passed (10);
run 4:  Test Files 1 failed (1); Tests 1 failed | 9 passed (10);
run 5:  Test Files 1 failed (1); Tests 1 failed | 9 passed (10);
run 6:  Test Files 1 failed (1); Tests 1 failed | 9 passed (10);
run 7:  Test Files 1 failed (1); Tests 1 failed | 9 passed (10);
run 8:  Test Files 1 failed (1); Tests 1 failed | 9 passed (10);
run 9:  Test Files 1 failed (1); Tests 1 failed | 9 passed (10);
run 10:  Test Files 1 failed (1); Tests 1 failed | 9 passed (10);
```

## Done when

- Shared packages built first: done (through pnpm; see the report).
- No code or test changed: done.
- Test file run alone 10 times: done. It failed in all 10 runs, the same one test each time.
- Phone type check: done, passed.
- Lint of that file: done, passed.
- Full failure messages: done, in the report.
- Report in .review/pxneedskept6-test.md: done.

## Known limits

- The cause of the failure was not looked into, and no other commit was run for comparison.
- One machine only.
- The repository rules give a different naming pattern for cloud branches. The work was pushed to the branch assigned to this session, as the brief says.

## What is left

- Someone needs to look at the failing test before this branch is merged.

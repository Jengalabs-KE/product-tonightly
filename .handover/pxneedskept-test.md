# pxneedskept-test

Status: finished

Model and effort I ran as: the model set in the brief, effort medium.

## What changed
Added `.review/pxneedskept-test.md` and this file. No code or test changed.

## Tests run
Only `src/features/onboarding/__tests__/needsKept.test.tsx` (in `apps/mobile`, at `099d17f03`), 3 times:

```
run 1:  Test Files  1 failed (1)   Tests  3 failed (3)
run 2:  Test Files  1 failed (1)   Tests  3 failed (3)
run 3:  Test Files  1 failed (1)   Tests  3 failed (3)
```

- A temporary uncommitted copy of the file with prints was also run 3 times (`Tests  3 failed (3)` each), then deleted.
- One earlier try of 3 runs was made before the shared packages were built (`Tests  no tests`, a package could not be resolved). It is not a result.
- Phone type check: exit 0. Lint of the one file: exit 0. Full suite not run.

## Done when
1. Shared packages built, file run 3 times: done.
2. Pass or fail per test per run, with full expected and received lists for each failure: done. All 9 are fail.
3. Phone type check and lint of the file: done, both exit 0.

## Known limits
- Test 3 stops at line 78, so its line 79 did not run. Its values come from the temporary copy.
- Tests ran on `099d17f03`, whose base is one commit behind `main` (`845407c87`). That commit changes no file under `apps/mobile/src/features/onboarding/`.
- The assigned branch name does not follow the branch-name rule in the repository's rules file. I used it as assigned and pushed no other.

## What is left
The change to the needs page itself (as noted in `.handover/food-needs-kept.md`). Not part of this task.

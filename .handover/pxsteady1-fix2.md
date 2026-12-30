# pxsteady1-fix2: phone tests that no longer fail by chance, the one extra repair

Status: finished
Ran as: Sonnet, effort medium.

## What changed

- Start: `e56f8afda` joined with `origin/main` at `f0d22ad67`. One clash, in `onboarding/__tests__/reskin.test.tsx`: kept main's line for "Moved" and the branch's block for "Me without an account".
- Copied in `.review/pxsteady1-r2.md`.
- The repair from the end of that report, as written, at its three places: one turn, then ask or read.
  - `apps/mobile/src/features/search/__tests__/screen.test.tsx` ("chips narrow results")
  - `apps/mobile/src/features/onboarding/__tests__/reskin.test.tsx` ("Me without an account")
  - `apps/mobile/src/shell/__tests__/listening.ts`
- No product code changed by this session.

## Proofs

The 4 test files that the repair reaches (search screen, onboarding reskin, plan premiumFeel, night album; 81 tests). Each delay was made in memory for one run, with a temporary test config that was removed after. "Main" means main's versions of these 4 test files, on the same code.

| Run | With the repair | Main's tests |
| --- | --- | --- |
| As it is | 81 passed | 81 passed |
| Every turn 100 ms late | 81 passed | 9 failed, 72 passed |
| Search asks 300 ms late | 1 failed: "chips narrow results" | 1 failed: the same |
| Search answer drawn 300 ms late | 1 failed: "chips narrow results" | 1 failed: the same |
| Count of saves drawn 300 ms late | 2 failed: "Me without an account" (picture, tap targets) | 1 failed: "Me without an account" (picture) |
| Press listening starts 300 ms late | 6 failed, 75 passed (5 in premiumFeel, 1 in album) | 6 failed, 75 passed (the same 6 names) |

The second "Me without an account" failure with the repair is expected: the tap-target test waits through the same step.

## Tests run

The 4 files, twenty times in a row. Each of runs 1 to 20:

```
Test Files 4 passed (4)   Tests 81 passed (81)   exit 0
```

The whole phone app, once:

```
 Test Files  205 passed (205)
      Tests  3423 passed | 2 skipped (3425)
   Duration  458.32s
exit 0
```

Phone app typecheck: exit 0. Lint on the 3 changed files: exit 0.
Not run: database tests, other packages, a phone or a browser. No test is running now.

## Done when

- The three proofs: yes, above (red as on main; green as it is; green with every turn 100 ms late).
- The counts are in this file: yes.
- Pushed: yes, to `claude/pxsteady1-fix2-emax47`.
- No test runs any more: yes.

## Known limits

- The 100 ms turn was made by delaying `setImmediate` for the whole test run.
- `origin/main` moved by one commit during the session (`16cf127c3`, parties). It is not joined here. A trial join is clean and it changes none of the 3 repaired files. The counts above do not include it.

## What is left

Landing, by the orchestrator. Nothing else from this task.

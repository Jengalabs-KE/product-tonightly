# pxphoneh-test

Status: finished

Model and effort: the ones the brief set (effort: medium). The model is not named here: the repository is public and the rules bar tool names.

## What changed

Only `.review/pxphoneh-test.md` and this file. No code and no test.

## Tests run (count lines as printed)

All phone tests on 752877e64, once:

```
 Test Files  167 passed (167)
      Tests  2562 passed | 2 skipped (2564)
```

The four files, taking turns, processors kept busy:

```
a34668c06 run 1 | Test Files 4 passed (4); Tests 133 passed (133);
752877e64 run 1 | Test Files 4 passed (4); Tests 133 passed (133);
a34668c06 run 2 | Test Files 4 passed (4); Tests 133 passed (133);
752877e64 run 2 | Test Files 1 failed | 3 passed (4); Tests 1 failed | 132 passed (133);
a34668c06 run 3 | Test Files 4 passed (4); Tests 133 passed (133);
752877e64 run 3 | Test Files 4 passed (4); Tests 133 passed (133);
a34668c06 run 4 | Test Files 4 passed (4); Tests 133 passed (133);
752877e64 run 4 | Test Files 4 passed (4); Tests 133 passed (133);
a34668c06 run 5 | Test Files 4 passed (4); Tests 133 passed (133);
752877e64 run 5 | Test Files 4 passed (4); Tests 133 passed (133);
a34668c06 run 6 | Test Files 4 passed (4); Tests 133 passed (133);
752877e64 run 6 | Test Files 4 passed (4); Tests 133 passed (133);
a34668c06 run 7 | Test Files 4 passed (4); Tests 133 passed (133);
752877e64 run 7 | Test Files 4 passed (4); Tests 133 passed (133);
a34668c06 run 8 | Test Files 4 passed (4); Tests 133 passed (133);
752877e64 run 8 | Test Files 4 passed (4); Tests 133 passed (133);
a34668c06 run 9 | Test Files 4 passed (4); Tests 133 passed (133);
752877e64 run 9 | Test Files 4 passed (4); Tests 133 passed (133);
a34668c06 run 10 | Test Files 4 passed (4); Tests 133 passed (133);
752877e64 run 10 | Test Files 4 passed (4); Tests 133 passed (133);
```

## Done when, line by line

- Shared packages built first: done, in both checkouts.
- All phone tests once on 752877e64: done. 2562 passed, 2 skipped, 0 failed.
- Four files 10 times on each commit, taking turns, processors busy: done. a34668c06: 0 failures. 752877e64: 1 failure (run 2).
- Load process stopped by its process id: done.
- Two checkouts: done.
- Every failure given with commit, run, full name, expected and received: done, in the report.
- Report in `.review/pxphoneh-test.md`: done.

## Known limits

- 10 runs a side cannot tell a rare failure apart from the effect of the change.
- Which of the three presses failed is not known.
- The first try at the full run stopped at once on a runner option it does not accept. No test ran in that try.
- `turbo` could not start the package manager on this machine, so the packages were built with `pnpm` directly.
- The branch this session was assigned does not follow the repository's `cloud/tonightly-<task>` naming. I pushed only to the assigned branch, as the brief says. Please rename it, or leave it unmerged.

## What is left

Nothing in this task.

# pxphonee-test

Status: finished

Ran as: effort medium. The model is given in the session reply, not here (public repository).

## What changed

Only `.review/pxphonee-test.md` and this file. No code. Nothing was landed or merged.

## Tests run

`apps/mobile/src/shell/__tests__/onePersonPages.test.tsx` from `91183dae1`, and no other test.

| Run | Count lines |
| --- | --- |
| `a34668c06` | Test Files 1 failed (1) ; Tests 14 failed / 6 passed (20) |
| `fe6446b9a`, run 1 | Test Files 1 failed (1) ; Tests 3 failed / 17 passed (20) |
| `fe6446b9a`, run 2 | Test Files 1 failed (1) ; Tests 3 failed / 17 passed (20) |
| `fe6446b9a`, run 3 | Test Files 1 failed (1) ; Tests 3 failed / 17 passed (20) |
| `91183dae1` (extra) | Test Files 1 failed (1) ; Tests 2 failed / 18 passed (20) |

In the table, `/` stands for the bar in the runner's own output.

## Done when

The brief has no "Done when" list. Its task, line by line:

- Shared packages built first: done. The build runner would not start here, so each package's own build ran through the package manager.
- Test file taken from `91183dae1`, run once on `a34668c06` and once on `fe6446b9a`: done, plus two repeats on `fe6446b9a` and one extra run on `91183dae1`.
- Failing tests listed by full name with messages: done, in the review file. Long page dumps are cut to the first line.
- Say first if the expectation does not hold: it does not on `fe6446b9a` (3 failures, not 1). Said first.
- No code changed on a pushed branch: done.

## Known limits

- The cause of the two party test failures was not looked into.
- The branch name this session was assigned does not follow the repository's naming rule for cloud sessions.

## Left

The two party tests that fail at `91183dae1` need a look before that work lands.

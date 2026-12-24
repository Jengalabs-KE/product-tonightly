# pxphoneh-test: phone app test runs

Commits: `752877e64` (with the change) and `a34668c06` (without it). No code and no test was changed.

## Result

| Run | Commit | Test files | Tests |
| --- | --- | --- | --- |
| All phone tests, once, no added load | 752877e64 | 167 passed of 167 | 2562 passed, 2 skipped, 0 failed |
| Four files, 10 runs, under load | a34668c06 | 4 of 4 passed in every run | 133 passed in every run: 1330 passed, 0 failed |
| Four files, 10 runs, under load | 752877e64 | 1 failure, in run 2 | 1329 passed, 1 failed |

## The one failure

- Commit: `752877e64`
- Run number: 2 of 10
- File: `apps/mobile/src/features/place/__tests__/premium.test.tsx`
- Full test name: `place page > M3-13: ratings, Report and Claim answer a press`
- Expected: `0.85` (to 2 decimal places)
- Received: `1`
- Error: `AssertionError: expected 1 to be close to 0.85, received difference is 0.15000000000000002, but expected 0.005`
- Where: line 102, inside the `dims` helper. It presses an element and waits for its opacity to reach the pressed value.
- Time taken by the test: 1271 ms. The same test took 754 to 1004 ms in the passing runs under load.

The test presses three elements through the same helper. The stack does not say which of the three it was.

The error message also carries a dump of the whole page (about 70,000 characters). It is left out here. It is not part of the expected or received value.

## What this does and does not show

- One failure in 10 runs with the change and none in 10 without it is too few to say the change causes it.
- The change edits no file in `apps/mobile/src/features/place`, `apps/mobile/test`, `packages` or the test configuration.
- The full run does not show a failure in this test or any other.

## How it was run

- One machine, 4 processors, Node 22.24.0, Vitest 5.1.2. Two separate checkouts.
- Shared packages were built first in each checkout: `pnpm --filter '@tonightly/mobile^...' run build`. The `turbo` build command could not start the package manager here (`Exec format error`), so it was not used.
- Load: one separate process with 4 busy threads, running for all 20 runs, then stopped by its process id. Its average processor share, read after each run, was 259% to 292% of 400%. The tests had the rest.
- The runs took turns: `a34668c06` run 1, `752877e64` run 1, `a34668c06` run 2, and so on.
- A result collector kept outside the repository recorded each failure's expected and received values.

## Every run under load

```
a34668c06 run 1 secs=53 load=292% | Test Files 4 passed (4); Tests 133 passed (133);
752877e64 run 1 secs=31 load=278% | Test Files 4 passed (4); Tests 133 passed (133);
a34668c06 run 2 secs=32 load=274% | Test Files 4 passed (4); Tests 133 passed (133);
752877e64 run 2 secs=31 load=270% | Test Files 1 failed | 3 passed (4); Tests 1 failed | 132 passed (133);
a34668c06 run 3 secs=32 load=268% | Test Files 4 passed (4); Tests 133 passed (133);
752877e64 run 3 secs=30 load=266% | Test Files 4 passed (4); Tests 133 passed (133);
a34668c06 run 4 secs=31 load=264% | Test Files 4 passed (4); Tests 133 passed (133);
752877e64 run 4 secs=31 load=263% | Test Files 4 passed (4); Tests 133 passed (133);
a34668c06 run 5 secs=31 load=262% | Test Files 4 passed (4); Tests 133 passed (133);
752877e64 run 5 secs=32 load=261% | Test Files 4 passed (4); Tests 133 passed (133);
a34668c06 run 6 secs=32 load=261% | Test Files 4 passed (4); Tests 133 passed (133);
752877e64 run 6 secs=31 load=260% | Test Files 4 passed (4); Tests 133 passed (133);
a34668c06 run 7 secs=31 load=260% | Test Files 4 passed (4); Tests 133 passed (133);
752877e64 run 7 secs=33 load=259% | Test Files 4 passed (4); Tests 133 passed (133);
a34668c06 run 8 secs=33 load=259% | Test Files 4 passed (4); Tests 133 passed (133);
752877e64 run 8 secs=32 load=259% | Test Files 4 passed (4); Tests 133 passed (133);
a34668c06 run 9 secs=33 load=259% | Test Files 4 passed (4); Tests 133 passed (133);
752877e64 run 9 secs=33 load=259% | Test Files 4 passed (4); Tests 133 passed (133);
a34668c06 run 10 secs=31 load=259% | Test Files 4 passed (4); Tests 133 passed (133);
752877e64 run 10 secs=31 load=259% | Test Files 4 passed (4); Tests 133 passed (133);
```

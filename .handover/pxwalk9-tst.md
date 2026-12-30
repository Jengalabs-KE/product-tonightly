# pxwalk9-tst: one unsteady test (tests only)

Status: finished

Ran as: sonnet, effort medium (as the brief set it).

Start: 06500406d with origin/main (d9959bbac) merged in. No conflicts.

## Cause

`apps/mobile/src/features/me/__tests__/goneFromScreen.test.tsx`, "a Take: the old copy goes, and the error shows".
The test held back `GET /takes/<id>`. A held call without `$` also matches anything that starts the same way,
so the first page's late read of `/takes/<id>/comments` could take the held answer. The second page's read of the
Take then went through, and "Not here any more." never showed. The page itself is not at fault.

## Shown on purpose

A delay was put into the test's fake server (`harness.tsx`) and taken out again: every Take read waited,
comments 20 ms and the Take itself 100 ms. That keeps the order of the real race. A delay on the comments read
alone (200 ms) stayed green, because the Take read then reached the held call first.

- Without the fix, 3 of 3: `Tests  1 failed | 27 skipped (28)`, "Unable to find an element with the text: Not here any more."
- With the fix, 3 of 3: `Tests  1 passed | 27 skipped (28)`

## What changed

- `goneFromScreen.test.tsx`: one character. The held call now ends in `$`, which asks for exactly that path.
  What the test checks is the same.
- Same shape elsewhere in that folder: looked once over the held calls, found no other to change.
- `docs/OPEN-ITEMS.md`: not changed. It has no row for this test (the row offered as r5 in `.review/pxwalk9-r2.md`
  was never added here), so there is nothing to delete. Whoever adds that review's rows should leave r5 out.

## Tests run

- The mended file, 20 times, each: `Test Files  1 passed (1)` / `Tests  28 passed (28)`
- The whole phone app, run 1: `Test Files  199 passed (199)` / `Tests  3125 passed | 2 skipped (3127)`
- The whole phone app, run 2: `Test Files  199 passed (199)` / `Tests  3125 passed | 2 skipped (3127)`
- `pnpm typecheck` (phone app): exit 0. `pnpm lint` (phone app): exit 0.

The packages the app needs were built first. Nothing else was run beside the whole runs.

## Done when

- Both whole runs green, counts pasted: yes.
- In this file: yes.
- Pushed: yes.
- No test still runs: yes.

## Known limits

- The cause was shown with a delay put in; the original red run's own log was not available to compare.
- The database tests (`test:api`) were not run: tests-only change, no server part touched.

## Left

Nothing in this task.

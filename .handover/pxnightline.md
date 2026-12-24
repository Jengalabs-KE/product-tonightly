# pxnightline

Status: finished

Run as: the model the brief set, medium effort. The exact model is given in the session chat, not in the repository.

## What changed
`apps/mobile/src/features/night/__tests__/screens.test.tsx`, block "leave now, from the trip time":
- "a 20 minute trip ..." (the reported one) and "a 90 minute trip ..." now wait for the right line with `waitFor`.
- The expected text is the same, exact match. No product code changed.

Cause: the card shows before the stored trip time has loaded, so the line uses the 45 minute default for a moment. The test read it once, as soon as it appeared. The 90 minute test had the same fault.

Proof: with a temporary 200 ms delay in `loadTravel` (reverted), `-t "trip"`:
- old tests: `Tests  2 failed | 7 passed | 102 skipped (111)`
- new tests: `Tests  9 passed | 102 skipped (111)`

## Tests run
- The changed file, 5 runs: `111 passed (111)` in runs 1, 2, 4, 5. Run 3: `1 failed | 110 passed (111)` (see below).
- The changed file, 5 more runs: `Tests  111 passed (111)` each time.
- All phone tests (`pnpm test` in apps/mobile), once: `Test Files  1 failed | 162 passed (163)`, `Tests  1 failed | 2506 passed | 2 skipped (2509)`.
- `lostAnswer.test.tsx` alone: `Tests  15 passed (15)`.
- `pnpm typecheck` in apps/mobile: exit 0. ESLint on the changed file: exit 0.
- Workspace packages were built with `pnpm --filter '@tonightly/mobile^...' run build` (the turbo run failed here with "Exec format error").

## Done when
- Test waits for the right text: done.
- No assertion weakened: done.
- Product code unchanged: done.
- File run several times: done, one unrelated failure in one of ten runs.
- Phone tests: run, not fully green (one unrelated failure).
- Type check: passed.

## Known limits (not fixed, outside this task)
- Two other tests each failed once, both look timing-dependent:
  - screens.test.tsx "a Square up row highlights and keeps its size" (run 3 of 5; error text not captured; passed in the other 9 runs).
  - onboarding/lostAnswer.test.tsx "a food need > whose save and whose removal both went unanswered ..." (full run only: expected 2 calls, got 1; passes alone).
- In the app, the card can show the 45 minute line for a moment before the saved trip time loads. With a 20 minute trip, 44 minutes out, that moment reads "Leave now". Seen in the test with a slowed read, not on a phone.

## Left
Nothing for this task. The two tests above could get their own fix.

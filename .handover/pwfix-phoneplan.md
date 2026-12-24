# pwfix-phoneplan (phone app: pwalk10 M1, M5, M9)

Status: finished

Model: the one the brief names (not written here, so no vendor or model name goes into the repository). Effort: medium, as briefed.

Base: `origin/oracle/stack-1224d` with `claude/pwfix-phoneoffline-n84jbx` merged in first (no conflicts).

## What changed

All under `apps/mobile/src/features/plan/`.

- M1 (`screens/PlanHome.tsx`): opening "Your private needs" again drops the last read, so the form is built from what the server holds now. A save then keeps the budget and the earlier "Not tonight" items. A late reply from an earlier opening is ignored.
- M5 (`screens/Result.tsx`): a called-off plan shows "Called off", who called it off, and "See the plan". No "No winner yet", no "Open the plan again", no winner card and no booking buttons.
- M9 (`logic/availability.ts`, `screens/PlanHome.tsx`): "not free then" now counts only people who answered. The rest "haven't answered". "Most of you are free" shows only when more than half are free, otherwise "Best time so far".
- New tests: `__tests__/walkFaults.test.tsx`.

No booking screen was changed (`Booking.tsx`, `booking/`, `data/booking*`). The result page no longer offers booking on a called-off plan, which is part of M5.

## Tests run

Failed first, before the fixes (the `time-best` wrapper was added first so M9 could fail on its words):

    Tests  7 failed (7)          M1, M5 (3), and M9 failing to find the card
    Tests  3 failed | 4 skipped (7)    M9 again, with the wrapper in place (one of the three still could not find the card: its made-up time range was invalid, and was corrected with the fix)

After the fixes, `walkFaults.test.tsx`:

    Tests  7 passed (7)

All of the plan feature's tests (`src/features/plan/__tests__`):

    Test Files  13 passed (13)
    Tests  181 passed | 2 skipped (183)

`pnpm run typecheck` in `apps/mobile`: clean. `eslint src/features/plan`: clean.

Not run: the full suite, and the tests of the merged offline work (the merge session tests the merged result).

## Done when

- M1, the form shows what was saved and a save keeps the rest: done, tested.
- M5, the result page says Called off with no button that cannot work: done, tested.
- M9, no answer is not "not free", and no "most of you" without it: done, tested.
- Booking screens not touched: yes.
- A test that failed first for each: yes for M1 and M5. For M9, two of the three tests failed on the words; the "another time" test did not reach its words before the fix (see above).
- Tests of changed files and neighbours, type checks: done.

## Known limits

- Not looked at in a browser or on a phone.
- An expired plan's result page was not part of M5 and is unchanged: it can still offer "Open the plan again", which the server refuses (only a decided plan can be opened again).

## What is left

Nothing for this task.

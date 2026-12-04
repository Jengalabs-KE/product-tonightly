Status: finished
Model and effort I ran as: sonnet, medium
What I did: Tilly's pick card now shows Book when the answer carries a booking action; the Ask screen wires `openBookFromOption` and mounts one `BookingSheetHost` (the card no longer mounts its own).
The sheet drops personal reasons when it belongs to a plan (`visibleReasons`, in `plan/booking/item.ts`; a reason is passed as `{ text, personal: true }`).
New tests render the real entries: the Ask screen's card, `PlaceScreen`, the plan filter and the one-host rule.
Files changed: apps/mobile/src/features/ask/components/OptionCard.tsx; apps/mobile/src/features/ask/AskScreen.tsx; apps/mobile/src/features/ask/__tests__/screen.test.tsx; apps/mobile/src/features/plan/booking/{item.ts,index.ts,Sheet.tsx}; apps/mobile/src/features/plan/__tests__/sheet.test.tsx; .handover/pui19-fix1.md
Wiring files touched: AskScreen.tsx (onBook handler + the one host). TurnView.tsx needed no change: its handlers already spread `onBook` through.
Tests run and result:
- `pnpm lint` (apps/mobile): pass, no output.
- `pnpm typecheck` (apps/mobile): pass, no output.
- `timeout 900 pnpm exec vitest run src/features/ask/__tests__/screen.test.tsx src/features/plan/__tests__/sheet.test.tsx src/features/plan/__tests__/screens.test.tsx`: `Test Files 3 passed (3)` / `Tests 69 passed | 2 skipped (71)` (the 2 skipped are the shots block, run only with SHOTS_HTML).
- `timeout 900 pnpm exec vitest run src/features/ask`: `Test Files 5 passed (5)` / `Tests 85 passed (85)`.
- Setup: `pnpm install --frozen-lockfile --config.strict-dep-builds=false` was run by the first vitest call itself; then `pnpm build` in packages/{analytics,fixtures,geo,huddle-engine,ranking}.
Self-check against the brief:
- Book on a Tilly place card, drawn as the Ask screen draws it, opens the sheet filled in: test "Tilly's pick card, as the Ask screen draws it..." in ask/screen.test.tsx renders `AskScreen`, taps `book-this`, finds `booking-venue`. Also a card-level test in sheet.test.tsx (reason is the card's line).
- No booking action or an event shows no Book: sheet.test.tsx "a place with no booking action, and an event, show no Book" (an event with a `request_table` action still shows none); screen.test.tsx "an event pick has no Book on it".
- One host; a card added while the sheet is open keeps what was typed: sheet.test.tsx "one host serves the screen..." (types a name, mounts a second card, one sheet, name kept).
- Sheet opens filled in from a place page by tapping Book on `PlaceScreen`: sheet.test.tsx "rendering PlaceScreen and tapping Book...". From It's on: the existing end-to-end test, unchanged.
- Nothing sent without the tap; nothing queued offline; refusals with reason and self route; reasons match the card's: existing sheet.test.tsx tests, unchanged and passing.
- From a plan no personal reason shows: new test "from a plan the sheet drops a personal reason; on its own it keeps it".
- Built-screen tests unchanged and passing; lint and typecheck pass: counts above. The old "Q11" describe in sheet.test.tsx was rewritten (it is this feature's own test file): its "turn it on" case now gives the option a `request_table` action, because Book now needs one.
- Shots: not retaken. The sheet itself did not change; only the Tilly card gained a Book button, and the card is not in the 16 shots. Existing 16 PNGs in `.shots/pui19/` stand.
- Hand-over `Status: finished` and pushed: this file.
Findings:
- 1 (major, brief's "Done when"): answered by tests through the real entries listed above; no code fault.
- 2 (major): fixed. Book shows on Tilly's pick card when the option is a place with `request_table`, `book`, `message_venue` or `call_yourself`; it opens the sheet with `openBookFromOption`.
- 7: fixed. `PlaceScreen` is rendered and Book tapped. The plan filter is in `plan/booking/` (`visibleReasons`, used by the sheet's venue card) and tested.
- 11: fixed. One `BookingSheetHost` in `AskScreen`; none in the card.
Known limits:
- Book is on the big "My pick" card only, not on the smaller `OptionRow` rows (the row has no button area today).
- `visibleReasons` removes a reason only when the caller flags it `personal: true`. Today It's on passes only the Huddle's group reasons, and the place page and Tilly pass the person's own, so nothing is flagged yet. A future caller that builds plan reasons from personal data must flag them.
- The browser walks (finding 12) were not run: they need the app served in a browser.
What is left or risky: findings 3, 4, 5, 6, 8, 9, 10 and 12 were not fixed, as the brief said.
- 3: `Night.tsx` "Book it" and `Booking.tsx` re-plan still open the full-screen `PlanForm` without `strict` (needs `night/screens/Night.tsx` and `plan/screens/Booking.tsx`, off limits here).
- 4: a plan with no `planDate` leaves `ready` false and says "too close". 5: the queued line promises 9:00am but sends at once. 6: a failed opt-in lookup goes to `CantBook` with no "They said yes / no".
- 8: Tonight's time chips can be in the past. 9: a refusal shows when the person chose "I'll book myself". 10: "It's late" shows in the early morning.
- 12: run `plan/e2e/walk.mjs` and `night/e2e/walk.mjs` before merging.
- `place/sheets.tsx` `BookSheet` is unused; delete it in a later row.

## Founder said
nothing

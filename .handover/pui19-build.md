Status: finished
Model and effort I ran as: sonnet, high
What I did: Moved the built booking form out of `Booking.tsx` into `plan/booking/` (shared state hook, rules, full-screen form) and added the booking sheet with `openBookingSheet(item)` and `<BookingSheetHost />`.
The sheet shows the card's 2 reasons, "How the ask is sent", "What the venue reads", the "Nothing is charged" line and "Send request" as the only send; it has the five refusals/states (too close, queued 9:00am, desk hours, no confirmed number, offline), "can't book through Plansy", and "They said yes / no". Mounted from the place page, It's on and (behind `onBook`) the Tilly card.
Files changed: apps/mobile/src/features/plan/screens/Booking.tsx; apps/mobile/src/features/plan/booking/{Sheet.tsx,PlanForm.tsx,useBookingForm.ts,logic.ts,item.ts,index.ts} (new); apps/mobile/src/features/plan/screens/Result.tsx; apps/mobile/src/features/place/PlaceScreen.tsx; apps/mobile/src/features/ask/components/OptionCard.tsx; apps/mobile/src/features/plan/__tests__/{sheet.test.tsx (new),harness.tsx}; .shots/pui19/ (16 png + shoot.mjs); .handover/pui19-build.md
Wiring files touched: none outside the allowed list. (`harness.tsx` now also wraps the v2 theme provider; no existing test changed.)
Tests run and result:
- `pnpm lint` (apps/mobile): pass, no output.
- `pnpm typecheck`: pass.
- `timeout 900 pnpm test`: `Test Files 46 passed (46)` / `Tests 721 passed | 2 skipped (723)` (the 2 skipped are the shots block, run only with SHOTS_HTML). One earlier full run had `src/shell/__tests__/shell-walk.test.tsx` fail under load (1 failed, 720 passed); it passes alone and in the next full run. I did not touch the shell.
- Before my change: `src/features/plan` 46 tests passed; after: all 46 plus 31 new in `sheet.test.tsx`, unchanged. The explore Book-sheet test (`screens.test.tsx` "the Book sheet's website link tracks the tap with the place's ID") passes unchanged.
- Setup: turbo not used; built `packages/{analytics,fixtures,geo,huddle-engine,ranking}` with `pnpm build` so the app tests resolve them (build output is git-ignored).
Self-check against the brief:
- "0.6" (the row's tests): nothing sent without the tap (tests "nothing is sent until Send request", "Not now", It's on test: approvals 0 until the tap); nothing queued while offline (test "offline": button disabled, 0 approvals after the click and after coming back online until the second tap); reasons match the card's (venue-card test on place/Tilly/It's on shows exactly the card's lines; max 2); from a plan no personal reason shows (`reasonsFor` test with `shared: true`; It's on passes only the Huddle's result reasons); each refusal shows its reason and a self route (too close, too close without phone, queued 9:00am, late + too close, desk hours with a Monday table, no confirmed number then They said yes/no recorded); sheet opens filled in from a place page, Tilly's answer (`openBookFromOption`) and It's on (`PlanResultScreen` → "Book it, Tilly"); shots of 3 entry points and 5 states, light and dark, in `.shots/pui19/`.
- Every older test still passes, lint and typecheck pass: see counts above.
- Hand-over says `Status: finished` and is pushed: this file.
Known limits:
- Q11 default taken (Book only on the page): the card has no Book button unless the caller passes `onBook` (`openBookFromOption` is the ready handler). Nothing passes it today, so Tilly's answer reaches the sheet through its place page, or when `TurnView` wires `onBook`.
- With no plan (place page, Tilly's answer, weekend slot) Tilly cannot be asked: the booking port keeps bookings under a plan and has no plan-less send. The sheet then offers only the self routes plus "Plan this with friends", and "They said yes" shows a note that it is not saved (no plan to record it in). I did not invent a fake plan.
- The "queued for 9:00am" and desk-hours rules are in the sheet's wording and refusals, but the local stand-in port (`data/booking.ts`, off limits) sends at once and has no queue; the tracker's "We'll send at 9:00am" line is `pui20`'s. The desk-hours pilot is off by default (`BOOKING_RULES.deskPilot: false`); turn it on with `<BookingSheetHost rules={{...BOOKING_RULES, deskPilot: true}} />`.
- The v2 `Button` has no spinner, `loading` or `testID`: "Sending…" is the label while sending; test IDs sit on wrappers (`send-request`, `message-venue`, `call-venue`, `they-said-yes/no`, `plan-booking`) so the browser walk still finds them, but tests use button names.
- In a plan sheet the selected time chip can sit off-screen in the scrolling row (shots show the first chips).
- Shots are rendered from the test DOM (react-native-web CSS) at 390 wide in Chromium, 2x, tall enough to show the whole sheet; the venue is a made-up "Test Grill" with fixture-style numbers.
What is left or risky:
- `apps/mobile/src/features/plan/e2e/walk.mjs` (lines ~214-225) and `apps/mobile/src/features/night/e2e/walk.mjs` (~144-147): "Book it, Tilly" now opens the sheet over It's on instead of navigating; they still find `plan-booking` and `send-request`, but I did not run the browser walks. Please run them.
- `apps/mobile/src/features/place/sheets.tsx`: `BookSheet` is now unused (the place page uses the new sheet); delete it in a later row.
- `apps/mobile/src/features/ask/components/TurnView.tsx`: to put Book on Tilly's cards, pass `onBook: openBookFromOption` in the handlers (needs Q11 = card buttons).
- `pui14` mounts: render `<BookingSheetHost />` on the weekend page and call `openBookingSheet({ from: "weekend", venue, placeId, day, time, reasons, onPlan })`.
- Live port (B29): needs a plan-less `send`, the queued state, and desk hours as real config.
Blocked on (only if blocked): nothing

## Founder said
nothing

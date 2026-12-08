Round: 1
Findings: 12
Blockers: 0
Majors: 2

Reviewed: `origin/oracle/pui19` at `771d39f1937014a978080391319cad81edbd8d81`, against `origin/main` (merge base `e5260c04`). Diff read: `git diff origin/main...origin/oracle/pui19`. Spec read: `design/PLANSY-UI-EXPLORE-2026-12-03.md` row 133.19 and section 2.6. Hand-over read: `.handover/pui19-build.md`.

## Was round 1 earned?

- Build brief "Done when" with a test per edge case: **no**. Its first line is "0.6", which is the row's `%` column, not its Tests column. See finding 1. The builder worked from the row's Tests column instead, and its self-check maps each of those tests to a named test.
- Builder ran the tests its diff touches, plus typecheck and lint, and pasted the output: **yes, thinly**. Count lines pasted for the full mobile suite (`Test Files 46 passed (46)`, `Tests 721 passed | 2 skipped (723)`). Lint and typecheck are reported as "pass" with no output pasted.
- Self-check and known limits: **yes**, both present and specific.

## Findings

1. [major] `.handover/pui19-build.md` (the build brief it answers) The build brief's "Done when" has no tests. Its first line is "0.6" (the row's `%` cell) where the row's Tests cell belongs ("nothing is sent without the tap; nothing is queued while offline; the reasons match the card's; ..."). By this review's rules a missing "Done when" is a major. The builder recovered by using the row's Tests column, so the code is not at fault. Fix: whoever writes the brief takes "Done when" from the Tests column of row 133.19. The builder needs to change nothing except to answer findings 2 and 7 below.

2. [major] `apps/mobile/src/features/ask/components/OptionCard.tsx:15` and `:78` The sheet never opens from Tilly's answer in the running app. `onBook` is optional and nothing passes it: `AskScreen.tsx` handlers (around line 168) are unchanged. The builder treated Tilly's answer as "the card" under Q11. The spec keeps them apart: section 2.6 says "'Book' on a place page, a Tilly answer, the weekend plan or It's on (and on the card itself only if Q11 says so)". Q11 is about the Explore cards (C1), which have no buttons today. Tilly's `PickCard` already has buttons (Plan this, Get tickets). The row's test "the sheet opens filled in from ... Tilly's answer" passes only because it calls `openBookFromOption` directly. Also, when it is turned on, `canBook` shows Book on any place option and ignores the answer's own actions (`request_table`, `book`, `message_venue`, `call_yourself` in `ask/model/contract.ts`). Fix: show Book on Tilly's place cards by default when the option carries a booking action, and open the sheet with `openBookFromOption`. Mount one `BookingSheetHost` for the Ask screen (see 11). Add a test that renders the answer's card as the Ask screen draws it and taps Book.

3. [minor] `apps/mobile/src/features/night/screens/Night.tsx:238`, `apps/mobile/src/features/plan/screens/Booking.tsx` (re-plan "Book" / "Contact … myself") These paths still open the full-screen form (`PlanForm.tsx`). It runs `useBookingForm` without `strict`, so it skips the sheet's new rules. It has no offline rule ("Nothing was sent", button held), no "We'll send at 9:00am" line, and no desk-hours refusal. The plain 2-hour check is kept. So the same booking gets different refusals depending on where it starts. The Night card's "Book it" is a normal path. Fix: run the full screen with `strict` too, or send these entries to the sheet.

4. [minor] `apps/mobile/src/features/plan/booking/useBookingForm.ts` (`ready`) and `apps/mobile/src/features/plan/screens/Result.tsx` (`day: plan.planDate ?? ""`) `ready` now also needs `!!day`. `Plan.planDate` is nullable (`packages/contracts/src/plans.ts:146`). For a decided plan with no date, the full screen used to offer "Call them" (the too-soon call route). Now every button is disabled. In the sheet it is worse: `""` is not nullish, so there is no fallback day and no Day chips (they are hidden when there is a plan). `tooClose("")` is true, so the sheet shows "It's too close to the time for Tilly to ask", which is false, over a disabled button. Fix: keep the built screen's `ready` rule. In the sheet, show the Day chips when the plan has no date (or start from `item.day`/today), and never show "too close" because a date is missing.

5. [minor] `apps/mobile/src/features/plan/booking/Sheet.tsx` (queued notice) and `useBookingForm.ts` (`send`) The sheet says "It's late. We'll send at 9:00am." Then the tap calls `port.send` at once, with no send time and no queued state. The tracker it moves to says "Request sent on WhatsApp". Spec 2.6: "The request is queued; Cancel request is on screen." The hand-over names this as a known limit (port has no queue; the tracker line is `pui20`'s), but today the person is told one thing and shown another. Fix: pass the queued time with the send (or hold it in the stand-in port as `approved` + queued) so the tracker does not say "sent". At least file it explicitly for `pui20`/B29.

6. [minor] `apps/mobile/src/features/plan/booking/Sheet.tsx` (`Body`: `f.optInFailed` → `CantBook`) When the opt-in lookup fails, a plan's booking goes to "We can't book {venue} through Plansy yet". That is wrong for a lookup error. `CantBook` has WhatsApp and Call buttons but no "They said yes / no", so the outcome of a self booking inside a plan cannot be recorded on this path. The built screen treated a failed lookup as "not opted in" and kept the self route with yes/no. Fix: on a lookup error, use the self routes as the built screen did (with the "no confirmed number" reason), or add yes/no to `CantBook` when there is a plan.

7. [minor] `apps/mobile/src/features/plan/__tests__/sheet.test.tsx:91`, `:123`, `:398` Three of the row's tests do not test the real entry or the real rule:
   - The "place page" test opens the sheet with a hand-built item. It never renders `PlaceScreen` and taps Book, so `placeReasons` and the hours text rewrite in `PlaceScreen.tsx` are not exercised through the page.
   - The Tilly test calls `openBookFromOption` directly (see 2).
   - "from a plan no personal reason shows" passes a hand-written reason list to the sheet, so it only checks itself. Neither the sheet nor `Result.tsx` filters reasons (It's on slices `result.reasons`; `reasonsFor` is tested on its own and is not used by any caller).
   Fix: render `PlaceScreen` and tap Book. Make the sheet (or `openBookingSheet`) drop personal reasons when `item.plan` is set, and test that.

8. [minor] `apps/mobile/src/features/plan/booking/Sheet.tsx` (`SOLO_TIMES`, Day chips) With no plan, "Tonight" offers 5:00pm to 10:30pm whatever the time is. At 9:00pm a person can pick Tonight 5:00pm, and the written WhatsApp message asks the venue for a table in the past. Fix: on today, drop times that have passed (or are under the 2-hour line for Tilly's route). If none are left, hide "Tonight".

9. [low] `apps/mobile/src/features/plan/booking/Sheet.tsx` (`refusal`) The refusal shows even when the organiser chose "I'll book myself". With a venue that has not opted in, they read "We haven't confirmed {venue}'s number by phone yet, so Tilly can't message them" when they did not ask Tilly to. Fix: no refusal line when `item.self`.

10. [low] `apps/mobile/src/features/plan/booking/Sheet.tsx` (queued notice) "It's late. We'll send at 9:00am." also shows between midnight and 9:00am, when "late" reads oddly (for example at 8:00am). Fix: "We'll send at 9:00am." alone, or "early" / "late" by the hour.

11. [low] `apps/mobile/src/features/ask/components/OptionCard.tsx:105` Every card with Book mounts its own `BookingSheetHost`. In the store, the newest host draws the sheet (`item.ts` `registerBookingHost`). If a new card mounts while the sheet is open (an answer still streaming), the sheet moves to the new host and loses what was typed. This is dormant until 2 is fixed. Fix: one host per screen (the Ask screen), not per card.

12. [minor] `apps/mobile/src/features/plan/e2e/walk.mjs`, `apps/mobile/src/features/night/e2e/walk.mjs` "Book it, Tilly" changed from a page change to a sheet over It's on. The browser walks that click it were not run (the hand-over says so and asks for them to be run). Not run here either: they need the app served in a browser. Fix: run both walks before merging, or update them.

## "Done when" of the build, judged

- "0.6" (read as the row's Tests column, see 1):
  - Nothing is sent without the tap: **met**. Tests "nothing is sent until Send request", "Not now closes the sheet and sends nothing", and the It's on test (approvals 0 until the tap). The code agrees: `send` is called only from the Send request button. Opening the sheet calls nothing.
  - Nothing is queued while offline: **met**. Test "offline": button disabled, 0 approvals, and nothing goes by itself when back online. `send` returns early when `strict && offline`.
  - The reasons match the card's: **partly met**. It's on is checked end-to-end against the winner card's two reasons. The place page and Tilly are checked only with hand-built items (7, 2).
  - From a plan no personal reason shows: **not met as a test**. The test only checks its own input, and no code filters (7).
  - Each refusal shows its reason and a self route: **met** in the sheet (too close, too close with no phone, late plus too close, desk hours, no confirmed number with They said yes/no). The queued line is shown but not backed (5). The full screen does not apply these rules (3).
  - The sheet opens filled in from a place page, Tilly's answer and It's on: **partly met**. It's on: met end-to-end. Place page: the button is wired (`PlaceScreen.tsx` `book`) but the test bypasses it. Tilly's answer: **not met** in the running app (2).
  - Every test of the built screen still passes: **met on the builder's evidence** (full mobile run pasted). This review ran only the changed test file, as the review brief asks.
  - Shots of 3 entry points and 5 states: **met**. There are 16 PNGs in `.shots/pui19/` (place, Tilly, It's on; too close, no number, offline, queued, can't book; light and dark).
- Every older test in the packages you touched still passes; lint and typecheck pass: **met on the builder's evidence** for tests and lint. Typecheck was re-run here (see Tests).
- The hand-over says `Status: finished` and is pushed: **met** (`.handover/pui19-build.md` on `oracle/pui19`).

## Rules (CLAUDE.md)

- No secrets, no real personal data, no hard-coded machine paths. Test venues use fixture-style `+2547000000xx` numbers and made-up names.
- No workflow files changed, and `main` is untouched.
- Note, not a finding: the build hand-over says it ran as "sonnet, high". CLAUDE.md rule 4 puts feature builds on Opus. If the brief asked for Sonnet, the orchestrator should check that choice.

## Tests

These ran on a clean worktree at `771d39f`. Install used `pnpm install --frozen-lockfile --config.strict-dep-builds=false`. Then `pnpm build` ran for `packages/{analytics,fixtures,geo,huddle-engine,ranking}`.

- `timeout 900 pnpm exec vitest run src/features/plan/__tests__/sheet.test.tsx` (in `apps/mobile`):
  `Test Files  1 passed (1)` / `Tests  31 passed | 2 skipped (33)`. The 2 skipped are the shots block, which runs only with `SHOTS_HTML`.
- `timeout 900 pnpm run typecheck` (in `apps/mobile`: `tsc --noEmit && tsc -p tsconfig.node.json`): exit 0, no errors.
- Not run: the browser walks `apps/mobile/src/features/plan/e2e/walk.mjs` and `apps/mobile/src/features/night/e2e/walk.mjs`. They need the app served in a browser, and this review was limited to the changed test file. They are not counted as passed (see 12).

Tests: pass
Verdict: fix needed

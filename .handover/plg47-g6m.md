Status: finished
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), effort high. Headless on API credits, no subagents.

What I did: Simple mode is now the first create screen (4 steps, 4 taps to share, "Let Tilly pick", "More options" one tap away), on G3's real plan routes (`createPlan` with `preset`, `updatePlan` mode/lock/headCount, `lockPlan`, votes).
Plan home now says who's waiting on whom, what changed, the head count line and what happens if no one picks. It has one-tap picks, Just pick, open vote, and one plan-card state for each section 4 row that reaches the phone.
The hold sheet (K7 + confirm, release, extend, cancel word for word), booking status in plain words ("Held until 1:20pm", "Table lost"), "Did you go?", the Take nudge and Same again are built. The open vote's old set-up moved under More options and sends `mode: "open"`.

Files changed (all under `apps/mobile/src/features/plan/`, plus this file):
- New: `logic/copy.ts` (all lines), `logic/loop.ts`, `logic/cards.ts`, `logic/simple.ts`, `screens/LoopSection.tsx`, `screens/OpenPlanForm.tsx` (the old New plan form), `ui/cards.tsx`, `data/deskBooking.ts`, `data/deskPort.tsx`, `__tests__/loop.test.ts`, `__tests__/loopScreens.test.tsx`.
- Changed: `screens/NewPlan.tsx` (Simple mode), `PlanHome.tsx`, `Result.tsx`, `Booking.tsx`, `Vote.tsx`, `Pitch.tsx`, `logic/types.ts`, `__tests__/fakePlanApi.ts`, `harness.tsx`, `screens.test.tsx` (two expectations follow the new words and the More options tap), `README.md`, `e2e/walk.mjs`, `e2e/maestro/f04-group-plan.yaml`.
- `git diff --stat c49536d...HEAD` (c49536d is the main this branch was cut from; the local `main` ref in this worktree is stale at bec2148, so `main...HEAD` shows thousands of files): 25 files changed, 2623 insertions(+), 148 deletions(-). Every path is under `apps/mobile/src/features/plan/` or is `.handover/plg47-g6m.md` (the `grep -v features/plan` check printed nothing but the handover line).

Tests run and result:
- `pnpm install --frozen-lockfile`: pass. The workspace packages needed `pnpm --filter "@tonightly/mobile^..." build` once (dist files are not in git), as in the plan README.
- `pnpm --filter @tonightly/mobile typecheck` (`tsc --noEmit && tsc -p tsconfig.node.json`): pass, no errors.
- `pnpm --filter @tonightly/mobile lint` (`eslint .`): pass, no warnings.
- `pnpm --filter @tonightly/mobile test`: pass. `Test Files 36 passed (36)`, `Tests 611 passed (611)` (before the last two tests). The plan folder alone: `Test Files 5 passed (5)`, `Tests 124 passed (124)` (46 B14 tests kept; 78 new, of which 56 in `loop.test.ts`).
- `pnpm turbo run lint typecheck test --filter='...[origin/main]'`: pass. `Tasks: 10 successful, 10 total`, mobile `Test Files 36 passed (36)`, `Tests 612 passed (612)`, EXIT=0.
- Every heavy command ran through the heavy gate. No base failures seen.

Self-check against the brief:
- Simple mode created and shared in 4 steps and at most 6 taps: `loopScreens.test.tsx` "a Simple mode plan is shared in 4 steps and at most 6 taps". It counts every tap (occasion, Next, Use these 3, Share = 4), checks the four step labels are on screen, and checks the `createPlan` body (preset simple, 3 options, no deadline). "Let Tilly pick" = 3 taps (same file).
- More options one tap away and never first: "More options is one tap away and never the first screen". On first render the open set-up (`pitch-limit`, `new-plan-next`) is absent, `more-options` is on steps 1 and 2, and one tap shows the open form. "More options starts the open vote" checks `mode: "open"`.
- Every row of section 4 that reaches the phone has a screen state, one test per row in `loop.test.ts` ("row N: ..."). Rows with a state and test: 1, 2, 3, 4, 5, 6, 8, 9, 10, 12, 13, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 26, 28, 29, 30, 31, 32, 33, 34, 35, 38, 39, 40, 41, 42, 44, 45; row 27 on the pitch screen (`loopScreens.test.tsx` "row 27"). Not on this part, with a stated reason in `NOT_ON_THIS_PART` (`logic/cards.ts`) and a test that the list is exactly these: 7 (fork), 11 (helper request, no read route), 14 (move day, no route), 25 (late joiner's private note), 36 (crew chooser, API), 37 (leave/delete, Settings/API), 43 (guest page, pguest). A test checks rows 1 to 45 are all covered or stated. Rows also rendered on the real screens in `loopScreens.test.tsx`: 15 (Same again), 20 (too few, call-off asks first), 22 (Did you go), 29 (Stop holding, then "Table released"), 30 (Table lost with next place, call and walk-ins), 27 (list full), plus the Take nudge and booking words. The other rows are tested as pure card states over the same `cardsFor` the screens call.
- Hold sheet shows K7 and the later messages word for word: `loopScreens.test.tsx` "the hold sheet shows K7 and the later messages word for word" asserts the literal K7 line ("Confirm by 1:20pm") and the hold, confirm, release and extend texts on the real sheet; `loop.test.ts` "the hold sheet, word for word (31a)" asserts all five including the cancel wording, and that no message promises payment.
- No screen names a person behind a Pass, a Can't, a budget or a re-pick ask: `loop.test.ts` "no line names a person behind a Pass, a Can't, a budget or a re-pick ask": renders every card and the private-count lines with named members in the plan and checks no name appears; the count functions take numbers only. "Waiting on" names only members who have not answered.
- Booking status in plain words for held, lost and confirmed: `loop.test.ts` "booking status in plain words" ("Held until 3:20pm", "Table lost", "Confirmed by you at 7:30pm. You haven't been charged."), plus a test that every `BookingState` in G4's contract (imported from `packages/contracts/src/bookings.ts`) has its own words. Screen version: `loopScreens.test.tsx` "the booking screen reads held, lost and confirmed in plain words".
- No file outside features/plan changed: the diff stat above.
- Offline vote queue kept: "a pick made offline stays on screen and queued, and sends when the phone is back" (Simple picks) and B14's own offline tests still pass.
- Pushed: no push (server, headless; the brief says commit). Committed on `oracle/plg47-g6m-a1`.

Known limits:
- G4's self-booking routes (`planBooking`, `askDesk`, `checkInBooking`, `answerSelfBooking`) are written but not mounted in `apps/api/src/app.ts` and not exported from `packages/contracts/src/index.ts`; neither file is mine. So the phone cannot call them yet. `data/deskBooking.ts` is a port with the contract's shapes and a stand-in; a live port replaces it in `data/deskPort.tsx` only. In a release build the port says "not available" and the hold button, Stop holding and "Did they say yes?" are hidden (nothing is faked). The hold tap does not yet record a `createApproval`/standing approval; that needs G4's gate on the phone.
- Hold, confirm, release, extend and cancel wording is mine, written to match docs/product/07's hold line (it fixes only the hold text). G7's templates must use the same words or this file changes: all in `holdMessages` in `logic/copy.ts`.
- No routes yet for: Can't (plan_cants), re-pick asks, guest Can't, "One limit is hiding places" counts, "None of these work for me" (private note), move to another day, fork, helper asks, "Set head count" send-to-venue (T25 text), the plan-changes log. The cards for rows 23, 26, 42 exist and show from counts, but nothing feeds the counts today; their action buttons are hidden unless the screen can do them. "What changed" is worked out on the phone from what it saw last, not from `plan_changes`.
- "Let Tilly pick" uses the first place the app finds (`searchPlaces`) and makes a shape D plan; the API stores the reason `organiser_pick`, not `concierge_pick`, so the line "Plansy's pick, confirmed by …" comes from the phone's copy only.
- Plan shapes B and C (time slots, "when?" plans) are not built. The open form has no slot picker, so "each plan shape created in under 30 seconds" is not tested for them; shapes A and D (Simple, Tilly pick) are 4 and 3 taps.
- Swipe (screen 28) is unchanged apart from sharing the Vote screen's lines; "re-skinned" is the shared words, "Your vote is in" and Just pick, not a new visual design.
- Simple mode shows pick counts after your own pick (GD-10, "totals after your own vote"). The open vote screens keep decision 4's 3-voter rule (B14's tests).
- Not checked in a phone-size browser or on a simulator (the walk needs the real API and a database; I only updated the walk and Maestro steps for the new first screen). Tests are jsdom on the in-memory plan API, answers checked against the contract.
- Kit changes wanted (not made, outside this part): `Card` and `Chip` take no `testID`; there is no empty-circle icon (I used `plus` for an unticked option).

What is left or risky:
- The integrator must mount `selfBookingRoutes` and export `bookings.ts`, then swap `data/deskPort.tsx` for a live port; until then the hold and desk states only show in dev/test builds. After that, record the hold tap with `createApproval`.
- `holdOffer` encodes K6 (09:00 to 21:00 for K7) and desk hours K24 (Thu to Sun, 10:00 to 21:00 for the table); if the desk hours change, change `logic/loop.ts` only.
- The shared stack has no live G3 loop data on the phone yet; the in-memory fake (`__tests__/fakePlanApi.ts`) mirrors the contract but not the engine's winner rules.

Blocked on (only if blocked): not blocked.

## Founder said
nothing

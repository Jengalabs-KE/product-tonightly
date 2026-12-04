Round: 1
Findings: 19
Blockers: 0
Majors: 1

Reviewed: the whole task against main, `git diff origin/main...origin/oracle/plg47` (merge base c49536da, tip 738208c0; 28 files: 24 under `apps/mobile/src/features/plan/`, three hand-overs and the old report). Commits: the build (part g6m, up to ca014d6e), the old review rev1, and fix1 (`git diff c06b7ed5 738208c0`: cedd372 and its merge 738208c). Spec: `plan/12-group-loop-build-out.md` 1.0 to 1.10, 2.1 to 2.6, 3, 4, 5.2, 5.3, 7.2 (G6). Hand-overs read: `.handover/plg47-g6m.md`, `.handover/plg47-fix1.md`, `.handover/plg47-rev1.md`. Reviewer: a fresh session that did not write this code.

Round 1 earned (decision 144 (6)): yes.
- The build's "Done when" is in the brief, with a test per edge case.
- `.handover/plg47-g6m.md` has the full mobile run pasted (typecheck, lint, `Test Files 36 passed (36)`, `Tests 611 passed (611)`, and the turbo run `Tasks: 10 successful, 10 total`).
- It has a self-check against each acceptance line and a list of known limits.
- The limits are true. G4's routes are still not mounted in `apps/api/src/app.ts` or exported from `packages/contracts/src/index.ts`, on the branch and on `origin/main`. Shapes B and C are not built. Rows 7, 11, 14, 25, 36, 37 and 43 have no route. One limit is wrong: "nothing is faked in a release build" does not hold for "Yes, we went" (finding 3).

Old majors (Part A, not counted as findings):
- Old major 1 (`holdOffer` inside 2 hours): fixed by fix1. `logic/loop.ts:102` returns `too_late` when `table - confirmBy < 2 * HOUR`. The 2 hours are measured from K7. That is the right moment: K7 is the last time the agent sends anything for the hold (the confirm or the release), and the first send comes earlier. Exactly 2 hours before the table is allowed ("not inside 2 hours"). New test `loop.test.ts` "plan/12 1.6 worked example" covers all three columns: made 1pm (K7 3:20pm, Yes), made 4pm (K7 5:50pm, Yes) and made 6:30pm (K7 7:10pm, No, `too_late`). It passes here.
- Old major 2 (hold sheet "word for word"): partly fixed. Still open, now minor (finding 2).
  - No real user can be misled now. In a release build the desk port is not available (`data/deskPort.tsx:7-8`), so the hold button never shows (`screens/LoopSection.tsx:237` needs `desk.available`) and the sheet cannot open.
  - The stand-in `TNL-` code cannot reach a venue. `holdRef` is used only for the sheet's text and the in-memory stand-in record (`data/deskBooking.ts:55,70`). Nothing calls the API or WhatsApp with it. In dev and test builds the sheet says "Test mode: nothing is sent".
  - In dev the code does look real. It has the server's shape, and the Booking screen shows "Reference TNL-…" with no test-mode note (`screens/Booking.tsx`, `DeskStatus`).
  - The rule itself is still not met. plan/12 2.4 and the G6 acceptance say the sheet shows each later message word for word. The sheet now calls them "drafts", and the cancel template still differs from 2.2. The test compares the phone's strings with themselves.
- Old major 3 (walk-in card on a `booked` plan): fixed by fix1. `logic/cards.ts:162` now needs `status !== "booked"`, and walk-ins sit inside the `locked`/`booking`/`booked` block only. So open plans, `happened`, `cancelled` and `expired` never show them. `locked` and `booking` show them from 2 hours before the table, which is K13.
  - On the other phones in the group (no booking record): a `booked` plan shows no walk-in card. A `booking` plan shows "No table yet", which is true, since there is no table until the venue says yes.
  - New test `loop.test.ts` "row 21 (K13): a booked plan with no booking view on this phone shows no walk-in card" passes.
  - The same root cause (the booking record lives on one phone only) still shows in one other place: finding 4.
- Old major 4 (consumer web plan form, `apps/web`): OUT OF SCOPE. It belongs to the held web part g6w. Not a finding, not counted.

Findings:
1. [major] apps/mobile/src/features/plan/screens/NewPlan.tsx:126-129 (with :134-136 and :239) "Let Tilly pick" locks the plan on a place nobody has seen, and the shared message hides it.
   - It takes `places[0]` even when the organiser unticked that place, and creates a shape D plan, locked at once.
   - The caption promises "you tap to confirm", but the only tap comes before the pick. So "Plansy's pick, confirmed by you" is not true. plan/12 1.0 says the concierge proposes one place and then the organiser's tap locks it.
   - Step 3 then shares `inviteMessage`. That message does not name the place, and it says "Say if you're in and vote" on a plan that takes no votes.
   - Real case: the organiser unticks place A, taps "Let Tilly pick", and shares. The plan is locked on A, and friends get a link with no place and an invitation to vote.
   - The test (`loopScreens.test.tsx` "Let Tilly pick … in 3 taps") checks only the tap count and `shape: "rsvp"`.
   - Fix: pick from the places that are still ticked. Show the pick with one confirm tap before `createPlan` (still within 6 taps). Share a message that names the place and says "Say if you're in". Add a test for each.
2. [minor] apps/mobile/src/features/plan/logic/copy.ts:236-257 and ui/cards.tsx:48 (old major 2, what is left) The hold sheet does not show the later messages word for word, which plan/12 2.4 and the G6 acceptance line require.
   - It calls them "drafts", and says "the reference and times are filled in when the desk sends them" while it shows a reference and times.
   - The cancel text differs from plan/12 2.2 ("Wanjiru's table for 6 tonight at 8:00pm, ref …, is no longer needed. Sorry, and thank you."). The hold text drops "today" and shows "8pm" where 2.2 has "8:00pm".
   - The texts and the `TNL-` code are made on the phone (`holdRef`, also shown as "Reference TNL-…" on the dev Booking screen). No real user can reach this today, since release hides the hold.
   - Fix, before any live desk port: put the templates in one place both sides read (G4/G7, `packages/contracts`), worded as 2.2, and take the code from the booking. Until then, make a live port that does not supply the texts hide the hold, so phone-made drafts can never sit beside real sends. Keep this G6 acceptance line open in the tracker.
3. [minor] apps/mobile/src/features/plan/screens/LoopSection.tsx:89 and :114 "Did you go?" → "Yes, we went" is offered in a release build, where the desk port is not available.
   - `desk.checkIn` on the stand-in only pushes to an in-memory list. Nothing reaches the server, the plan never becomes `happened`, and the card comes back the next time the plan opens.
   - The card says "Every night out counts". The hand-over says release builds fake nothing.
   - Fix: hide `went` and `didnt_go` when `!desk.available`, as "Did they say yes?" already is, or use a real plan route once one exists.
4. [minor] apps/mobile/src/features/plan/logic/cards.ts:177-181 The "It's on" card offers the organiser "Book it" on a `booking` or `booked` plan whenever this phone has no booking record (another device, or after a restart: both ports are in memory).
   - That invites a second attempt, against T7 (one active attempt per plan) and the `booked` state.
   - Today the server plan cannot reach `booking` or `booked` from the phone alone, since the G4 routes are not mounted. Once they are, this shows on every second device.
   - Fix: offer `book` only when `plan.status === "locked"`, and add a test with a `booked` plan and no booking view.
5. [minor] apps/mobile/src/features/plan/logic/cards.ts:151 "Did you go?" shows from 3 hours after the table. K20 says "We're here" at the table time and "Did you go?" at 10:00 next morning, and no "We're here" card exists. Fix: follow K20 (10:00 the next morning), and add "We're here" from the table time or list it in the known limits.
6. [minor] apps/mobile/src/features/plan/logic/cards.ts:202 Every open Simple-mode plan shows the organiser "The group is leaning to X (0 In). Pick another place anyway?" even when nobody has picked. That is a confusing line, and it asks before the organiser chose anything. Fix: show the "Just pick" hint without the lean line when the leader has no picks, and use `justPickAsk` only on the sheet, against a real pick.
7. [minor] apps/mobile/src/features/plan/logic/loop.ts:93 (and cards.ts:64) `holdOffer` and the open-plan cards still treat `draft` as open. T22 allows a hold only on an open plan, or on a locked shape D plan. Fix: drop `draft`.
8. [minor] apps/mobile/src/features/plan/logic/copy.ts:16 and :109 "More options" still says "vote In, Maybe or Pass", and the "what changed" line says "In, Maybe or Pass on each place". plan/12 1.0 and 1.5 cut Maybe from the open vote. Fix: "In or Pass".
9. [minor] apps/mobile/src/features/plan/screens/Result.tsx:137 works out K7 as cutoff + 20 minutes instead of `holdConfirmBy(plan)`. On a shape D plan (K7 comes from K4), "Held until …" loses its time. Fix: use `holdConfirmBy`.
10. [minor] apps/mobile/src/features/plan/logic/cards.ts:116 `needs_info` shows "The venue asked for money". In `bookingWords` (copy.ts:174) the same state reads "Waiting for the venue", and it means a question, not a deposit. Fix: show the money card for `deposit_info` only.
11. [minor] apps/mobile/src/features/plan/logic/cards.ts:134-135 with screens/LoopSection.tsx:90 Row 9 asks "Keep it or cancel it?", but `cancel` is allowed only when there is no booking. With a confirmed table only "Keep it" shows. Fix: route Cancel to the 2.5 cancel text, or reword the line until the cancel route exists.
12. [minor] apps/mobile/src/features/plan/screens/LoopSection.tsx:108 "Take over" calls `desk.stopHold` on an agent request. The card then says "Table released. We let X know we no longer need the table", although the request was only withdrawn (T7, row 34). Fix: a withdraw call that ends in `withdrawn`.
13. [minor] apps/mobile/src/features/plan/screens/LoopSection.tsx:131 Plan home's "Just pick" ignores the count of unsent votes from `q.flush()`. Vote.tsx (its new `justPick`) refuses to go on while the organiser's own votes are unsent. Fix: the same check.
14. [minor] apps/mobile/src/features/plan/screens/LoopSection.tsx:182 The "may we confirm by X instead?" text fixes X at K7 + 30 minutes. plan/12 2.4 says the organiser chooses X on a second sheet. Fix: leave X blank on the first sheet and say that the organiser picks it.
15. [minor] apps/mobile/src/features/plan/logic/loop.ts:115-116 The whole-group lock prompt uses `headCountOf`, which falls back to the number of people in. So the clause fires without a head count set by the organiser. T3 says "the head count the organiser set". Fix: require `plan.loop.headCount` for that clause.
16. [minor] apps/mobile/src/features/plan/logic/loop.ts:17, logic/copy.ts:37-42, data/deskBooking.ts:155 Every clock, K6 and K24 check is fixed to Africa/Nairobi, and `viewOfLocal` assumes UTC+3. The app is built to work worldwide. A plan in another city gets wrong hold windows, desk hours and times on screen. Fix: take the zone from the plan's city (or the place), and keep Nairobi as the default only for the pilot.
17. [low] apps/mobile/src/features/plan/logic/copy.ts:64 A friend who has not answered reads "Everyone is waiting on your pick." That is not true, and it pushes. Fix: "Pick the one that works for you."
18. [low] apps/mobile/src/features/plan/logic/loop.ts:148 The `place_added` condition is written twice, with mixed `&&` and `||`. Fix: one clear condition.
19. [low] apps/mobile/src/features/plan/logic/copy.ts:254 The hold sheet's "Nothing is sent without you" line says the tap lets us send only "the confirm and the release". The sheet also shows the cancel wording that the still-on check (K14) sends by timer (plan/12 2.3: "on the hold sheet, with the cancel wording that would be sent"). So the line understates what may go out. Fix: name the K14 release in that line.

Rules and privacy: no line names a person behind a Pass, a Can't, a budget or a re-pick ask. The count-only helpers and the name test hold. "Waiting on" names only invited members who have not answered, and only to the organiser. No personal data, secrets, hard-coded paths or workflow changes are in the diff. No file outside `apps/mobile/src/features/plan/` changed apart from the hand-overs and this report. `main` is not touched.

Tests run (this session, on 738208c0, after `pnpm install --frozen-lockfile --config.strict-dep-builds=false` and `pnpm --filter "@tonightly/mobile^..." build`):
- `timeout 900 pnpm exec vitest run src/features/plan` in apps/mobile: `Test Files  5 passed (5)`, `Tests  126 passed (126)`.
- `timeout 900 pnpm --filter @tonightly/mobile typecheck`: exit 0, no errors.
- `src/features/party/__tests__/screens.test.tsx`:
  - On this branch: `Tests  3 failed | 7 passed (10)`.
  - On a clean `origin/main` (86ccbc8): `Tests  10 passed (10)`.
  - Cause: main commit 78b8872 ("Fix the dated party screen tests …") pins the clock in that test. The tests failed because the dates in them are now in the past. This task's diff does not touch the party folder or the plan files it imports (`logic/time`, `logic/invite`, `ui/parts`). Not a finding. The failure goes away when the branch takes main.
- Not run: lint, the full suite, the browser walk and Maestro (they need the API, a database and a simulator). No CI.

Tests: pass
Verdict: fix needed

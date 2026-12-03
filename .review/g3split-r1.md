# G3 parts plan: review

Date: 4 Dec 2026
Kind: fresh review, round 1
Verdict: **FIX NEEDED**
Blockers: 0
Majors: 5
Minors: 11

Under review: `plan/G3-PARTS.md` and `.handover/g3split-plan.md` on `oracle/g3split` at `9ac932c4`. Checked against the brief (`g3split-brief.md`, "What plan/G3-PARTS.md must hold" and "Done when"), `plan/12-group-loop-build-out.md` (1.0 to 1.10, 5.3, 6, 7.1 to 7.3, 11), `docs/REAPER-ROUND-3-2026-11-30.md`, `plan/13-mvp-and-phases.md` (B52, V2, V7), and the code on `origin/main` at `ad6fffae`, `origin/oracle/g2schema-mac` at `6bb9afc3`, `origin/oracle/plg3c` at `b7f709cd` and `origin/oracle/plg3e` at `4fc15def`. Line numbers below are lines of `plan/G3-PARTS.md` unless a file is named.

## What holds

- **The two silent faults are real.**
  - U1 (line 576): `apps/api/src/modules/plans/loop.ts:23` puts `plan_rsvp_by` in `LOOP_TIMERS`, and `loop.ts:206` schedules it on every live shape D plan. `TIMER_JOBS` (`apps/api/src/worker/handlers.ts:111-115`) has only `plan_deadline`, `plan_nudge` and `plan_lock_confirm`. The sweep picks only kinds in that list (`apps/api/src/worker/worker.ts:56-60`, `kind = any(${kinds})`). So the K4 timer is never fired and stays pending. `apps/api/test/contract/plans-lifecycle.test.ts:92` checks only that it is scheduled.
  - U2 (line 577): `loop.ts:255-256` writes `plan_place_changed` and `loop.ts:372-373` writes `plan_lock_prompt`. Neither is in `services/notify/src/catalogue.ts` (plan types at lines 75-85). `services/notify/src/service.ts:218-221` marks a row of an unknown type `failed`, `last_error = 'unknown type'`. The lifecycle test (`plans-lifecycle.test.ts:222`, `:321`) only checks that the row exists.
- **No start-now part needs a G2 change.** Checked on `origin/main`: `plans.status` allows `expired` (`20261130100400_b08_05_crews_plans.sql:53-54`); timer kinds `plan_rsvp_by`, `walkin_offer`, `plan_expire`, `weekly_prompt` are allowed (`20261204130100_g2_02_holds_approvals.sql:281-283`); `plan_slot_answers` has a member key and a guest key (`g2_01:287-288`), so plg3s1 can store guest answers; `then_note`, `parent_plan_id`, `repeat_of_plan_id`, `crews.usual_day` and `link_reset_at` exist (`g2_01:20-60`); `visits.evidence` allows `self` (`b08_07:124`); `private.tracking_plan()` is defined only in `20261130120000_b32_warehouse.sql:37`, so plg3p1 replaces the right body. None of the 15 needs an unmerged branch, except plg3f (M1).
- **Sums and order.** Start-now sizes add to 12.5 days, all parts to 22, the eight Phase 2 parts of D6 to 7.5. Every part is 0.5 or 1 day; no cell is empty. No part depends on a later one and there is no cycle (plg3h after plg3m4, plg3s3 after plg3s2, plg3j after plg3c-m, plg3p2 after plg3p1, plg3n1, plg3i and plg3t).
- **Status table claims checked:** `evaluateLoop` returns at once on `vote` (`loop.ts:360`); `cancelPlan` stops only `plan_deadline` and `plan_nudge` (`plans/routes.ts:240-252`); `reopenPlan` refuses anything but `locked` and deletes every vote (`votes/routes.ts:217`, `:224`); `updatePlan` refuses the head count after the lock (`requireOpen`, `plans/routes.ts:176`); `removeMember` passes the role to the first joiner (`plans/routes.ts:369-375`); `checkInBooking` ends the plan with no `visits` row (`bookings/self/routes.ts:358-359`); the night routes write only `plan_night` (`night/routes.ts:50-75`); `pitches` has no guest column.
- No AI vendor or model names in either file. Plain English throughout.

## Blockers

None.

## Majors

**M1. plg3f will clash with `oracle/plg3e`, which is now built (lines 141, 311-322, 520, 543).**
Line 141 says `oracle/plg3e` has no commits. It now has its build merged (`4fc15def`, commits `cdc3c040` and `577e5579`): `apps/api/test/scenarios/sc-19.test.ts:90` holds `it.fails("the organiser is told which shared setting to loosen")`. plg3f makes that behaviour real. If plg3e merges first, plg3f turns that `it.fails` green and the api tests fail; if plg3f merges first, plg3e's merge fails the same way. plg3f's file list does not name the file.
Fix: line 141, replace "No commits pushed ... must follow" with "Built (`4fc15def`), not merged. Its `apps/api/test/scenarios/sc-19.test.ts` has an `it.fails` for the row 19 line. plg3f waits for its merge". Move plg3f from "Start now" to "Next" (section 2 and the table at lines 506-523: 14 parts, 12.0 days; fix line 11 to match). In plg3f add `apps/api/test/scenarios/sc-19.test.ts` to Files and the test line "the row 19 `it.fails` in `sc-19.test.ts` turns into a plain test"; Other dependencies: "`oracle/plg3e` merged"; line 543 Waits for: "`oracle/plg3e` merged, D3 (K2 half)".

**M2. Parallel parts will invent their own notification type names (lines 158, 175-178, 186, 231, 303, 339, 445).**
plg3n1 is the only part that edits the notify catalogue, and its list (line 158) names only two type ids (`plan_lock_prompt`, `plan_place_changed`). The producers run beside it or after it: plg3t (K4 prompt), plg3r ("keep or cancel?" of 2.7, not in plg3n1's list at all), plg3x (table lost), plg3l (the private "a limit hides most places" ask, not in the list), plg3m3 (weekly prompt), plg3h (helper request), plg3s2 and plg3s3. Each will pick its own string, and any mismatch repeats U2: rows end `failed`, `unknown type`, while every test that checks only the row still passes.
Fix: in plg3n1 (line 158) replace the prose list with a table of fixed type ids, each with its producer part, capped or not, and live states. For example: `plan_lock_prompt` (plg3n2, T3 and T4), `plan_place_changed`, `plan_rsvp_prompt` (plg3t, K4), `plan_keep_or_cancel` (plg3r), `plan_table_lost` (plg3x), `plan_limit_check` (plg3l), `plan_helper_request` (plg3h), `plan_repick_ask` and `plan_repick_answer` (plg3s2), `plan_quick_repick` (plg3s3), `crew_weekly_prompt` (plg3m3). In each producing part add one line: "Writes only the type ids of plg3n1's table". Add to plg3n1's tests (`services/notify/test/config-catalogue.test.ts`): "every type id the API writes is known", from one shared list in `packages/contracts/src/notify.ts`.

**M3. plg3g2 and plg3i both build "We're here ends the plan" (lines 199-203, 210, 217, 525).**
plg3i creates `apps/api/src/modules/plans/happened.ts` (`markHappened`). plg3g2 also makes a guest's "We're here" end the plan (line 217), and plg3g2 is in the first wave (line 525) while plg3i comes later. Two builds will write two ways to move a plan to `happened`, with different timer and event handling (plg3p2 later hooks only `happened.ts`, line 368).
Fix: take the guest's "We're here" out of plg3g2 (line 210 "and tap 'We're here'", line 212 "'We're here'", line 217 second half) and put it in plg3i: add `apps/api/src/modules/guests/routes.ts` to plg3i's Files and the test "a light guest's 'We're here' ends the plan with no `visits` row" in `apps/api/test/guests/guest-rules.test.ts`; add plg3g2 (and plg3s1, plg3w, plg3k for `guests/routes.ts`) to plg3i's "Must not run beside", and plg3i to theirs. Update line 34 and line 620 to "plg3i".

**M4. plg3m1 (move) does not move the timers that plg3t adds (lines 171, 241, 525).**
plg3t adds K13 and K22 and sets them "by `lockLoop`" (line 171). plg3m1 moves a live plan, `locked` and `booked` included, and resets only K1 and K2 (line 241). Run side by side (both are in the first wave), a plan moved to tomorrow keeps tonight's K13 and K22 and expires 48 hours after the old time. K4 on shape D is in the same position.
Fix: plg3t (line 171): "every loop timer, K13 and K22 included, is set by `scheduleLoopTimers` from the plan's time, so any time change resets them". plg3m1: Other dependencies "plg3t merged"; Files: call `scheduleLoopTimers` after the move; Tests: "a `locked` plan moved a day has its K13 and K22 (and K4 on shape D) moved with it". At line 525 take plg3m1 out of the first wave ("then plg3m1, after plg3t").

**M5. K20 is in G3's scope and missing from the document.**
`plan/12` 7.1 (plan/12 line 561) gives G3 "timers K1 to K5, K9, K13, K16 to K18, K20, K22, K23". K20 (plan/12 line 208) is "We're here" on the reminder at the table time, and "Did you go?" at 10:00 next morning. `plan/G3-PARTS.md` never names K20. Part of it is on main outside G3: `apps/api/src/modules/takes/didyougo.ts` (the in-app "Did you go?") and `services/notify/src/producers.ts:132`. The table-time "We're here" reminder has no owner.
Fix: add a row to 1.2 after line 82: "K20 'We're here' at the table time and 'Did you go?' next morning | Partly | 'Did you go?': `apps/api/src/modules/takes/didyougo.ts`, `services/notify/src/producers.ts` (on main). The table-time reminder with 'We're here': **plg3n2**". Add to plg3n2's tests (line 359): "at the table time each person who is in gets one reminder with 'We're here', outside the cap". Add "K20 | built in part; plg3n2" to section 5.

## Minors

1. **U1 and U2 have no line numbers (lines 576-577).** Add them: U1 `loop.ts:23`, `loop.ts:206`, `handlers.ts:111-115`, `worker.ts:56-60`; U2 `loop.ts:255-256`, `loop.ts:372-373`, `services/notify/src/service.ts:218-221`. Build sessions are briefed from this table.
2. **plg3t does not need to touch `bookings/self/routes.ts` (lines 171, 178, 179, 206).** `changeBooking` is already exported (`apps/api/src/modules/bookings/self/routes.ts:126`). Drop the file from plg3t's Files, drop "G4 owner agrees to the one-line export" (line 178), and drop the plg3t and plg3i run-beside pair (lines 179, 206).
3. **plg3d is in the first wave but waits for an open question (lines 258, 525, 538, 590).** U15 blocks it, but U15 is not in the decision table. Add D9 "Where the 'Let Tilly pick' proposal waits before the tap: a `draft` plan, or nothing stored until the tap" to 4.2, point line 538 to D9, and take plg3d out of the first wave at line 525 until D9 is answered.
4. **D5 is already settled by the spec (line 602).** `plan/12` 1.4 (plan/12 line 159) and scenario row 8 (plan/12 line 473, "Opens the link late ... one tap in") let anyone who opens the link late tap in. Reword D5 as "Confirm: guests may join a decided plan by link, as 1.4 and row 8 say (the guest routes refuse it today)", or drop it and let plg3g2 follow the spec.
5. **D6 is largely settled by `plan/13` (line 603).** V2 and V7 say "Full in beta" (plan/13 lines 33, 38), plan/13 line 71 says every item pushed later "is back in this version", and B52's title (plan/13 line 151) names slots, re-pick and helper. Reword D6 to the real question: "order only: build the Phase 2 parts after stage A, or with the rest", and cite those lines.
6. **"Waits for nothing" is wrong for three parts (lines 201, 231, 339, 534, 536).** plg3i's test "stops K22" (line 201) needs plg3t's K22; plg3x's test "the push outside the cap" (line 231) needs plg3n1; plg3l's private ask (line 339) needs a type from plg3n1. Set line 534 to "plg3t", line 536 to "plg3n1", and plg3l's row to "plg3t, plg3n1".
7. **Run-beside is not symmetric for `updatePlan` (lines 234, 297).** plg3m2 lists plg3x, but plg3x does not list plg3m2. Add plg3m2 to line 234.
8. **T10 from `booked` is not covered (lines 33, 186, 190).** `plan/12` T10 (plan/12 line 128) allows re-open from `locked` and `booked` (a confirmed table cancelled first by 2.5). plg3r tests only `locked` and `booking`. Add to plg3r: "re-open from a `booked` self-route plan gives the cancel text first; with an agent booking it refuses until G8", with one test line.
9. **plg3g2 and plg3x are each more than a day (lines 208-234).** plg3g2 holds eight behaviours (named guest, "they know", remove, approve, reset link, chip claim, late join, "We're here"); plg3x holds four rules and two new routes. After M3, split plg3g2 into plg3g2a (organiser tools: add, "they know", remove, approve, reset) and plg3g2b (chip claim, late join), and split plg3x into plg3x1 (hold offer, K7, K8, head count after the lock) and plg3x2 (T25: "They cancelled on us", "Problem at the door"), 0.5 to 1 day each.
10. **plg3m1 sets people back to "asked" (line 241).** There is no such state: `plan_members.state` is `invited`, `in`, `maybe`, `out` (`b08_05_crews_plans.sql:82`) and `plan_guests.state` is `invited`, `in`, `out` (`g2_01:112`). Write "set back to `invited`".
11. **Branch states are out of date (lines 133, 139, 142).** `oracle/plg3c`'s targeted check has finished (`b7f709cd`, `.handover/plg3c-chk1.md`, `.review/plg3c-c1.md`). `oracle/g2schema-mac` passed check 1 CLEAN (`.review/g2-schema-c1.md`) and added `6bb9afc3` (a host who leaves loses their standing approvals on the plan's bookings), which plg3m4 relies on when the organiser leaves. Update lines 139 and 142, and add to plg3m4's G2 dependency (line 410): "and `6bb9afc3` (standing approvals stop when the host leaves)".

## Brief "Done when" check

| Line | Result |
| --- | --- |
| Every scope item and 7.2 test in the table or a part | All 8 acceptance tests and the listed scope items are mapped (section 5). K20 from the 7.1 timer list is missing (M5) |
| Every part 0.5 to 1 day, no empty cell | Yes as written; two parts are overfull (minor 9) |
| Start-now parts listed first, G2 "none" | Yes; plg3f also waits for `oracle/plg3e` (M1) |
| Existing paths exist | Spot-checked about 20 paths on `origin/main` and the branches: all found |
| Only two files changed | Yes |
| Hand-over `Status: finished`, pushed | Yes |

# G3: what is left, in parts

Written 4 Dec 2026 on branch `oracle/g3split`, cut from `main` at `85061070`. Status: **proposal**. Nothing here is built by this file. Nothing was bought or sent.

G3 is the plan lifecycle in the API: B52 in `plan/13-mvp-and-phases.md` ("Plan lifecycle in the API, slots, re-pick, helper, crew link", 7.5 days, waves 1 to 2), with its scope in `plan/12-group-loop-build-out.md` 7.1 and 7.2. Its first part is on `main` (merge `2e986c37`): the Simple mode preset, options and slots, picks and votes, opening the vote, the lock, "Pick another", and the K1 and K2 timers.

This file says what is left, splits it into parts of half a day to a day, and marks the parts that can start now.

**In short**

- 27 parts, **22 days** in all. 15 parts (12.5 days) can start now: they need no G2 change and wait for no unmerged branch.
- 9 parts depend on G2: on the review fix on `oracle/g2schema-mac` (merge pending), on one of its open minors, or on a G2 column or function.
- `plan/12` sized all of G3 at 7.5 days. What is left is about three times that. Section 4 says where it could be cut.
- Several things in the code differ from the spec (section 4.1). Two of them fail silently: a timer that never fires (U1) and two messages that are never delivered (U2).

**How to read it.** "On main" means on `main` at `85061070`, unless a later commit is named. `main` has moved since: `fa5223e7` (pbp09), `e3e848f4` (the guest rules of `oracle/plg3g`), `5849cb8e` (pbp11) and `ad6fffae` (pui29). Only `e3e848f4` touches G3 (`apps/api/src/modules/guests/routes.ts`, `packages/contracts/src/guests.ts`, `apps/api/test/guests/guest-rules.test.ts`). A branch name means built there and not merged. "(new)" after a path means the file does not exist yet. T and K numbers are from `plan/12` 1.3 and 1.6.

## 1. Status of every G3 scope item

### 1.1 Transitions (`plan/12` 1.3)

| Item | Status | Proof, or the part that builds it |
| --- | --- | --- |
| T1 Share: open, or locked at once on shape D | On main | `apps/api/src/modules/plans/routes.ts` (`createLoopPlan`); test "create: Simple mode by preset" in `apps/api/test/contract/plans-lifecycle.test.ts`. "Let Tilly pick" (`concierge_pick`) is not built: **plg3d** |
| T2 "Just pick" | On main | `apps/api/src/modules/plans/loop.ts` (`lockOnPlace`); test "\"Just pick\" against the vote shows the vote" |
| T3 The lock prompt (K5, or everyone in voted and the number in equals the head count) | Partly | The "Yes" tap is built (`lockOnLeader`, reason `early_agree`). The prompt is never raised by a vote: `evaluateLoop` returns at once on the trigger `vote`. **plg3n2** |
| T4 Cutoff K1 asks, K2 locks | On main | `evaluateLoop`; worker job `plan.lock_confirm` in `apps/api/src/worker/handlers.ts`; test "K1 then K2 timers". The prompt is never delivered (item U2): **plg3n1** |
| T5 "We decided in the chat" | On main | `lockOnPlace` with `how: "outside"` |
| T7 Plan side: `locked` to `booking` | On main, self routes only | G4: `apps/api/src/modules/bookings/self/routes.ts`. Agent route waits for B29 and G8. No G3 part |
| T8 Plan side: `booking` to `booked` | On main, self routes only | G4, same file. No G3 part |
| T9a Agent route back to `locked` | Not built | B29 and G8 (booking side). No G3 part |
| T9b Self route back to `locked` | On main | G4's answer route, same file |
| T10 "Re-open the vote" | Partly | `apps/api/src/modules/votes/routes.ts` (`reopenPlan`) is the older flow's code: on a group-loop plan it deletes every vote and keeps the old lock reason. **plg3r** |
| T11 `happened` | Partly | G4's `checkInBooking` ends the plan, but only with a booking, only for members, and writes no `visits` row. The night module's "We're here" and "Did you go?" (`apps/api/src/modules/night/routes.ts`) do not end the plan. **plg3i**; a light guest's tap: **plg3g2** |
| T12 Cancel | Partly | `cancelPlan` works from every live state, but leaves the K2 and K4 timers live, logs no change and ignores bookings. **plg3r** |
| T13 Move to another day | Not built | **plg3m1** |
| T14 "Start my own plan from this one" | Not built | Column `plans.parent_plan_id` is on main. **plg3m2** |
| T15 Repeat a plan, weekly prompt (K23) | Not built | Columns `plans.repeat_of_plan_id`, `crews.usual_day` are on main. **plg3m3** |
| T16 Helper (co-organiser) by tap or K9 | Not built | Column `plans.co_organiser_id` is on main. **plg3h** |
| T17 Expire at K22 | Not built | Timer kind `plan_expire` exists; no handler. **plg3t** |
| T18 "Ask for another place" | Not built | Table `plan_repick_asks` only. **plg3s2** |
| T19 Keep, or the ask lapses at K17 | Not built | **plg3s2** |
| T20 Swap or "Pick another" | On main, from `locked` | `repickLoop`; test "re-pick". From `booking` or `booked` it refuses and points to the booking sheet (G4, G8) |
| T21 Quick re-pick, ends at K18 | Not built | **plg3s3** |
| T22 Plan side: the hold offer | Partly | G4's desk hold request (`apps/api/src/modules/bookings/self/desk.ts`). The offer rule (K7 inside K6) and K8 are not in the plan. **plg3x**; the hold itself is G8's |
| T23 Plan side: lock with a hold | On main (G3's share) | Locking sends nothing to a venue (`lockLoop`). Confirm or release is G8's. No G3 part |
| T24 Plan side: bookings follow cancel, move, re-pick | Not built | Each part hands the booking to G4 or G8 the way `repickLoop` does: **plg3r** (cancel), **plg3m1** (move), **plg3s2** and **plg3s3** (re-pick) |
| T25 Plan side: table lost, back to `locked` | Not built | **plg3x** (the venue's own cancel is read by G7 and G8) |

### 1.2 Sections, rules and events

| Item | Status | Proof, or the part that builds it |
| --- | --- | --- |
| 1.4 Light guests: join, vote, in or out, first name | On main | `apps/api/src/modules/guests/routes.ts`; the join limit, approval, link-off and token rules came with `e3e848f4` (`apps/api/test/guests/guest-rules.test.ts`) |
| 1.4 Named guests, "they know", name chips, remove a guest, approve a guest | Not built | Columns on main (`plan_guests`). **plg3g2** |
| 1.4 Late joiner after the lock | Members: on main. Guests: not built | `joinPlan` lets a member join a locked group-loop plan. The guest route refuses (`409 plan_closed`) except on shape D. **plg3g2** |
| 1.4 "Get updates on WhatsApp" | Not G3 | WG2 and G5. G3 only reads `reachable` |
| 1.4 Head count: set by hand before the lock | On main | `updatePlan` (`headCount`) |
| 1.4 Head count after the lock | Not built | `updatePlan` refuses once locked. **plg3x** |
| 1.4 Organiser's "Can't make it" hand-over | Partly | `removeMember` passes the role to the first member who joined, not to the co-organiser first, and fails when that member is the co-organiser (G2 finding 2). **plg3m4** |
| 1.4 Account deletion with a table | Not G3 | G4, G8 and the account deletion job. No G3 part |
| 1.5 Members suggest 1 place, list of 6 | On main | `apps/api/src/modules/pitches/routes.ts` (`addLoopPitch`) |
| 1.5 Light guests suggest 1 place | Not built | `pitches` has no guest column (G2 minor 14). **plg3w** |
| 1.5 The full list: swap rule | Not built | `addLoopPitch` refuses a 7th place. **plg3l** |
| 1.5 Votes In, Maybe, Pass | On main | `castLoopVote` in `votes/routes.ts`; test "opening the vote turns picks into In votes" |
| 1.5 Can't: member removes, guest flags, override, floor of 2 | Not built | Table `plan_cants` and the engine are on main; no route. **plg3k** |
| 1.5 What people see: totals after your vote, names after joining, order per person | Not built | **plg3v1** |
| 1.5 New places: one grouped notice | Not built | **plg3n2** |
| 1.5 K3 suggestions close | Not built | **plg3t** |
| 1.5 Time slots: set by the organiser | On main | `setSlots` in `plans/routes.ts`; test "slots: up to 3" |
| 1.5 Time slots: answers, the lock picks the slot | Not built | No route writes `plan_slot_answers`; the lock does not store the slot. **plg3s1** |
| 1.5 A limit hides most of the list | Not built | **plg3l** |
| 1.5 Late joiner with a profile limit | Before the lock: on main. After: not built | The engine re-checks limits on every decision. The free re-pick ask after the lock: **plg3s2** |
| 1.7 Notifications, who hears what, the message cap | Not built | `nudgePlan` in `plans/lock.ts` skips group-loop plans. **plg3n1** (types and cap), **plg3n2** (what the API sends) |
| 1.10 Guest card: count before joining, names after | On main | `guests/routes.ts` and G2's card rules |
| 1.10 Members see names only after joining | Not built | `readPlanView` shows every member's name to an invited member. **plg3v1** |
| 1.10 Reset a plan link | Not built | Column `plans.link_reset_at` is on main; since `e3e848f4` the guest routes refuse old tokens, but no route resets. **plg3g2** |
| 1.10 and R12 Crew link: make, turn off, remake, join | On `oracle/plg3c` | `apps/api/src/modules/crews/link.ts`, `apps/api/test/contract/crews-link.test.ts` on that branch. To merge: **plg3c-m** |
| 1.10 and R12 Crew link page and the chooser | Not built | **plg3j** |
| R9 The "then:" line | Not built | Column `plans.then_note` is on main. **plg3m2** |
| R10 Leave the first plan on a fork | Not built | **plg3m2** |
| Pilot events (`plan/12` 6, Metrics; 10.2 B1 to B8) | Not built | No event of the group loop is in the tracking plan. **plg3p1**, **plg3p2** |
| Simple mode preset: 2 or 3 options, one tap, "More options" | On main | `createLoopPlan`, `openVote`; tests "create" and "picks and votes" |
| Simple mode: "Let Tilly pick" | Not built | **plg3d** |
| 5.3: "Same as last time", three presets | Not built | Only the Simple preset exists (`packages/contracts/src/plans.ts`). **plg3m3** |
| 5.3: "Who's waiting on whom", "Your say counted", "What changed", the head count line | Not built | `plan_changes` rows are written; the view does not show them. **plg3v2** |
| 5.3: One reminder with everything | Not built | **plg3n2** |

### 1.3 Acceptance tests of G3 (`plan/12` 7.2)

| Test | Status | Proof, or the part |
| --- | --- | --- |
| One test per transition | Partly | T1 to T5 and T20 in `plans-lifecycle.test.ts`; T7, T8, T9b and T11 in `apps/api/test/contract/bookings-self.test.ts`. Each new part adds its own; **plg3z** fills the gaps |
| A same-day plan made at 4pm for 8pm fires K9 no earlier than the 1.6 table says, never before K1 | Not built | **plg3h** |
| K13 does not fire on an open plan | Not built | **plg3t** |
| Cancel from `locked`, `booking` and `booked` all work | Partly | The route allows it; no test on a group-loop plan, timers left live. **plg3r** |
| A self-route plan left unanswered reaches `happened` on "We're here" | On main | G4: test "a self booking nobody answered can still be checked in" in `bookings-self.test.ts` |
| ... and `expired` at K22 | Not built | **plg3t** |
| The message cap counts the capped set of 1.7 and nothing else | Not built | **plg3n1** |
| A forked plan asks to leave the first | Not built | **plg3m2** |
| The crew link shows nothing to a stranger | Partly, on `oracle/plg3c` | A stranger gets 404 on the link routes. There is no page for a visitor yet. **plg3j** |

### 1.4 The round 3 audit and what it leaves for G3

`docs/REAPER-ROUND-3-2026-11-30.md`, checked against `plan/12` version 7 and its section 11.

| Finding | Fixed in `plan/12`? | What it means for G3 |
| --- | --- | --- |
| N1 A table released by timer while the group travels | Yes (K14, T25, 1.7, row 45) | The plan side of T25 after a K14 release: **plg3x**. The release is G8's |
| N2 A desk-booked table when the desk is closed | Yes (K24, 2.5) | G8 only. No G3 part |
| n1 Hold on an RSVP plan | Yes | G8 only |
| n2 K7 tight for plans made a day ahead | **Open** (G0, founder) | G8 only |
| n3 Timer slips, K9's prompt unnamed | Yes | K9 starts after the lock prompt or the "book it?" prompt: **plg3h** |
| n4 Who edits `docs/legal/` | Half (orchestrator row open) | Not G3 |
| n5 Reach leans on WG2 | Yes | G3 reads `reachable` only |
| n6 Simple mode loose ends | Yes | T3 head-count rule: **plg3n2**. Simple mode re-pick case: **plg3s2**. "None of these work for me": **plg3k** |
| n7 Step counts, organiser's total taps | Yes | Event names: **plg3p1**; taps are counted by the apps (G5, G6) |
| n8 Pass-mark events, `create_to_share_taps` | Yes | **plg3p1** |
| n9 The venue fee | Yes | Not G3 |
| n11 (section 11) A light guest's "We're here" writes no `visits` row | Yes | **plg3g2** |

### 1.5 G2's open minors left for G3

From `.handover/g2schema-mac.md` on `oracle/g2schema-mac`.

| G2 item | Part it decides |
| --- | --- |
| 8 Can't reasons kept 12 months; the data export includes `plan_guests.token_hash` | **plg3k** (reasons). The export is a G2 fix and blocks no part |
| 9 Re-pick asks accepted before the lock and from people who are out or not approved | **plg3s2** |
| 12 `votes` and `plan_slot_answers` have no primary key; the vote key blocks quick re-pick votes | **plg3s3** |
| 13 Editing slots deletes everyone's slot answers | **plg3s1** (solved in the API, no schema change) |
| 14 Guests cannot suggest a place | **plg3w** |
| Fixed only on `oracle/g2schema-mac` (`20261205150000_g2_04_review_fixes.sql`): co-organiser follows membership; deleting a plan with a hold; "Deposit paid" stops release and re-pick asks | **plg3h**, **plg3m4**, **plg3s2** depend on that merge |

### 1.6 Unmerged G3 branches

| Branch | State on 4 Dec | Parts that depend on its merge |
| --- | --- | --- |
| `oracle/plg3c` (crew link) | Built, two review rounds, blocker fixed (`.handover/plg3c-fixo.md`); targeted check queued. 60 commits behind `main`. Its `supabase/migrations/20261204130000_crewlink_01_invite_link.sql` has **the same number** as main's `supabase/migrations/20261204130000_g2_01_group_loop.sql`: rename it before the merge (review 2, finding 6). Its fix covers `createPlan` but not main's `createLoopPlan` | **plg3c-m** brings it in; **plg3j** waits for it; **plg3m3** must not run beside it |
| `oracle/plg3g` (guest rules) | **Merged** on `main` as `e3e848f4` (4 Dec, after this branch was cut). Its open minors stay: one person can use up a plan's 20 joins an hour; guests share one rate-limit bucket (`.handover/plg3g-fixm.md` on `oracle/plg3g`) | None now. **plg3g2**, **plg3s1**, **plg3w**, **plg3k** and **plg3p2** edit the merged `apps/api/src/modules/guests/routes.ts` |
| `oracle/plg3e` (end-to-end tests, rows 1, 4, 5, 6, 19) | No commits pushed: the branch is an older `main` (`b9018383`) | None depend on it. **plg3f** changes the row 19 line, so its test must follow |
| `oracle/g2schema-mac` (G2 review fix) | Under check, should merge soon | **plg3h**, **plg3m4**, **plg3s2** |

`oracle/plg3s` and `oracle/plg3h` exist on GitHub with no commits of their own. Their ids are reused below.

## 2. The parts left, in launch order

Shared wiring files: `packages/contracts/src/routes.ts`, `packages/contracts/src/plans.ts`, `apps/api/src/worker/handlers.ts` (the `TIMER_JOBS` list), and the handler list in `apps/api/src/modules/plans/routes.ts`. Most parts add a line or two there. Parts that only add wiring lines may run side by side; the integrator merges them one at a time. "Must not run beside" lists parts that change **the same function or file body**.

Every part puts its own logic in a new file where it can. Every part runs only the tests its change touches (repo rule 11).

### Start now: no G2 change, no branch to wait for

#### 1. plg3n1: notification types and the message cap

- **Goal:** every group-loop message has a known type, and each person gets at most the capped messages of 1.7 per plan.
- **Size:** 1 day.
- **Files:** `services/notify/src/catalogue.ts` (the group-loop types: lock prompt, place changed, K4 prompt, walk-in places, helper request, re-pick ask answered, quick re-pick, table lost, weekly prompt; each marked capped or outside the cap), `services/notify/src/facts.ts` and `services/notify/src/policy.ts` (count capped messages per person per plan), `services/notify/src/templates.ts` (the words).
- **Tests:**
  - `services/notify/test/plan-cap.test.ts` (new): a friend gets "It's on" and one reminder, and a third only after a change; one more is held as `limit`.
  - Same file: the organiser's cap is 5 before the table time; table lost, the helper request and "We're here" are never held.
  - `services/notify/test/config-catalogue.test.ts`: `plan_lock_prompt` and `plan_place_changed` are known types.
- **G2 dependency:** none. Notifications have no type list in the database.
- **Other dependencies:** `services/notify` is B24's folder; its owner or the integrator agrees (decision D7).
- **Must not run beside:** any part outside G3 that edits `services/notify/src/catalogue.ts` (the AL alert rows). No other G3 part.

#### 2. plg3t: timers that close or flag a plan

- **Goal:** K4, K13 and K22 fire, K3 closes suggestions, and no group-loop timer is left pending.
- **Size:** 1 day.
- **Files:** `apps/api/src/modules/plans/timers.ts` (new), `apps/api/src/modules/plans/loop.ts` (`LOOP_TIMERS`, `scheduleLoopTimers`, the timers set by `lockLoop`), `apps/api/src/worker/handlers.ts` (`TIMER_JOBS`: `plan_rsvp_by`, `walkin_offer`, `plan_expire`), `apps/api/src/modules/pitches/routes.ts` (`addLoopPitch`: K3), `apps/api/src/modules/bookings/self/routes.ts` (export `changeBooking` only, so K22 can close an unanswered self booking as `expired`).
- **Tests:**
  - `apps/api/test/contract/plans-timers.test.ts` (new): K13 does not fire on an open plan; it fires at 6:00pm from `locked` for an 8:00pm table.
  - Same file: K22 moves `locked`, `booking` and `booked` to `expired` 48 hours after the table; an unanswered self booking ends `expired`.
  - Same file: K4 prompts the organiser on shape D and changes no state; after K3 a friend's suggestion is refused and the organiser's is not.
  - `apps/api/test/worker/worker.test.ts`: every timer kind the loop schedules has a handler.
- **G2 dependency:** none. The kinds are in `20261204130100_g2_02_holds_approvals.sql` on main.
- **Other dependencies:** the K4 and K13 messages are delivered once plg3n1 merges (rows are written before that). G4 owner agrees to the one-line export.
- **Must not run beside:** plg3n2 (`lockLoop`), plg3l (`addLoopPitch`), plg3s1, plg3s2 (`lockLoop`), plg3i (`bookings/self/routes.ts`).

#### 3. plg3r: cancel and re-open on the group loop

- **Goal:** cancel works the same from every live state and stops every timer; re-open is the group loop's own.
- **Size:** 1 day.
- **Files:** `apps/api/src/modules/plans/close.ts` (new), `apps/api/src/modules/plans/routes.ts` (`cancelPlan`), `apps/api/src/modules/votes/routes.ts` (`reopenPlan`), `packages/contracts/src/plans.ts`.
- **What it does:** cancel stops every pending timer of the plan, logs a `cancel` change, and hands a live booking to G4 (self route: the text to send) or refuses with "goes through the booking sheet" for an agent booking until G8. When everyone but the organiser is out, the organiser is asked "keep or cancel?" (2.7). Re-open (T10) clears the lock reason and the decided place, logs it, and sets new K1 and K2.
- **Tests:**
  - `apps/api/test/contract/plans-cancel.test.ts` (new): cancel from `locked`, `booking` and `booked` (a self booking) all end `cancelled`, with no timer left pending.
  - Same file: a self booking's cancel returns the text and sends nothing; an end state refuses.
  - Same file: re-open from `locked` gives an open plan with a new cutoff and no lock reason; from `booking` it refuses.
- **G2 dependency:** none.
- **Other dependencies:** G4 on main (its cancel route). Decision D4 (keep or clear votes on re-open); build it so either is one line.
- **Must not run beside:** plg3v1 (`votes/routes.ts`), plg3s3 (`votes/routes.ts`).

#### 4. plg3i: "We're here" and "Did you go?" end the night

- **Goal:** a member's "We're here" or "Yes, we went" moves the plan to `happened` with a `visits` row, with or without a booking.
- **Size:** 0.5 day.
- **Files:** `apps/api/src/modules/plans/happened.ts` (new: `markHappened`), `apps/api/src/modules/night/routes.ts` (`nightHere`, `nightWent`), `apps/api/src/modules/bookings/self/routes.ts` (`checkInBooking` calls `markHappened`).
- **Tests:**
  - `apps/api/test/contract/plans-happened.test.ts` (new): "We're here" on a `locked` plan with no booking ends `happened`, writes one `visits` row with evidence `self`, and stops K22.
  - Same file: "Yes, we went" the next morning does the same; "No, we didn't go" changes nothing.
  - `apps/api/test/contract/bookings-self.test.ts`: check-in still ends the plan, now with a `visits` row.
- **G2 dependency:** none.
- **Other dependencies:** the night module is B16's and `bookings/self` is G4's (decision D7).
- **Must not run beside:** plg3t (`bookings/self/routes.ts`).

#### 5. plg3g2: the organiser's guest tools and the late guest

- **Goal:** the organiser adds a named guest, ticks "they know", removes or approves a guest and resets the plan link; a guest can claim a name chip, say "I'm in" after the lock, and tap "We're here".
- **Size:** 1 day.
- **Files:** `apps/api/src/modules/plans/guests-admin.ts` (new), `apps/api/src/modules/guests/routes.ts` (chip claim, late join, "We're here"), `packages/contracts/src/guests.ts`, `packages/contracts/src/routes.ts`.
- **Tests:**
  - `apps/api/test/contract/plans-guests.test.ts` (new): a named guest counts for the head count and shows as "+1 guest" until "they know".
  - Same file: removing a guest removes their votes; a reset link refuses old tokens; only the organiser approves.
  - `apps/api/test/guests/guest-rules.test.ts` (on main since `e3e848f4`): a chip claim puts the visitor in and never out, and the organiser can undo it.
  - Same file: a light guest says "I'm in" on a locked plan and the vote stays closed; a guest's "We're here" ends the plan with no `visits` row.
- **G2 dependency:** none to build. G2 minor 8 (the export includes `token_hash`) is a G2 fix and blocks nothing here.
- **Other dependencies:** none to start (the guest rules are on main since `e3e848f4`). Decision D5 (late guest).
- **Must not run beside:** plg3s1, plg3w, plg3k, plg3p2 (`guests/routes.ts`).

#### 6. plg3x: plan side of booking (hold offer, K8, head count after the lock, table lost)

- **Goal:** the plan says when a hold may be offered, guards the cutoff when a hold exists, keeps the head count after the lock, and goes back to `locked` when a table is lost (T25).
- **Size:** 1 day.
- **Files:** `apps/api/src/modules/plans/booking-side.ts` (new), `apps/api/src/modules/plans/routes.ts` (`updatePlan`: head count after the lock, K8 on a new cutoff), `apps/api/src/modules/plans/loop.ts` (`loopView`: the hold offer and its K7), `packages/contracts/src/plans.ts`, `packages/contracts/src/routes.ts` ("They cancelled on us", "Problem at the door").
- **Tests:**
  - `apps/api/test/contract/plans-booking-side.test.ts` (new): the view offers a hold with K7 at 5:50pm for a plan made at 4pm, and none for one made at 6:30pm.
  - Same file: with a live hold, a cutoff later than K7 minus 20 minutes is refused.
  - Same file: after the lock a head-count change of 1 is saved with no venue step; a change of 2 is saved and flagged for the venue.
  - Same file: "They cancelled on us" on a `booked` plan ends `locked`, the card stops saying "Booked", the organiser and co-organiser get the push outside the cap, and walk-in places are offered.
- **G2 dependency:** none. `bookings.intent`, `confirm_by` and the state `cancelled_by_venue` are on main.
- **Other dependencies:** G4 on main. The push type from plg3n1. The venue's own cancel and the K14 release reach this through G7 and G8 later.
- **Must not run beside:** plg3v2, plg3v1 (`loopView`), plg3s1 (`updatePlan` slots).

#### 7. plg3m1: move to another day (T13)

- **Goal:** the organiser moves a live plan to a new date; people are asked In or Out again; the list and votes stay.
- **Size:** 1 day.
- **Files:** `apps/api/src/modules/plans/move.ts` (new), handler line in `apps/api/src/modules/plans/routes.ts`, `packages/contracts/src/plans.ts`, `packages/contracts/src/routes.ts`.
- **What it does:** new date and window; members and guests set back to "asked"; a `date` change logged; on an open plan new K1 and K2. With a live self booking the organiser gets the change text (2.5); with an agent booking or a hold it refuses until G8. The co-organiser cannot move.
- **Tests:**
  - `apps/api/test/contract/plans-move.test.ts` (new): an open plan moved a day keeps its places and votes, gets a new cutoff, and asks everyone again.
  - Same file: a `booked` self-route plan gives the change text and stays `booked` until the organiser answers; the co-organiser is refused.
- **G2 dependency:** none.
- **Other dependencies:** G4 on main.
- **Must not run beside:** none (wiring lines only).

#### 8. plg3d: "Let Tilly pick" (concierge pick)

- **Goal:** the organiser taps "Let Tilly pick", sees one place, and one more tap shares it as a locked RSVP plan with reason `concierge_pick`.
- **Size:** 0.5 day.
- **Files:** `apps/api/src/modules/plans/routes.ts` (`createLoopPlan`), `apps/api/src/modules/plans/tilly-pick.ts` (new; reads the concierge's pick through `apps/api/src/modules/ask/suggest.ts`), `packages/contracts/src/plans.ts`.
- **Tests:**
  - `apps/api/test/contract/plans-lifecycle.test.ts`: "Let Tilly pick" makes a shape D plan locked as `concierge_pick`, with the line "Plansy's pick, confirmed by …".
  - Same file: a pick that breaks someone's limit is never offered.
- **G2 dependency:** none (`concierge_pick` is an allowed lock reason).
- **Other dependencies:** where the proposal waits before the tap (item U15).
- **Must not run beside:** plg3c-m and plg3m3 (`createLoopPlan`); build-plan rows `pbp62` and `pbp63` (`plans/` make-from-request).

#### 9. plg3p1: pilot event names in the tracking plan

- **Goal:** the events that count marks B1 to B8 exist in the tracking plan and in `@tonightly/analytics`.
- **Size:** 0.5 day.
- **Files:** `supabase/migrations/<date>_g3_01_pilot_events.sql` (new; replaces `private.tracking_plan()` from `supabase/migrations/20261130120000_b32_warehouse.sql`), `packages/analytics/src/contract.ts`.
- **Events:** server: `plan_shared` (mode, shape, `create_to_share_ms`, `create_to_share_taps`), `first_friend_reply`, `plan_locked` with the new lock reasons, `guest_joined` (kind), `plan_happened`, `plan_expired`, `message_sent` (capped or not). Client (sent by G5 and G6): `link_opened`, `taps_to_in`, `organiser_taps_total`.
- **Tests:**
  - `packages/analytics/test/plan.test.ts`: each new event and property is accepted, and a name or free text is refused.
  - `supabase/tests/g3_pilot_events_test.sql` (new): `private.track_events` accepts the new events and refuses unknown properties.
- **G2 dependency:** none (B32's function, not a G2 table). It is G3's own migration file.
- **Other dependencies:** `packages/analytics` has one known failing test ("missing buzz_label_shown"); do not count it.
- **Must not run beside:** any other row that changes the tracking plan.

#### 10. plg3v2: the card lines (5.3)

- **Goal:** the plan view carries "What changed", "Who's waiting on whom", "Your say counted" and "Booked for 6: 4 joined here, 2 added by Wanjiru".
- **Size:** 0.5 day.
- **Files:** `apps/api/src/modules/plans/card.ts` (new), `apps/api/src/modules/plans/loop.ts` (`loopView` calls it), `packages/contracts/src/plans.ts`.
- **Tests:**
  - `apps/api/test/contract/plans-card.test.ts` (new): the latest change shows on the card; the head-count line counts members, light guests and named guests apart.
  - Same file: "who's waiting" names nobody behind a Pass, a Can't or a budget.
- **G2 dependency:** none.
- **Other dependencies:** none.
- **Must not run beside:** plg3x, plg3v1 (`loopView`).

#### 11. plg3m2: fork, leave the first plan, the "then:" line (T14, R10, R9)

- **Goal:** any member starts their own plan from a live one; joining it asks "Leave Wanjiru's plan?"; the organiser can add a "then:" line.
- **Size:** 1 day.
- **Files:** `apps/api/src/modules/plans/fork.ts` (new), `apps/api/src/modules/plans/routes.ts` (`joinPlan`: the leave-first answer; `updatePlan`: `thenNote`), `packages/contracts/src/plans.ts`, `packages/contracts/src/routes.ts`.
- **Tests:**
  - `apps/api/test/contract/plans-fork.test.ts` (new): a fork has `parent_plan_id`, the same crew and shape, and fresh picks.
  - Same file: joining a fork while in the first plan returns "leave the first?"; yes leaves it, no refuses the join.
  - Same file: the "then:" line is saved, at most 200 characters, and shown on the card.
- **G2 dependency:** none (`parent_plan_id`, `then_note` on main).
- **Other dependencies:** a guest joining a fork by link waits for plg3g2.
- **Must not run beside:** plg3j (`joinPlan`), plg3x (`updatePlan`).

#### 12. plg3m3: repeat a plan, "same as last time", presets, the weekly prompt (T15, K23)

- **Goal:** anyone in a past plan repeats it with fresh picks; "same as last time" fills the create screen; the three presets exist; K23 prompts the crew the evening before its usual day.
- **Size:** 1 day.
- **Files:** `apps/api/src/modules/plans/repeat.ts` (new), `apps/api/src/modules/plans/routes.ts` (`createLoopPlan`: presets), `apps/api/src/modules/crews/routes.ts` (`updateCrew`: usual day), `apps/api/src/worker/handlers.ts` (`weekly_prompt`), `packages/contracts/src/plans.ts`, `packages/contracts/src/crews.ts`.
- **Tests:**
  - `apps/api/test/contract/plans-repeat.test.ts` (new): a repeat has `repeat_of_plan_id`, the same crew and shape, no votes, and the last winner is not the leader.
  - Same file: repeat is refused on a live plan; K23 fires at 18:00 the day before the crew's usual day, and not with no usual day.
- **G2 dependency:** none (`repeat_of_plan_id`, `usual_day`, timer `weekly_prompt` on main).
- **Other dependencies:** none to start. If `oracle/plg3c` merges first, rebase on it (both edit `crews/routes.ts`). The prompt is delivered after plg3n1.
- **Must not run beside:** plg3c-m, plg3j, plg3d.

#### 13. plg3f: the scenario findings G3 owns (rows 19 and 20)

- **Goal:** row 19 names the shared setting to loosen; row 20 asks "go anyway, move or cancel?" when fewer than 2 are in at K1.
- **Size:** 0.5 day.
- **Files:** `apps/api/src/modules/plans/loop.ts` (`evaluateLoop`), `apps/api/src/modules/plans/limits-line.ts` (new).
- **Tests:**
  - `apps/api/test/contract/plans-lifecycle.test.ts`: with every place ruled out, the line names the setting (for example the shared budget).
  - Same file: at K1 with only the organiser in, the prompt is "Go anyway, move or cancel?"; what K2 then does follows decision D3.
  - `tests/scenarios/sc-11-20.test.ts`: the `it.fails` tests of rows 19 and 20 turn into plain tests.
- **G2 dependency:** none.
- **Other dependencies:** decision D3 for the K2 half. The engine's wording slips (row 6, "1 picks") stay with G1 (`packages/huddle-engine`).
- **Must not run beside:** plg3n2, plg3h (`evaluateLoop`); `oracle/plg3e` if it is still building row 19.

#### 14. plg3s1: time slots answered, the lock picks the slot (shapes B and C)

- **Goal:** members and guests tap the slots that work; the lock stores the winning slot as the agreed time; editing slots keeps unchanged answers.
- **Size:** 1 day.
- **Files:** `apps/api/src/modules/plans/slots.ts` (new), `apps/api/src/modules/plans/routes.ts` (`setSlots`: keep unchanged slots, delete only removed ones), `apps/api/src/modules/plans/loop.ts` (`lockLoop`: store the slot), `apps/api/src/modules/guests/routes.ts` (guest answers), `packages/contracts/src/plans.ts`, `packages/contracts/src/guests.ts`.
- **Tests:**
  - `apps/api/test/contract/plans-slots.test.ts` (new): most people in wins; a tie goes to the earlier slot; the lock sets the agreed window.
  - Same file: replacing one of three slots keeps the answers on the other two.
  - Same file: shape A refuses slot answers; a guest's answer counts.
- **G2 dependency:** none. G2 minor 13 is solved in the API.
- **Other dependencies:** none (the guest routes are on main since `e3e848f4`).
- **Must not run beside:** plg3g2, plg3w, plg3k (`guests/routes.ts`), plg3t, plg3n2, plg3s2 (`lockLoop`), plg3x (`updatePlan`).

#### 15. plg3l: list rules (full list, a limit hiding the list)

- **Goal:** a 7th place replaces the lowest concierge pick with no In (else the person's own oldest, else the organiser is asked); one budget cap hiding more than half the places asks that person privately and shows the organiser a count.
- **Size:** 1 day.
- **Files:** `apps/api/src/modules/plans/list.ts` (new), `apps/api/src/modules/pitches/routes.ts` (`addLoopPitch`), `apps/api/src/modules/plans/loop.ts` (`loopView`: "One limit is hiding 5 places").
- **Tests:**
  - `apps/api/test/contract/plans-list.test.ts` (new): a 7th place withdraws the concierge pick with no In; with none, the person's own oldest; else the organiser is asked.
  - Same file: one cap hiding 4 of 6 places gives the organiser the count and nobody the name; an allergy is never questioned.
- **G2 dependency:** none.
- **Other dependencies:** open vote only. It can be held back with the open vote (decision D6).
- **Must not run beside:** plg3t, plg3w (`addLoopPitch`), plg3x, plg3v2, plg3v1 (`loopView`).

### Next: no G2 change, but waits for another part

#### 16. plg3n2: what the API sends (1.7), the lock prompt on votes

- **Goal:** the API sends exactly the "who hears what" table of 1.7, raises the T3 prompt, and gives the organiser a line to post for people it cannot reach.
- **Size:** 1 day.
- **Files:** `apps/api/src/modules/plans/notices.ts` (new), `apps/api/src/modules/plans/lock.ts` (`nudgePlan`: the group-loop nudges and the reminder), `apps/api/src/modules/plans/loop.ts` (`evaluateLoop` on a vote; `lockLoop` notices), `packages/contracts/src/plans.ts` (lines to post).
- **Tests:**
  - `apps/api/test/contract/plans-notices.test.ts` (new): a vote that meets K5 raises one lock prompt, never a lock, and only once.
  - Same file: in Simple mode the prompt waits until the number in equals the head count.
  - Same file: at the lock reachable friends get "It's on" and the organiser gets a line to post for the rest; three new places give one grouped notice; one reminder carries everything.
- **G2 dependency:** none (`plan_members.reachable` and `plan_guests.reachable` are on main).
- **Other dependencies:** plg3n1 merged (the types and the cap).
- **Must not run beside:** plg3t, plg3s1, plg3s2 (`lockLoop`), plg3f, plg3h (`evaluateLoop`).

#### 17. plg3p2: record the pilot events

- **Goal:** the API records the server events of plg3p1, so marks B1, B2, B5, B6 and B7 can be counted from the log.
- **Size:** 1 day.
- **Files:** `apps/api/src/lib/track.ts` (new: server events through `private.track_events`), one call each in `apps/api/src/modules/plans/routes.ts` (`createLoopPlan`), `apps/api/src/modules/plans/loop.ts` (`lockLoop`), `apps/api/src/modules/guests/routes.ts` (join), `apps/api/src/modules/plans/happened.ts`, `apps/api/src/modules/plans/timers.ts`.
- **Tests:**
  - `apps/api/test/contract/plans-events.test.ts` (new): one walk of a Simple mode plan writes `plan_shared`, `first_friend_reply` once, `plan_locked` with its reason, and `plan_happened`.
  - Same file: no event carries a name, number or free text; a guest join records its kind only.
- **G2 dependency:** none.
- **Other dependencies:** plg3p1, plg3n1 (`message_sent` is counted in notify), plg3i and plg3t merged.
- **Must not run beside:** any part that edits `createLoopPlan`, `lockLoop` or `guests/routes.ts` (plg3d, plg3m3, plg3n2, plg3s1, plg3s2, plg3g2, plg3w, plg3k). Run it in a quiet slot.

### Waits for G2

#### 18. plg3c-m: bring the crew link onto main

- **Goal:** `oracle/plg3c` merges cleanly on today's `main`.
- **Size:** 0.5 day.
- **Files:** the files of `oracle/plg3c` (`apps/api/src/modules/crews/link.ts`, `apps/api/src/modules/crews/routes.ts`, `apps/api/test/contract/crews-link.test.ts`, `packages/contracts/src/crews.ts`, `packages/contracts/src/routes.ts`, `supabase/tests/001_coverage_test.sql`, `supabase/tests/crewlink_01_test.sql`, `supabase/tests/crewlink_02_test.sql`), the rename of `supabase/migrations/20261204130000_crewlink_01_invite_link.sql` to a free number before `20261206140000_crewlink_02_join_source.sql`, and `apps/api/src/modules/plans/routes.ts` (`createLoopPlan` gets the same whole-crew rule as `createPlan`).
- **Tests:**
  - `apps/api/test/contract/crews-link.test.ts` (on `oracle/plg3c`): a group-loop plan for a whole crew with a link joiner in it is made (review 2, finding 1, on the second path).
  - `supabase/tests/001_coverage_test.sql`: keeps all four table names (review 2, finding 8).
- **G2 dependency:** the migration number clash with `20261204130000_g2_01_group_loop.sql`; and G2's own crew link columns (`crews.link_code`, `crews.link_reset_at`) against plg3c's table `crew_invite_links` (decision D2).
- **Other dependencies:** plg3c's queued check; decision D1 (strict or open rule).
- **Must not run beside:** plg3d, plg3m3, plg3j.

#### 19. plg3j: the crew link page and the chooser (R12, 1.10)

- **Goal:** a visitor with a crew link sees only "Join Otieno's crew" until they have joined once; with more than one live plan they get a chooser; joining a plan this way records `crew_link`.
- **Size:** 0.5 day.
- **Files:** `apps/api/src/modules/crews/link.ts` (from `oracle/plg3c`; a public preview route), `apps/api/src/modules/plans/routes.ts` (`joinPlan`: `joined_via` `crew_link`), `packages/contracts/src/crews.ts`, `packages/contracts/src/routes.ts`.
- **Tests:**
  - `apps/api/test/contract/crews-link.test.ts` (on `oracle/plg3c`): a stranger's preview holds the organiser's first name and nothing else (no names, no plans, no count).
  - Same file: after joining once, two live plans give a chooser; one plan goes straight to it.
- **G2 dependency:** decision D2 (which crew link storage the page reads).
- **Other dependencies:** plg3c-m merged.
- **Must not run beside:** plg3m2 (`joinPlan`), plg3m3, plg3c-m.

#### 20. plg3m4: the organiser's "Can't make it" hand-over (1.4)

- **Goal:** when the organiser leaves, the role goes to the co-organiser first, else to the first member who joined; the table stays.
- **Size:** 0.5 day.
- **Files:** `apps/api/src/modules/plans/handover.ts` (new), `apps/api/src/modules/plans/routes.ts` (`removeMember`).
- **Tests:**
  - `apps/api/test/contract/plans-handover.test.ts` (new): with a co-organiser, they become organiser and the plan has no co-organiser after.
  - Same file: without one, the first member who joined; with a booking, the plan stays `booked` and a name change is flagged for the venue (sent by G4 or G8).
- **G2 dependency:** `20261205150000_g2_04_review_fixes.sql` on `oracle/g2schema-mac` (finding 2: `plans.co_organiser_id` follows `plan_members`). Today the hand-over to the co-organiser fails.
- **Other dependencies:** none.
- **Must not run beside:** plg3h.

#### 21. plg3s2: re-pick asks: ask, keep, lapse (T18, T19, K16, K17)

- **Goal:** someone eligible asks for another place; only the organiser and co-organiser see it; Keep closes it; K17 lapses it; K16 is set at the lock.
- **Size:** 1 day.
- **Files:** `apps/api/src/modules/plans/repick.ts` (new), `apps/api/src/modules/plans/loop.ts` (`lockLoop`: set `repick_close_at`; `repickLoop` already closes asks), `apps/api/src/worker/handlers.ts` (`repick_ask_lapse`), `packages/contracts/src/plans.ts`, `packages/contracts/src/routes.ts`.
- **Tests:**
  - `apps/api/test/contract/plans-repick-asks.test.ts` (new): in Simple mode someone who picked a loser may ask; the organiser may not; shape D refuses.
  - Same file: one ask per person, two per plan, the late joiner's limit ask is free; nothing before the lock or after K16; a person who is out is refused.
  - Same file: asks within 15 minutes show as one; K17 lapses an ask; Keep closes it; the asker gets the answer outside the cap.
  - Same file: with "Deposit paid" set, an ask is refused.
- **G2 dependency:** `oracle/g2schema-mac` merged (`g2_repick_ask_guard` refuses asks after "Deposit paid"). G2 minor 9: the guard still accepts asks before the lock and from people who are out; this part checks both in the API, and G2 should add the same check.
- **Other dependencies:** plg3n1 (the answer's type).
- **Must not run beside:** plg3s3 (`plans/repick.ts`), plg3t, plg3n2, plg3s1 (`lockLoop`).

#### 22. plg3s3: quick re-pick (T21, K18)

- **Goal:** the organiser starts a quick re-pick on up to 3 places; people in vote; at K18 most In wins and a tie keeps the current place; once per plan.
- **Size:** 1 day.
- **Files:** `apps/api/src/modules/plans/repick.ts`, `apps/api/src/modules/votes/routes.ts` (`castLoopVote`: kind `repick`), `apps/api/src/worker/handlers.ts` (`repick_vote_end`), `packages/contracts/src/plans.ts`, and a migration for the vote key (see G2 dependency).
- **Tests:**
  - `apps/api/test/contract/plans-quick-repick.test.ts` (new): a quick re-pick vote on a place the person already voted on is kept apart from the open vote.
  - Same file: at K18 most In wins (reason `repick_vote`); a tie keeps the place; a second quick re-pick is refused.
  - Same file: with nobody else reachable the organiser gets the line to post; with a confirmed table the swap goes through the booking sheet.
- **G2 dependency:** G2 minor 12. `votes` is unique on `(pitch_id, user_id)` for every kind, so a `repick` vote overwrites the open vote. Widen the key to the kind and add primary keys to `votes` and `plan_slot_answers` (G2's migration, or G3's own with G2's review).
- **Other dependencies:** plg3s2 merged. Item U13 (Maybe in a quick re-pick).
- **Must not run beside:** plg3s2, plg3v1, plg3r (`votes/routes.ts`).

#### 23. plg3h: the helper, by tap and by K9 (T16)

- **Goal:** the organiser taps "Let Sam help", or after K9 one reachable member at a time is asked; whoever accepts becomes co-organiser with the 1.2 rights.
- **Size:** 1 day.
- **Files:** `apps/api/src/modules/plans/helper.ts` (new), `apps/api/src/modules/plans/loop.ts` (`evaluateLoop`: note when the lock prompt went out), `apps/api/src/worker/handlers.ts` (`organiser_silent`), `packages/contracts/src/plans.ts`, `packages/contracts/src/routes.ts`.
- **Tests:**
  - `apps/api/test/contract/plans-helper.test.ts` (new): a same-day plan made at 4pm for 8pm asks a helper at 6:15pm, never before K1; with under 90 minutes left it is not run.
  - Same file: only reachable members are asked, the next one 30 minutes later; a guest is never asked.
  - Same file: the helper can lock and pick another, and cannot cancel, move, remove people or hand the role on; when the helper leaves the plan has no co-organiser.
- **G2 dependency:** `oracle/g2schema-mac` merged (finding 2: the co-organiser follows membership).
- **Other dependencies:** plg3n1 (the helper request type), plg3m4 merged (same rule). G4's routes refuse the co-organiser today (item U4).
- **Must not run beside:** plg3m4, plg3n2, plg3f (`evaluateLoop`).

#### 24. plg3k: Can't, and "None of these work for me" (1.5, n6)

- **Goal:** in the open vote a person taps Can't once with a private reason; a member's removes the place, a guest's flags it; the organiser sees counts and can keep or remove; the list never drops below 2. In Simple mode, "None of these work for me" sends a private note to the organiser.
- **Size:** 1 day.
- **Files:** `apps/api/src/modules/plans/cant.ts` (new), `apps/api/src/modules/guests/routes.ts` (a guest's Can't and note), `packages/contracts/src/plans.ts`, `packages/contracts/src/guests.ts`, `packages/contracts/src/routes.ts`.
- **Tests:**
  - `apps/api/test/contract/plans-cant.test.ts` (new): a member's Can't removes the place; the organiser sees a count and never who or why.
  - Same file: a guest's Can't shows "A guest can't do this one" with Keep and Remove; Keep shows the line on the decided card.
  - Same file: the floor of 2 holds; a profile limit cannot be kept; shape D and Simple mode refuse Can't; the note reaches only the organiser.
- **G2 dependency:** G2 minor 8. Can't reasons are kept 12 months, while private needs go after 30 days. Store reasons only once G2 adds the 30-day sweep step; until then keep `reason` empty.
- **Other dependencies:** the organiser's override needs `tonightly.actor` set (G2's trigger checks it).
- **Must not run beside:** plg3g2, plg3s1, plg3w (`guests/routes.ts`).

#### 25. plg3v1: what people see in the open vote (1.5, 1.10, GD-10)

- **Goal:** totals only after your own vote; first names only after you said "I'm in"; a different list order per person.
- **Size:** 1 day.
- **Files:** `apps/api/src/modules/votes/routes.ts` (`planTotals`, `castLoopVote`), `apps/api/src/modules/plans/read.ts` (`readPlanView`), `apps/api/src/modules/plans/loop.ts` (`loopView`: order).
- **Tests:**
  - `apps/api/test/contract/plans-visibility.test.ts` (new): before voting a member gets no totals, by the API or by Realtime.
  - Same file: an invited member who is not in sees a count, not names; two people get two orders, each the same on every read.
- **G2 dependency:** `private.plan_totals_payload` (`20261204130000_g2_01_group_loop.sql`, section 6) broadcasts every total to every member on Realtime. "Totals after your own vote" needs that broadcast changed for group-loop plans (a G2 follow-up migration).
- **Other dependencies:** the note on decision 4 in `DECISIONS.md` is still unwritten (`plan/12` 11, GD-16b).
- **Must not run beside:** plg3v2, plg3x, plg3l (`loopView`), plg3s3, plg3r (`votes/routes.ts`).

#### 26. plg3w: guests suggest a place (1.5)

- **Goal:** a light guest suggests one place in the open vote.
- **Size:** 0.5 day.
- **Files:** `apps/api/src/modules/pitches/routes.ts` (`addLoopPitch`), `apps/api/src/modules/guests/routes.ts`, `packages/contracts/src/guests.ts`.
- **Tests:**
  - `apps/api/test/guests/guest-rules.test.ts` (on main since `e3e848f4`): a light guest suggests one place in the open vote; a second, or one in Simple mode, is refused; a named guest cannot.
- **G2 dependency:** G2 minor 14: `pitches` has no guest column. Needs `pitches.pitched_by_guest` with a key to `plan_guests`.
- **Other dependencies:** none beyond G2.
- **Must not run beside:** plg3t, plg3l (`addLoopPitch`), plg3g2, plg3s1, plg3k (`guests/routes.ts`).

### Last

#### 27. plg3z: one test per transition

- **Goal:** every transition G3 owns has one contract test on a group-loop plan.
- **Size:** 0.5 day.
- **Files:** `apps/api/test/contract/plans-transitions.test.ts` (new), only tests.
- **Tests:** one case each for T1 to T5, T10 to T21, and the plan side of T7 to T9 and T22 to T25 (driving G4's self routes where a booking is needed). Each checks the end state, the lock reason and that no timer is left pending.
- **G2 dependency:** none.
- **Other dependencies:** every other part merged.
- **Must not run beside:** none.

## 3. Start now

These parts need no G2 change and wait for no unmerged branch. Their G2 column reads "none". In launch order:

| Order | Part | Size (days) | G2 |
| --- | --- | --- | --- |
| 1 | plg3n1 notification types and the message cap | 1 | none |
| 2 | plg3t timers that close or flag a plan | 1 | none |
| 3 | plg3r cancel and re-open | 1 | none |
| 4 | plg3i "We're here" and "Did you go?" end the night | 0.5 | none |
| 5 | plg3g2 the organiser's guest tools and the late guest | 1 | none |
| 6 | plg3x plan side of booking | 1 | none |
| 7 | plg3m1 move to another day | 1 | none |
| 8 | plg3d "Let Tilly pick" | 0.5 | none |
| 9 | plg3p1 pilot event names | 0.5 | none |
| 10 | plg3v2 the card lines | 0.5 | none |
| 11 | plg3m2 fork, leave-first, "then:" line | 1 | none |
| 12 | plg3m3 repeat, presets, weekly prompt | 1 | none |
| 13 | plg3f scenario rows 19 and 20 | 0.5 | none |
| 14 | plg3s1 time slots (open vote, Phase 2) | 1 | none |
| 15 | plg3l list rules (open vote, Phase 2) | 1 | none |
| | **Start now, total** | **12.5** | |

A first wave that can run side by side (no shared function bodies): plg3n1, plg3t, plg3r, plg3g2, plg3m1, plg3d, plg3p1. Then plg3i (after plg3t), plg3x and plg3v2 (one after the other), plg3m2, plg3m3 (not beside plg3d), plg3f, plg3s1 (not beside plg3g2 or plg3x), plg3l (after plg3t).

All parts at a glance:

| # | Part | Size (days) | G2 dependency | Waits for |
| --- | --- | --- | --- | --- |
| 1 | plg3n1 | 1 | none | B24 owner's yes (D7) |
| 2 | plg3t | 1 | none | nothing |
| 3 | plg3r | 1 | none | D4 (one line) |
| 4 | plg3i | 0.5 | none | nothing |
| 5 | plg3g2 | 1 | none | D5 |
| 6 | plg3x | 1 | none | nothing |
| 7 | plg3m1 | 1 | none | nothing |
| 8 | plg3d | 0.5 | none | the U15 answer |
| 9 | plg3p1 | 0.5 | none | nothing |
| 10 | plg3v2 | 0.5 | none | nothing |
| 11 | plg3m2 | 1 | none | nothing |
| 12 | plg3m3 | 1 | none | nothing |
| 13 | plg3f | 0.5 | none | D3 (K2 half) |
| 14 | plg3s1 | 1 | none | D6 (Phase 2) |
| 15 | plg3l | 1 | none | D6 (Phase 2) |
| 16 | plg3n2 | 1 | none | plg3n1 |
| 17 | plg3p2 | 1 | none | plg3p1, plg3n1, plg3i, plg3t |
| 18 | plg3c-m | 0.5 | migration number clash with `g2_01`; crew link storage (D2) | plg3c's queued check, D1 |
| 19 | plg3j | 0.5 | crew link storage (D2) | plg3c-m |
| 20 | plg3m4 | 0.5 | `oracle/g2schema-mac` (finding 2) | that merge |
| 21 | plg3s2 | 1 | `oracle/g2schema-mac` (Deposit paid); minor 9 | that merge, plg3n1 |
| 22 | plg3s3 | 1 | minor 12 (vote key) | plg3s2, a migration |
| 23 | plg3h | 1 | `oracle/g2schema-mac` (finding 2) | that merge, plg3n1, plg3m4 |
| 24 | plg3k | 1 | minor 8 (reasons kept 12 months) | a G2 sweep step |
| 25 | plg3v1 | 1 | `private.plan_totals_payload` broadcast | a G2 follow-up |
| 26 | plg3w | 0.5 | minor 14 (no guest column on `pitches`) | a migration |
| 27 | plg3z | 0.5 | none | all others |
| | **Total** | **22** | | |

How the five briefed ids changed:

| Briefed id | Now |
| --- | --- |
| plg3s (slots, re-pick asks, quick re-pick; over 1 day) | Split into plg3s1, plg3s2, plg3s3 |
| plg3h (helper) | Kept, 1 day. Runs after plg3m4, which shares the co-organiser rule, and after the G2 fix merges |
| plg3m (move, fork, repeat, hand-over; over 1 day) | Split into plg3m1, plg3m2 (with R9 and R10), plg3m3 (with presets and K23), plg3m4 |
| plg3n (notifications and cap; over 1 day) | Split into plg3n1 (notify types and cap) and plg3n2 (what the API sends, the T3 prompt) |
| plg3p (pilot events) | Split into plg3p1 (names, migration) and plg3p2 (recording) |

## 4. Unclear, contradictions, and decisions for Nilay

### 4.1 Where the code and the spec disagree (the code was checked; the code wins until fixed)

| # | What | Where | Fixed by |
| --- | --- | --- | --- |
| U1 | The K4 timer `plan_rsvp_by` is scheduled on every shape D plan but has no handler. The worker fires only kinds it has a handler for, so it stays pending for ever. That fails G10's pass line ("no timer left pending"). G4's `booking_selfcheck` has the same gap (G4's to fix) | `plans/loop.ts` (`scheduleLoopTimers`); `TIMER_JOBS` in `worker/handlers.ts`; `apps/api/src/modules/bookings/README.md` ("The sweep only fires kinds it has a handler for") | plg3t |
| U2 | The lock prompt (`plan_lock_prompt`) and "place changed" (`plan_place_changed`) are written as notifications, but notify does not know these types and marks them failed ("unknown type"). The organiser never hears the T4 prompt | `plans/loop.ts`; `services/notify/src/service.ts` | plg3n1 |
| U3 | A vote never raises the T3 prompt | `evaluateLoop` returns on the trigger `vote` | plg3n2 |
| U4 | `plan/12` 1.2: the co-organiser may book by any route and answer "Did they say yes?". G4's self routes refuse the co-organiser | `apps/api/src/modules/bookings/self/README.md` | G4's owner; not a G3 part |
| U5 | G4's check-in ends the plan but writes no `visits` row (T11), and the night module's "We're here" does not end the plan | `bookings/self/routes.ts`; `night/routes.ts` | plg3i |
| U6 | Re-open on a group-loop plan runs the older flow: it deletes all votes and keeps the lock reason | `votes/routes.ts` (`reopenPlan`) | plg3r |
| U7 | Cancel leaves the K2 and K4 timers live | `plans/routes.ts` (`cancelPlan`) | plg3r |
| U8 | The organiser's role passes to the first member who joined, not the co-organiser first, and fails when that is the co-organiser | `plans/routes.ts` (`removeMember`); G2 finding 2 | plg3m4 after the G2 fix |
| U9 | An invited member sees every name; every member gets every total, by the API and by Realtime, before voting (GD-10) | `plans/read.ts`; `votes/routes.ts`; `private.plan_totals_payload` | plg3v1 after a G2 follow-up |
| U10 | A light guest cannot say "I'm in" after the lock (409), but 1.4 lets a late joiner in with one tap. Members can | `guests/routes.ts` | plg3g2 |
| U11 | Two homes for the crew link: G2 added `crews.link_code` and `crews.link_reset_at`; `oracle/plg3c` built its own table `crew_invite_links` and never uses G2's columns. Its migration number also clashes with `g2_01` | `20261204130000_g2_01_group_loop.sql` section 2; `oracle/plg3c` | D2, then plg3c-m |
| U12 | `plan/12` 1.8 says the quick re-pick is "In or Pass"; `plan/12` section 11 (GD-16a) and `docs/product/04` say Maybe is offered too. This plan follows `04` | `plan/12` 1.8, 11 | plg3s3 |
| U13 | Row 20 says that with fewer than 2 in at K1 the organiser chooses go, move or cancel. T4 says K2 locks on the leader. The engine locks as `default_pick` | `plan/12` 1.3, 4; `tests/scenarios/README.md` finding 4 | D3, then plg3f |
| U14 | Pilot events need a new migration: the tracking plan is a function in B32's migration, and its `plan_locked` reasons are the older flow's | `20261130120000_b32_warehouse.sql` | plg3p1 |
| U15 | "Let Tilly pick" shows one place and the organiser's tap locks it. Plans are created already shared; the `draft` state is not used. Where the proposal waits before the tap (a `draft` plan, or nothing stored until the tap) is not said | `plan/12` 1.0, T1 | answer, then plg3d |
| U16 | Editing slots deletes everyone's slot answers (G2 minor 13) | `setSlots` | plg3s1, in the API |
| U17 | `plan/PLANSY-BUILD-PLAN-2026-12-03.md` has no G3 row (a search for "G3", "B52" and "plg3" finds nothing). Its rows `pbp62`, `pbp63` and `pbp65` also edit `apps/api/src/modules/plans/` | build plan section 7 | run-beside notes in plg3d |

### 4.2 Decisions only Nilay can take

| # | Decision | Options | Blocks |
| --- | --- | --- | --- |
| D1 | May a person who joined a Crew by link start a plan for the whole Crew? | No (the review's suggestion: a stranger cannot pull a Crew into their plan); yes (simpler for friends who joined by link) | plg3c-m |
| D2 | Which crew link to keep | `oracle/plg3c`'s table (it keeps every code and supports turn-off; G2's two columns are then dropped by a G2 follow-up), or rebuild plg3c on G2's columns | plg3c-m, plg3j |
| D3 | With fewer than 2 people in at K1, does K2 still lock the plan? | Lock as T4 says; or wait for the organiser's "go anyway, move or cancel?" (row 20) | plg3f (half) |
| D4 | On "Re-open the vote", are the old votes kept or cleared? | Keep (the group loop never locks by itself, so they cannot re-lock it); clear (the older flow) | plg3r (one line) |
| D5 | May a light guest join a decided plan by the plan link? | Yes, as `plan/12` 1.4 says; or members only | plg3g2 |
| D6 | Do the Phase 2 parts wait? `plan/13` V7 puts re-pick and the helper in Phase 2; V2 puts the open vote there "only if crews ask" | Wait: plg3s1, plg3s2, plg3s3, plg3h, plg3k, plg3l, plg3v1, plg3w (8 parts, 7.5 days) go after stage A; or build now | Launch order |
| D7 | Who may edit files outside G3's folders: the message cap in `services/notify` (B24's), the night module (B16's), one line each in G4's `bookings/self/routes.ts` | Let G3 parts edit them with the owner's review; or give the work to those owners | plg3n1, plg3i, plg3t |
| D8 | Size | `plan/12` gave all of G3 7.5 days; what is left after the first part is 22. Holding the Phase 2 parts (D6) brings it to 14.5. Keep the 7.5 in the plans, or move to 22 | Planning |

## 5. Cross-check: every scope item to a part

| Scope item | Part, or "built" |
| --- | --- |
| T1 | built; "Let Tilly pick": plg3d |
| T2 | built |
| T3 | plg3n2 |
| T4 | built; delivery: plg3n1 |
| T5 | built |
| T7, T8 (plan side) | built by G4 (self routes); agent route: B29, G8 |
| T9a (plan side) | B29, G8 |
| T9b (plan side) | built by G4 |
| T10 | plg3r |
| T11 | plg3i; guest tap: plg3g2 |
| T12 | plg3r |
| T13 | plg3m1 |
| T14 | plg3m2 |
| T15 | plg3m3 |
| T16 | plg3h |
| T17 | plg3t |
| T18, T19 | plg3s2 |
| T20 | built |
| T21 | plg3s3 |
| T22 (plan side) | plg3x |
| T23 (plan side) | built (locking sends nothing); the rest is G8 |
| T24 (plan side) | plg3r, plg3m1, plg3s2, plg3s3 |
| T25 (plan side) | plg3x |
| 1.4 | built in part; plg3g2, plg3x, plg3m4 |
| 1.5 | built in part; plg3k, plg3l, plg3s1, plg3t, plg3v1, plg3w, plg3n2 |
| 1.7 | plg3n1, plg3n2 |
| 1.10 | built in part; plg3v1, plg3g2, plg3c-m, plg3j |
| R9 | plg3m2 |
| R10 | plg3m2 |
| R12 | plg3c-m, plg3j |
| Pilot events | plg3p1, plg3p2 |
| Simple mode preset | built; plg3d, plg3m3 |
| Acceptance: one test per transition | each part, then plg3z |
| Acceptance: K9 at 4pm for 8pm | plg3h |
| Acceptance: K13 not on an open plan | plg3t |
| Acceptance: cancel from `locked`, `booking`, `booked` | plg3r |
| Acceptance: unanswered self route to `happened` | built by G4 |
| Acceptance: unanswered self route to `expired` at K22 | plg3t |
| Acceptance: the message cap | plg3n1 |
| Acceptance: a fork asks to leave the first | plg3m2 |
| Acceptance: the crew link shows nothing to a stranger | plg3j |

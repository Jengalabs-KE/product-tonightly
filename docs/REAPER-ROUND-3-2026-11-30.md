# Reaper round 3: audit of the group loop build plan, version 7

Date: 30 Nov 2026. Same independent auditor as round 2. This is the last round allowed.

Audited fresh:

- `plan/12-group-loop-build-out.md`, version 7 ("the plan")
- `docs/REAPER-2026-11-30-group-loop-and-personas.md` ("the review"), with its new status block

Checked against: `DECISIONS.md` (decisions 4, 11, 13, 15, 17, 21, 36, 37), the B48 audit (`docs/product/audits/2026-11-30-group-flow-and-whatsapp-group-mode.md`), `TRACKER.md` (WG0 to WG7, WG-T), `plan/11-one-week-plan.md`, `plan/03` section 8, `apps/api/src/modules/approvals`, the bookings and plans migrations, and round 2 (`docs/REAPER-ROUND-2-2026-11-30.md`).

The founder's scope is fixed and not argued with: user side only; the customer's booking agent is in; Simple mode is the default; the flow must be few steps.

## Verdict

**FAIL, narrowly.**

| Severity | Count |
| --- | --- |
| Critical | 0 |
| Major | 2 |
| Minor | 11 |

Version 7 is a real rewrite, not a patch. All 17 round 2 majors are answered in the text of the rules, not only in the fix log. Simple mode is taken in properly: one state machine, one table of numbers, one scenario table. The sums add up. The worked timer table checks out cell by cell.

Two majors remain. Both are about what happens to a table **after** the desk or agent has it. Both have a fix of a few lines, given below. With those two fixes written in as stated, I see nothing that should stop G0.

## Round 2 majors: are they fixed in the text?

| # | Round 2 finding | Fixed? | Where I checked |
| --- | --- | --- | --- |
| M1 | Timers collide on same-day plans | **Yes.** I re-worked all three columns of the 1.6 table (plans made 1pm, 4pm, 6:30pm) and night A. Every clock agrees with K1 to K18. Nothing fires before the cutoff. | 1.6; section 9 night A |
| M2 | Hold confirmed with nobody watching | **Yes, as asked.** Guards are in 2.3. But the new automatic release that came with the fix goes too far: see N1. | 2.3; K14 |
| M3 | One tap against the approvals gate | **Yes.** Standing approval with actions, expiry, ranges, uses, owners, and the legal wording change. | 2.4; section 6; G2, G4 |
| M4 | Cancel and move written two ways | **Yes.** One table per route. The G3, G4 and G8 tests no longer clash. | 2.5; 7.2 |
| M5 | "Ask both" | **Yes.** Deleted. | 2.5; 2.6 rule 5 |
| M6 | Four head-count rules | **Yes.** One rule; "within 1" for a hold; `plan/03` 8.6 and `07` in G0. Night 2 agrees. | 1.4; 2.3; 2.4 |
| M7 | Two re-pick deadlines | **Yes.** K16 only; GD-12's change is flagged to the founder. | 0; K16 to K18 |
| M8 | No exit from `booking`; lost table | **Yes.** T9a, T9b, T11, T12, T17, T25. One new gap of the same kind is in N1. | 1.2; 1.3 |
| M9 | RSVP shape unclear | **Yes.** Locked at share; "RSVP by" is a prompt. One loose line: n1. | 1.1; K4 |
| M10 | Friends cannot be reached | **Yes.** "Reachable" is defined and every rule has a fallback line for the organiser to post. It leans on WG2: n5. | 1.4; 1.7; 1.8 |
| M11 | Anonymous Can't | **Yes.** A guest's Can't does not remove; override; floor of 2; chips can only mark in. | 1.4; 1.5 |
| M12 | "Everyone voted" auto-lock | **Yes.** Removed; now a prompt. | T3; section 6 |
| M13 | Open link; legal pack | **Yes.** Count before joining; "they know"; link reset; legal files listed. Who edits them is said two ways: n4. | 1.10; 10.1 |
| M14 | Stage A; the one-week plan | **Yes.** A paper pilot with true needs; nothing in code before 7 Dec. | 7.3; 10.1 |
| M15 | Pass marks | **Yes.** B1 and B2 can now fail. Events are listed. Agent marks stop the agent, not the loop. Small points: n8. | 10; section 6 |
| M16 | Missing booking outcomes | **Yes.** Rows 30 to 44, each with a rule. | Section 4 |
| M17 | "Confirm by" undefined | **Yes** for the hold itself (K7, K8). The same desk-hours problem remains for the table after the hold: see N2. | K6, K7, K24 |

Minors m1 to m13: all answered or listed as open in section 11. I agree with what section 11 leaves open.

## Decision 36 and B48: is the plan consistent with them?

| Point | Result |
| --- | --- |
| Simple mode is the default; the full vote is opt-in | Yes (1.0, 1.1, 5.2, section 6). One engine, a `mode` preset, as B48 asked. |
| "I'm in" is the vote | Yes. One tap is the RSVP and the pick. |
| "Let Tilly pick" | Yes. Shape D, organiser's tap locks, honest line. |
| No Maybe, Pass or Can't in Simple mode | Yes. The loss of Maybe in the open vote is flagged as a change to decision 17 (GD-16). |
| Friends' message cap | Yes. 2 or 3, inside B48's ceiling of 4. |
| Section 8 lifted only for consented Plansy-made groups | Yes. V1, WG5, behind the hand-run test, the badge and the advocate. Nothing in the plan depends on being inside a crew's own group. |
| WG0 to WG7 overlap | Settled in 7.4 with no duplicate build. WG-T's size (6 to 10 crews against 3 or 4) is honestly left to the founder. |
| Sizes | The table sums to 44. 35 + 5.5 + 3.5 = 44. With reviews about 59. Critical path 3 + 4 + 7.5 + 8.5 = 23, or about 17 from the contract. All correct. |

## Major findings

### N1. A confirmed table can be cancelled by timer while the group is on its way, and nothing says what happens next

- **Where:** plan, K14 (section 1.6), section 2.3 row "After an automatic confirm", the K14 row of the worked table in 1.6, section 1.3 (no transition), section 1.7 (no notice), section 9 night 5.
- **Evidence:**
  1. K14: when a table was confirmed with no fresh tap "and nobody answers by 2 hours before, it is released under the standing approval".
  2. The check goes out 3 hours before, so the organiser has one hour. For an 8:00pm Friday table that hour is 5:00 to 6:00pm, in traffic. Night 5 says so itself: "She is driving."
  3. It is rescued only by a reachable helper. The plan's own design makes most friends light guests who cannot be reached. Then the table goes at 6:00pm with four people in.
  4. The worked table is worse. Plan made at 4pm: the hold confirms at 5:50pm, the check goes "at once on confirm", and the release is at 6:00pm. The venue hears "confirmed" and, ten minutes later, "no longer needed".
  5. After that release there is no rule. No transition leaves `booked` for this case (T25 covers the venue cancelling, not Plansy). Section 1.7 has no notice for it. The card would still say "Booked". That is pass mark B9 failing by design.
- **Why it matters:** round 2 asked for a still-on check, not for an automatic cancel. Friends who tapped "I'm in" are the evidence that the night is on. Cancelling over one missed push turns a no-show risk into a no-table risk, which is worse for the customer.
- **Exact fix:**
  1. K14, replace the last two sentences with: "The check goes to the organiser, the co-organiser and every reachable person who is in. Any one tap on 'Still on' keeps the table. The table is released by timer **only** when it was confirmed with no fresh tap **and** fewer than 2 people are in at 2 hours before. In every other case with no answer, the table is kept, the desk is alarmed, and in desk hours the desk calls the organiser."
  2. K14, add: "When the confirm comes later than 3 hours before the table, the check is skipped; the guards in 2.3 were just passed."
  3. T25, add the trigger "a release under K14". The organiser is pushed at once; the card stops saying "Booked"; walk-in places are shown. Add that row to the "Who hears what" table in 1.7 and one row to section 4.
  4. Fix the K14 cell for "Made 4:00pm" in the worked table, and night 5.

### N2. A table booked by the desk for a time when the desk is closed has nobody behind it

- **Where:** plan, K6 and K24 (section 1.6), section 2.5 (agent route column), section 2.7, T25, K14, K15, pass marks B9 and B12. Applies to stage A and to stage B while the desk or console stands in for the agent.
- **Evidence:**
  1. K24: the desk works Thursday to Sunday, 10:00 to 21:00. K6 limits **sends** to those hours. K7 keeps a hold's confirm-by inside them. Nothing limits the **table time**.
  2. So the desk can book on Sunday for a Tuesday dinner. On Tuesday the organiser taps cancel. Section 2.5 says "the tap sends it (K15)". Nobody is at the desk until Thursday. The venue keeps a table for a group that is not coming.
  3. The other direction is worse. The venue writes "sorry, we can't keep your table" to the desk's WhatsApp line on Monday. Nobody reads it. T25 never fires. The group arrives with a card that says "Booked with Plansy".
  4. The same holds after 21:00 on any day: a 9:30pm table, a "running late" tap at 9:10pm, a venue message at 9:15pm.
  5. Section 2.7 covers one case only (an unread cancel inside 2 hours). K24 says "every plan uses the self routes" on closed days, but does not say whether that means the day the plan is made or the day of the table.
- **Why it matters:** this is the pilot's most likely way to fail B9 ("false booked") and B12 (cancels on time). It is not a rare corner: office lunches and birthdays fall on closed days.
- **Exact fix:**
  1. K24, add: "While a person stands in for the agent, the desk route (hold or request) is offered only when the **table time** is inside desk hours. For any other table the app offers the self routes and says why."
  2. Section 2.5, add a row: "**Any agent-route cancel, change or late notice when the desk is closed or it is outside K6:** the organiser gets the text and a Call button (the self-route column), and the card says the venue has not been told yet."
  3. K24, add: "The desk line is read at 10:00 on closed days for venue messages about live tables; a cancel found there triggers T25."
  4. Add one G8 test for each of the three lines.

## Minor findings

**n1. A hold on an RSVP plan: the confirm moment is implied, not stated.** Section 2.3 confirms "when the plan locks on the held place". A shape D plan is already locked when the hold is asked. Night 2 shows the intent. Fix, one line in 2.3: "For shape D the lock moment is K4, and sharing the plan counts as the organiser's own lock tap."

**n2. The hold's release is quick for plans made a day ahead.** K2 locks at K1 plus 15; K7 is K1 plus 20. If a guard fails, the organiser has five minutes to answer the push. And the guard "opened the plan in the last 3 hours" is rarely true at a noon cutoff for a plan made the evening before. This follows round 2's own advice too closely. No harm reaches the venue (it is a polite release), so this is minor. Fix: K7 = K1 plus 45 minutes; guard = "opened the plan since the hold was asked, or in the last 12 hours".

**n3. Three small timer slips.** K9 says "a prompt to the organiser" without naming it; the worked table uses the booking prompt at the lock (3:15 plus 60 = 4:15). Name it. Night 6 chases at 12:30 on a Friday at noon; K10 says 30 minutes outside peak, so 12:40. Night 5 asks the helper at 5:30; at 5:00pm the table is exactly 3 hours away, not "under 3 hours", so K9 gives 6:00pm. Say "3 hours or less".

**n4. Who edits `docs/legal/` is said two ways.** Sections 1.10 and 2.4 say "G0 updates" and "G0 changes the wording". Sections 7.1, 7.2 and 7.4 say WG3 is the only editor. `TRACKER.md` shows WG3 as merged, so the new points need a follow-up row with a size. The stage A consent line has the same split (10.1 says G0 writes it). Fix: one sentence, and one row for the orchestrator.

**n5. Reachability leans on WG2 and the live number, and neither is in the dependencies.** "Get updates on WhatsApp" is WG2's (7.2, G7). G5's test needs it on the simulator. G5's "Needs" and stage B's "Needs" do not list WG2 or the live number. Without them only app members are reachable and B8 may have nobody to count. Fix: add WG2 (contract) to G5 and stage B, and say what stage B does if the number is not live (the lines to post; B8 recorded only).

**n6. Simple mode has four loose ends.** (a) "The organiser's pick" is not defined in Simple mode: say it is the organiser's own "I'm in, B works" tap. (b) "Everyone who is in has voted" is always true in Simple mode, so the T3 prompt would show after the first friend's tap; limit it to "the number in equals the head count". (c) Re-pick eligibility (1.8) has no Simple mode case; add "picked an option that did not win". (d) A guest with a need the options do not meet has only "Can't make it". Add a small link, "None of these work for me", that sends a private note to the organiser. It costs the friend nothing unless they need it.

**n7. The step counts are true for the start, not for the night.** "About 6 taps to share, then 1 to book" leaves out what the organiser does on a normal pilot night: adding names, the lock prompt, sending the venue message, "Did they say yes?", posting the decided card, the still-on check, "We're here". Section 9's own walks show 7 to 12. "The organiser shared in 4 steps" is 3 steps; the fourth is Book. A first-time friend also types a name. Nothing here breaks the founder's rule, but say it plainly. Fix: add a row to 1.0, "the whole night for the organiser, self route: about 12 to 15 taps over the day"; record the organiser's total taps as a no-mark measure in 10.2; count B3 for first visits and return visits apart.

**n8. Pass-mark details.** B4 counts "taps and steps" but section 6 lists only `create_to_share_ms`; add the tap count event. "24 of 30" and "19 of 20" should be written as shares, since the pilot may have more or fewer. Stage A is said to decide whether the open vote is built, but stage A ends after wave 3 starts, and the open vote has no separate size in G5 or G6; give it one (it looks like about 3 days) so it can be held back.

**n9. The venue fee still appears.** Section 3 ("seated proof and the fee"), GV ("billing rules", "Fable for fee rules") and GV's "Needs: GD-6". Decision 37 parks venue payments "later, if ever". Fix: mark these lines "only if decision 37 changes".

**n10. Two approval details.** On account deletion the cancel can be sent up to 24 hours after the delete tap; a single tap lives 30 minutes (K19). It needs a standing action of its own. A K14 release cancels a **confirmed** table but uses the hold-release wording ("thank you for holding it"); give it the cancel wording on the hold sheet.

**n11. Three schema and table loose ends.** A light guest may tap "We're here" (1.2), but `visits.user_id` is required and points to a signed-in user; say the plan moves to `happened` without a `visits` row for a guest. Section 4 row 3 ("In, but later") points to 1.5, which has no such rule. "One hold per crew per night" has no rule for a plan made without a crew; use the organiser instead.

## What is sound

- One place for every number, with a worked table that is also a test fixture. This is the single best change.
- Simple mode as a preset on one state machine, with the open vote trimmed.
- The standing approval: narrow, shown word for word, and honest about the legal promise it changes.
- T25 and the "Table lost" label.
- Stage A as a small paper pilot inside the legal cover that exists, and stage B gated on real cover.
- Open questions left to the founder are named as open (GD-16 to GD-18, WG-T's size).

## To pass

Write in the four lines of N1 and the four lines of N2. The minors can go to the open list in section 11 or to G0.

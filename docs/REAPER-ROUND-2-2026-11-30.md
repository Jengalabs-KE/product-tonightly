# Reaper round 2: audit of the group loop build plan

Date: 30 Nov 2026. Independent audit of two documents:

- `plan/12-group-loop-build-out.md` ("the plan", version 6)
- `docs/REAPER-2026-11-30-group-loop-and-personas.md` ("the review")

Checked against: the repo rules file, `DECISIONS.md`, `TRACKER.md`, `docs/product/04`, `07`, `11`, `14`, `docs/legal/01` and `02`, `plan/02`, `plan/03` section 8, `plan/04`, the one-week plan (`plan/11-one-week-plan.md`, named `plan/09-one-week-plan.md` when this audit started), `briefs/B03`, `briefs/B06`, `packages/huddle-engine/src/lock.ts`, `apps/api/src/modules/approvals` and `bookings`, and the bookings and plans migrations in `supabase/migrations`.

The founder's scope is taken as fixed: user side only; no venue fees, claims or dashboards; the customer's booking agent is in. Nothing below argues with that.

## Verdict

**FAIL.**

| Severity | Count |
| --- | --- |
| Critical | 0 |
| Major | 17 |
| Minor | 13 |

The direction is right. The organiser carries the plan, friends tap once, a table gets booked, the night is counted. None of the findings says "stop". They say the plan cannot be handed to builders yet. The timers collide on same-day plans. The hold can confirm a table with nobody watching. Several rules are written two ways. The pilot's first stage cannot run this week as described, and some pass marks cannot fail or cannot be counted.

Most fixes are a line or a table row. A version 7 that takes the majors should pass.

## My own three nights (plus one)

None of these is in section 9 of the plan.

**Night A. Saturday nyama choma for 9 on Kiambu Road, decided the same morning.**
- 11:00: Wanjiru makes a plan for 2:00pm and shares it. The cutoff is 12:30 (90 minutes before).
- 11:30: the `organiser_silent` timer fires, because it is 2.5 hours before the time and there is no lock. Achieng gets "Wanjiru is quiet. Can you book?" Wanjiru is not quiet. The vote is still open (M1).
- 12:00: the walk-in rung fires ("nothing booked 2 hours before") while the plan is still voting (M1).
- 12:30 to 12:45: the plan locks. It is now inside 2 hours, so the agent may not message the venue. The re-pick window ("until 90 minutes before") is already closed (M1).
- The venue is a choma joint. A waiter answers a mobile phone. The real "booking" is ordering 3 kg of goat an hour ahead, with M-Pesa up front. The agent may not promise payment, so Wanjiru calls herself.
- Result: the night works, by her own call. The app sent one wrong message and showed one wrong screen. The agent did nothing.

**Night B. Friday drinks for 7 in Westlands. The venue says yes, then cancels.**
- Thursday: the agent holds a table. Friday noon: the plan locks, the agent confirms. Plan is `booked`.
- Friday 5:10pm, for 7:00pm: the venue writes "sorry, private event tonight, we can't keep your table".
- The plan has no rule for this. No transition leaves `booked` when the venue cancels (M8). It is inside 2 hours, so the agent cannot ask the runner-up. The organiser's push budget is spent, and decision 13 holds venue messages back in quiet hours.
- Result: the group can arrive at a venue with no table, with a card that says "Booked with Plansy". This is pass mark 19 and 20 failing at once.

**Night C. Sunday family lunch for 10 in Karen, planned on Thursday.**
- Thursday: Wanjiru adds six relatives by name and taps "Ask them to hold a table". The cutoff is Saturday 20:00.
- The venue says: "For 10 we need KES 5,000 on our till to hold it." She pays and taps "Deposit paid".
- Saturday afternoon: three more are added. Head count 13.
- Saturday 20:15: the plan locks on the held place. The head count is not within 2 of the approved 10, so the confirm needs her tap. She is at a wedding. The "confirm by" time passes.
- The rules now collide. Rule 2 says the venue must hear "confirmed" or "released" by that time. The hold cannot be confirmed without a tap. A release would throw away her deposit (M2).
- Also: on a Sunday-to-Wednesday evening the pilot desk is closed at 20:00, so nobody is there to send anything (M17).

**Night D. The Thursday crew, and a fork.**
- Otieno repeats the weekly plan and taps "hold our usual time". Achieng wants somewhere else and taps "Start my own plan". She also taps hold, at the same venue Otieno held last week.
- The pinned crew link "always opens the current plan". There are now two (M16).
- Two holds go to venues for overlapping people. The goodwill limit counts per organiser, so both pass.
- Two weeks later Otieno deletes his account with a table confirmed for Thursday. The privacy notice says his plans are deleted. Nothing cancels the table (M16).

What the nights say: the loop works when the organiser calls the venue. The agent adds real value only on plans made a day or more ahead. On same-day plans the timers fight each other. The agent's hardest cases are after the yes, not before it.

## Major findings

### M1. The timers collide on same-day plans

- **Where:** plan, section 1.6 (`plan_deadline`, `organiser_silent`), section 1.8 ("When"), section 2 (rung 7, and "no agent WhatsApp request inside 2 hours").
- **Evidence:** the same-day cutoff is "the earlier of 2 hours after creation or 90 minutes before the time". Four other clocks assume the plan is locked earlier than that:
  1. `organiser_silent` fires "2.5 hours before the time with no lock". A plan made at 4pm for 8pm has its cutoff at 6pm, yet the helper prompt goes out at 5:30pm.
  2. Rung 7 offers walk-in places when "nothing booked 2 hours before". With a cutoff 90 minutes before, the plan is still voting.
  3. The agent may not send a request inside 2 hours. A lock at 90 minutes before means the agent route is never open for these plans, unless a hold was tapped earlier.
  4. Re-pick asks run "from the lock until 90 minutes before". With a lock at 90 minutes before, the window is zero. R7 says it fixed this.
- **Fix:** make the same-day cutoff "2.5 hours before the time, or 2 hours after creation, whichever is earlier", with the 20-minute floor kept. Make `organiser_silent` fire only after the cutoff prompt has gone unanswered, never on "no lock" before the cutoff. Start rung 7 only from `locked` or `booking`. Add one worked table to 1.6 with three plans (made 1pm, 4pm and 6:30pm for 8pm) showing every timer's clock time.

### M2. A hold can be confirmed with nobody watching, and can get stuck

- **Where:** plan, T22, T23, T4, section 1.6 (`still_on_check`), section 2.1 (Confirm row, honesty rule 2), section 9.1a night 5.
- **Evidence:**
  1. T4 locks the plan by timer when the organiser does not answer. T23 then confirms the held table "without a new tap". The plan praises this: "Booked at 3:15pm with nobody doing anything."
  2. There is no guard on who is in. A plan with zero replies and a silent organiser gets a confirmed table for 6.
  3. `still_on_check` runs only "when the table was confirmed more than 24 hours ago". A same-day confirm gets no check at all.
  4. If the head count moved by more than 2, the confirm needs a tap. If the tap does not come by the "confirm by" time, the plan does not say what happens (night C). Rule 2 says the venue must hear something. A release after a deposit loses the customer's money.
- **Why it matters:** this is how no-shows are made. The venue will blame Plansy, whose name is on the message.
- **Fix:** auto-confirm only when the organiser has opened the plan in the last 3 hours, or tapped the lock themselves, and at least 2 people are in. Otherwise send the organiser one push ("Confirm the table at Mama Rocks?") and release at the "confirm by" time if there is no answer. Run `still_on_check` on every confirmed table, at 3 hours before or at once if the confirm is later than that. For a count outside the approved range: confirm at the approved count and draft the change. Never auto-release a hold once "Deposit paid" is set; ask the organiser.

### M3. The hold's "one tap covers later sends" does not fit the approvals gate

- **Where:** plan, T22 to T24, section 2.1 rule 6, section 6 (data model row), G2, G8. Existing: `apps/api/src/modules/approvals/routes.ts` lines 7 to 13, `gate.ts`, `user_approvals` in `supabase/migrations/20261130100500_b08_06_bookings_payments.sql`, `plan/03` section 8.1.
- **Evidence:** today an approval lasts 30 minutes, is used once, and must match the sent details exactly by hash. The plan needs one tap to cover a confirm hours or a week later (night 2), with a head count "within 2", plus a release, plus a cancel after a swap. `user_approvals.action` has no hold action. Section 6 lists no change to `user_approvals` or to the gate. No workstream owns `modules/approvals`.
- **Also:** `docs/legal/02` section 3 and `docs/legal/01` both promise "never sends, changes or cancels a booking without your tap. The screen shows exactly what will be sent." Auto-confirm and auto-release are sends the user did not see word for word.
- **Fix:** add a "standing approval" to the spec: actions `hold_send`, `hold_confirm`, `hold_release`, `booking_cancel_on_swap`; an expiry equal to the "confirm by" time; allowed ranges stored in `details` (place, slot, head count from N-2 to N+2); one use per action. Show those later messages on the hold sheet, word for word. Put the gate change in G2 (schema) and G4 or G8 (code), and name the owner of `modules/approvals`. Add the legal wording change to G0.

### M4. Cancel and move are written two ways

- **Where:** plan, T10, T12, T13 against T24, section 1.7 (Cancelled or moved row), section 2.1 (Cancel row); G3 acceptance against G8 acceptance. Review, scenario 14 and the re-pick table ("A booking already made").
- **Evidence:**
  - T12: "A cancel message to the venue is drafted for the tap." T24 and 2.1: the cancel tap is the approval and the agent sends within 5 minutes.
  - G3 test: "cancel with a confirmed booking produces a drafted venue message and no automatic send". G8 test: "a plan cancel with a confirmed table sends one cancel". Both cannot pass.
  - T13 and scenario 14: moving the day drafts a **change** to the booking. T24 and 2.1 (Cancel trigger "Plan cancelled or moved"): moving the day **cancels** the table.
  - Review, re-pick table: after a swap "a cancel message is drafted for the organiser's tap". Plan 1.8: the agent cancels; the swap tap approved it.
- **Fix:** one rule per route. Agent route: the cancel sheet shows the exact venue message; the tap sends it. Self route: the organiser gets the text to send. Move day: always a change request first; cancel only if the venue says no and the organiser taps. Rewrite T10, T12, T13, the G3 test and the review rows to match.

### M5. "Ask both" breaks "one hold per plan" and "never two venues at once"

- **Where:** plan, section 2.1 honesty rule 5, against GD-5, T22, rung 4, the closing rules of section 2, G2 test 3 and G8 part 2 tests. Existing: `plan/03` section 8 scope; index `bookings_one_active_per_plan`.
- **Evidence:** rule 5 allows "an explicit 'ask both' on the hold sheet". GD-5 and T22 say "One hold per plan". G2 enforces one by an index. G8 tests "a second hold on the same plan is refused". Section 2 keeps "never two venues asked at once".
- **Fix:** delete "ask both" from the pilot. If the founder wants it later, it is a new decision with its own goodwill rule.

### M6. The head-count rule has four versions

- **Where:** plan, section 1.4 (Drop after booking), section 2.1 (Change row), T22, G8 part 2 test, section 9.1a night 2. Existing: `plan/03` section 8.6; `docs/product/07` section 5.
- **Evidence:**
  - 1.4 and 2.1: a change of 2 or more needs the organiser's tap. G8: a change of 1 sends nothing, of 2 sends one message after a tap.
  - T22: a head count "within 2" of the approved one is confirmed with no tap. So a move of exactly 2 both needs a tap and does not.
  - Night 2 in 9.1a: 12 to 11 gets "one tap to approve". By T22 it needs none.
  - `plan/03` 8.6: a change of 1 or 2 is told to the venue with no tap; more than 2 is drafted. `07`: drafted when "more than 2".
  - G0 promises "one party-size rule across `04` and `07`" but does not list `plan/03` 8.6.
- **Fix:** one rule everywhere. Suggested: a change of 1 is told on arrival; a change of 2 or more needs a tap; a hold confirms without a tap only when the count is within 1. Add `plan/03` 8.6 to G0's list.

### M7. The re-pick deadline has two values

- **Where:** plan, GD-12, section 1.8 ("When" and "Quick re-pick"), G1 acceptance test 16. Review, scenario 23 and the re-pick table.
- **Evidence:** GD-12: "Not offered ... inside 3 hours." Section 1.8 and R7: until 90 minutes before; 3 hours only when a table is confirmed. G1 test 16: "false inside 3 hours". The quick re-pick runs "20 minutes, or until 3 hours before the time if sooner", so an ask allowed at 2.5 hours before starts a re-pick whose end has already passed.
- **Fix:** reword GD-12 to the 1.8 rule (the founder accepted the 3-hour wording, so note the change). Fix test 16. End a quick re-pick at "20 minutes, or 75 minutes before the time if sooner".

### M8. The state machine has no exit from `booking` on the night, and none from `booked` when the table is lost

- **Where:** plan, sections 1.2 and 1.3 (T9, T11, T12, T17), section 3.2.
- **Evidence:**
  1. A self-route tap puts the plan in `booking`. If the organiser never answers "Did they say yes?", the plan stays there. T11 ("We're here") starts only from `booked` or `locked`. T17 (expire) also. This is the most common pilot path, and it cannot reach `happened` or `expired`. Pass marks 9 and 10 depend on it.
  2. T9 sends the plan back to `locked` on "no reply at 45 minutes". For a self route the plan waits 2 hours 45 minutes (section 3.2, night 6). T9 does not say which route it means.
  3. Nothing leaves `booked` when the venue cancels after its yes (night B), when the organiser reports "they cancelled on us", or when the door has no record. `plan/03` 8.6 has `cancelled_by_venue` for the booking, but the plan has no matching transition.
  4. T12 says cancel is possible from "any open state". "Open" is defined as `gathering` / `voting`. Cancel from `locked`, `booking` and `booked` is clearly meant (T24) but not written.
  5. Is `held` a "waiting state" for the 2-hour hard stop in `plan/03` 8.3? A held table on a plan still open at 2 hours before would become `expired`.
- **Fix:** T11 and T17 also start from `booking`. Add T25: `booked` to `locked` when the venue cancels or the organiser reports the table lost; always pushes the organiser at once (outside the message cap and quiet hours); offers the runner-up, a call script and walk-ins. Split T9 by route. Write T12's "from" as every state except the three end states. Say that `held` is not ended by the hard stop; the "confirm by" time ends it.

### M9. The RSVP shape has no clear life

- **Where:** plan, section 1.1 (shape D), T1, T4, section 1.6 (`plan_deadline`, RSVP row), rung 4, night 2.
- **Evidence:** T1 says shape D "goes straight to T4". T4 is the cutoff timer with a 15-minute "Lock on X?" prompt. That is the wrong door. Rung 4 says an RSVP plan sends a request "at once", so the plan is locked at share. Yet the timer table gives it an "RSVP by" cutoff two days before. A builder cannot tell which state the plan is in between share and "RSVP by", or what the cutoff does to a plan that is already locked. Night 2 has friends still joining after "RSVP closes".
- **Why it matters:** the review calls this "the most used shape".
- **Fix:** shape D is `locked` at share, lock reason `organiser_pick`. "RSVP by" is not a plan state. It is a timer that prompts the organiser to confirm the final number with the venue. Late taps after it follow the late-joiner rule. Say whether Can't and re-pick asks exist on shape D (suggest: no).

### M10. Most friends cannot be reached, yet several rules need to reach them

- **Where:** plan, section 1.4 (light guest: "cannot ... get reminders"), section 1.6 (`organiser_silent`), section 1.7 (table), section 1.8 (quick re-pick, "the asker is told"), night 5.
- **Evidence:** the plan's own design makes most friends light guests: a first name and a browser token. They get no push and no WhatsApp message. But:
  - The silent-organiser helper is "the most active member in". In a real crew that may be nobody the app can message.
  - A quick re-pick lasts 20 minutes with "one push to people who are in". Light guests see it "on next open". It will usually end with only the organiser's vote, and a tie keeps the current place.
  - A light guest who sends a re-pick ask "is told" the answer. There is no way to tell them.
  - "It's on", the reminder, "We're here" and "Did you go?" reach only signed-in members. Pass marks 9 and 10 lean on these.
- **Fix:** right after "I'm in", offer one button: "Get updates on WhatsApp". It opens the guest's own WhatsApp with a pre-filled message to the Plansy number. That is user-started, so it is allowed and it is the opt-in. Offer the helper role and the quick re-pick only when at least one other reachable person is in; otherwise give the organiser a drafted line to post in the group. Count "reachable friends per plan" in the pilot.

### M11. "Can't" is an anonymous veto that anyone with the link can cast, more than once

- **Where:** plan, GD-11, section 1.4 (light guest; name chips), section 1.5 (Can't), section 1.9 ("Not allowed").
- **Evidence:**
  1. A light guest is "one per browser per plan". A private window is a new browser. One person can be three guests.
  2. Each guest gets one Can't. It removes a place for everyone. The reason is private. It shows as "doesn't work for someone, no name".
  3. The organiser may not pick a place that has a Can't. So one unverified visitor can remove the organiser's own choice, and the organiser can neither see who nor undo it.
  4. Extra guests also add In votes. Names show on In, so the organiser may notice, but nothing stops it.
  5. Name chips ("Are you Brian?") let anyone with the link become Brian, vote as him or mark him out.
  6. Six people, six places, one Can't each: the whole list can be emptied.
- **Why it matters:** the fairness rule is only as strong as its weakest input. A forwarded link is enough.
- **Fix:** a Can't from a light guest counts only after a phone code, or else is shown to the organiser as "a guest can't do this one" with Keep and Remove. The organiser can always see a count of Can'ts per place and can override any Can't that is not a profile limit (allergy, diet, faith, age), with an honest line on the decided card. Cap removals: Can'ts can never take the list below 2 places. A chip claim is shown to the organiser ("Brian joined from the link") and can be undone.

### M12. "Everyone has voted" can lock the plan minutes after it is shared

- **Where:** plan, T6 ("As today") against T3. Existing: `packages/huddle-engine/src/lock.ts`, `turnout()` and `lockStatus()`.
- **Evidence:** the engine locks at once when every person who is in has voted on every place. Today that is safe because joining takes a sign-in. Under the new rules, the organiser plus one quick friend who taps In or Pass on three places (or "Maybe to all") are "everyone in". The plan locks automatically, with no organiser tap. The other four friends open the link to a closed vote. T3, which has more evidence behind it, still needs the organiser's tap.
- **Fix:** drop T6 as an automatic lock. Fold it into T3: when everyone in has voted, show the organiser the same "Lock now?" prompt. Or keep T6 only when the number in equals the head count the organiser set.

### M13. An open link shows who will be where, and the legal pack is not in the plan

- **Where:** plan, GD-3, GD-4, GD-10, section 1.4 (named guests, chips), R12 (stable crew link), G0 scope, G11. Existing: `docs/legal/01` (sections on bookings, sharing, deletion), `docs/legal/02` section 3, `docs/legal/07`, `docs/legal/08`; the one-week plan's limit of "about 20 named testers" before the advocate's review.
- **Evidence:**
  1. The plan card opens with no sign-in. It shows first names of who is in, the venue and the time. The link lives in a WhatsApp group and can be forwarded.
  2. R12 makes one crew link that "never changes and always opens the current plan". Anyone who ever had it can see where the crew will be, every week.
  3. Named guests are typed in by the organiser. Brian's name is shown to every visitor before Brian knows the app exists.
  4. G0 owns no file in `docs/legal/`. The plan mentions a privacy line only for GD-3. Not covered: named guests, light-guest tokens, the organiser reliability count (honesty rule 8), venue contact-permission records, messages to venues that never agreed to Plansy's terms (the notice says "Venues must delete this after 90 days"), and the changed "never without your tap" promise (M3).
  5. G11 needs at least 12 crews, so 60 or more people plus venue staff, starting this week. The one-week plan accepted the missing advocate review and regulator registration only for about 20 named testers.
- **Fix:** before "I'm in", the card shows a count ("Wanjiru + 3"), not names. Names show after the visitor has joined. The organiser can reset a plan or crew link, and the crew link shows nothing until the visitor has joined that crew once. Named guests show to others as a first name only after the organiser confirms "they know". Add `docs/legal/01`, `02`, `07` and `08` to G0, and add the advocate's review of these points to decision 21. State the pilot's size and its legal cover in G11, or cut stage A to the 20 named testers.

### M14. Stage A cannot start "this week" as written, and it collides with the one-week plan

- **Where:** plan, section 2.1 (dependency table), G8 part 1, G11, the Order table (wave 0), the last line of 9.4. Existing: `plan/11-one-week-plan.md` (no staging until Wednesday; SMS account on the founder's list; B29 due Saturday; B45 changing the guest page); `apps/api/src/modules/bookings` (a README only); `TRACKER.md`.
- **Evidence:**
  1. "Stage A can start this week. It needs one phone line and one person." The guest page is not on any public address yet. It still asks for a phone number and a code, and the SMS provider is not bought.
  2. The built page runs the old rules: quorum, the extension, no "Just pick", no RSVP shape, no head count. Stage A would test the loop the review says is dying.
  3. Section 2.1 says the desk "log each step in the desk console (G8) so the app shows the same statuses". The console is wave 2. The bookings module it writes to is empty. In wave 0 there is nothing to log into.
  4. The plan never mentions the one-week plan. Both want the same builders in the same week. G3 and G6 change `modules/plans` and the mobile plan screens while B16, B17 and B45 are in flight. The one-week plan has B29 merged by Saturday; this plan treats B29 as far off.
- **Fix:** define stage A honestly as a paper pilot: the organiser uses whatever exists (or only a WhatsApp message and a shared sheet); the desk works from a printed checklist and a private spreadsheet with fixed columns. List its true needs: a phone line, a person, a sheet, consent wording. Move the desk console to stage B. Add a short section that places G0 to G11 against the one-week plan: which goes first, and who waits.

### M15. Several pass marks cannot fail, or cannot be counted

- **Where:** plan, section 9.4 (table and decision rule), section 6 (Metrics row).
- **Evidence:**
  1. **Mark 1 cannot fail.** T4 locks every shared plan at the cutoff plus 15 minutes. "Plans that reach locked" will be near 100% by design. It is one of the four gate marks.
  2. **Mark 2 is set by the timer.** The same-day cutoff is at most 2 hours after creation. The no-go line of 240 minutes cannot be reached.
  3. "Every number comes from the event log, except the two interview marks." Not so. Marks 5 and 6 need tap and time tracking on the page. Mark 11 needs a message count per person. Marks 19 and 20 need the venue's side of the story. Section 6 lists only five new events, none of these.
  4. In stage A there is no event log for bookings at all (M14). Marks 7, 10 and 15 to 20 are tagged stage A.
  5. Mark 14 needs 14 days after a crew's first plan. A stage is "at least two weekends".
  6. Mark 16 asks for a median venue reply of 30 minutes. R5 quotes a venue that confirms "within 1-2 hours". A slow venue is not a product failure, yet "no mark at no-go" lets it block a Go.
  7. Mark 17's no-go is "any hold left open". The rule line then says one miss only "pauses holds". The two disagree.
  8. With 12 crews, one crew is 8 points. "1 in 10" and "40%" are too fine for the sample.
- **Fix:** replace mark 1 with "decided by a person": plans locked by vote, early agreement, organiser pick or chat, not by `default_pick` with zero replies. Replace mark 2 with "median minutes from share to the first reply by a friend". Add the missing events to G3, G5 and G6 (link opened, tap count to "I'm in", create-to-share time, message sent per person). Count marks 19 and 20 by a call to the organiser the next day, and say so. Give stage A its own short list of marks, counted from the desk sheet. Make mark 16 "recorded, no pass mark". State marks as counts of crews ("at least 5 of 12").

### M16. Booking outcomes missing from the scenario table and the agent spec

- **Where:** review, "Every possible outcome", Part 2 (29 rows); plan, sections 2, 2.1, 3.2; G10 (one test per row).
- **Evidence:** none of these has a row, a transition or a test:

| Outcome | What is missing |
| --- | --- |
| Venue says yes, then cancels | See M8. |
| Wrong or dead venue number | A permanent send failure leads to rung 5, which dials or messages the same number. "Did they say yes?" has no "Wrong number" answer. A recycled number means a stranger gets the customer's name and plans. Vendor data makes this likely. |
| Agent and organiser both book | The self routes are "always offered beside the agent route". An organiser who taps Book, then calls as well, makes two bookings at one venue. So does a helper plus the organiser. |
| The hold request is never answered | Rung 5 offers a self-sent **booking**, not a hold. The plan is still open. What the organiser should send is not said. |
| The venue sets its own hold limit ("we can hold until 5pm") | The reply reader knows only another time for the table. |
| Venue asks for a card number or a payment link | "Deposit asked" passes the venue's words on. It should say that card details never go through Plansy or the desk. |
| Two plans, same crew, same night | The crew link "opens the current plan". Two holds for the same people. Goodwill limits count per organiser, not per crew. |
| Organiser deletes their account, or leaves, with a table held or confirmed | `docs/legal/01` deletes their plans within 14 days. `bookings.plan_id` and `requested_by` become null. Nothing cancels the table. |
| A hold or table on a plan that expires | T17 ends the plan. The booking's end state is not said. |
| "No-show" | Honesty rule 8 punishes "one no-show". Nothing defines it. In the pilot the only source is the organiser's own "No" to "Did you go?", which punishes honesty. |

- **Fix:** add these rows to the scenario table, with a transition and a G10 test each. Short rules: the agent messages only numbers the desk has confirmed by a call (this also settles GD-18 option (a)); add "Wrong number" to the sheet and flag the place; a self-route tap while an agent attempt is active withdraws the agent's attempt first; account deletion or the organiser leaving first cancels or releases, or hands the booking to a helper; a no-show counts only when the venue says so.

### M17. The hold's "confirm by" time is not defined, and often falls when the desk is closed

- **Where:** plan, T22, section 1.6 (`hold_release`), section 2.1 (Hold row, desk hours row), pass mark 17.
- **Evidence:** the plan never says how "we confirm by" is worked out. The examples use the cutoff plus 15 minutes. The organiser can move the cutoff after the venue has been told a time. The suggested desk hours are Thursday to Saturday 11:00 to 22:00, other days 11:00 to 15:00. Lunch plans made ahead cut off at 20:00 the evening before. RSVP plans cut off at 20:00 two days before. On Sunday to Wednesday evenings the desk is shut, so in stage A nobody can confirm or release at that time. Mark 17 demands 100%.
- **Fix:** define `confirm_by` as the cutoff plus 20 minutes, moved to fall inside desk hours (stage A) and inside 09:00 to 21:00 (`plan/03` 8.1). If the organiser moves the cutoff later, the venue gets one "may we confirm by X instead?" message, or the cutoff cannot pass the promised time. Show the organiser the promised time on the hold sheet.

## Minor findings

**m1. The opening line contradicts the table.** Plan, section 0, first paragraph: "GD-5 and GD-6 are deferred". The table says GD-5 is decided. G0's "Needs" says "GD-1 to GD-15 (answered)", but GD-6 is deferred. Fix: "GD-5 decided as reworded; GD-6 deferred."

**m2. Totals that do not agree.** Plan, section 7: MVP total 35 agent-days (the table does add up to 35). Section 9.2: "the MVP total stays at about 32". Critical path "about 15 working days": G0 1.5 + G1 3.5 + G3 5.5 + G6 7 = 17.5, before reviews. Fix both numbers.

**m3. Stale tracker facts and a file-name clash.** Plan, top: "B45 is the last one in use". `TRACKER.md` has B46, B47 and B48. B48 is a running "group flow practicality audit", which overlaps this plan. There are also two files numbered 10 in `plan/`, and `TRACKER.md` B46 already says "`plan/10`" for the other one. Fix: renumber, and say how B48 relates.

**m4. Scope lines that miss work.** G3's scope says "transitions T1 to T17"; T18 to T21 are in its tests but not its scope, and T22 to T24 have no API owner named. R9 (the "then:" line), R10 (leave the first plan) and R12 (the crew link) are in no workstream's scope, file list or tests, and not in section 6. G4, G8 and B29 all own `apps/api/src/modules/bookings`; `plan/04` gives it to B29 alone. Fix: add them, and give G4 a sub-folder.

**m5. The 45-minute rule has three wordings.** T9: "no reply at 45 minutes". Rung 5: "no reply 45 minutes after one chase" (that is 65 minutes or more). Section 2.1: chase at 20, rung 5 at 45. `plan/03` 8.3 also lets the organiser "keep waiting once more for 30 minutes". Fix: "45 minutes from the first send" everywhere, and say whether the extra wait stays.

**m6. Desk hours have three versions.** `docs/product/07`: Thursday to Saturday, 5pm to midnight. `plan/03` 8.3: 10:00 to 23:00. Plan 2.1: Thursday to Saturday 11:00 to 22:00, other days 11:00 to 15:00. That is about 49 hours a week for "one person". G0 does not list this change. Fix: one set of hours, in G0, with the staffing named.

**m7. The review is out of date against the plan, and G0 and G10 are built from the review's table.** Scenario 11 still says 30 minutes and 3 hours (plan: 60 minutes and 2.5 hours). Scenario 23 says "inside 3 hours". Question 3, point 3 says a push after 30 minutes (plan: 45). The ladder's build note still wants "a tick-box on the venue claim page". The keep list still has "the light venue page". Fix: move the scenario table into the plan as the one source, and mark the review's copy as history.

**m8. GD-10 changes decision 4 without saying so, and leaks anyway.** `DECISIONS.md` 4: "Keep live totals". GD-10: "Totals shown after your own vote". The plan says GD-4 "fits decision 4" and is silent on GD-10. Also, the nudge text carries "the live score", the link preview shows who is in, and the guest page's top button names the leader. So the shuffle and the hidden totals are undone before a friend votes. Fix: note the change to decision 4. Accept that the leader is public and drop the claim that order and totals prevent bandwagon, or keep the leader off the top button until the visitor has voted.

**m9. Loose ends in the winner rule.** Plan, section 1.9. The guard ("more than half the voters passed") has no "why this won" line, and "voters" is not defined (on that place, or on the plan). Step 4 needs start points; light and named guests have none, and location needs consent. It is not said whether the organiser's own pick counts as an In (night 4 needs it to). "Two asks per plan" does not say whether the free late-joiner ask counts. Fix: one line each.

**m10. Helper wording and rights.** Section 1.7 still says "Still there? Sam can take over"; R4 made Sam a helper. Section 1.2's "Who can act" and T8, T19 and T20 name only the organiser; it is not said whether a helper can answer a re-pick ask, cancel, or report "They said yes". Fix: one row listing what a co-organiser may do.

**m11. The message cap is counted three ways.** Section 1.7: a friend gets at most 2 ("It's on" and one reminder). R14: "2 for a friend ... before the day". Night 2 counts 2 reminders and leaves out "It's on". Decision 15 has a day-before reminder at 18:00, and there is a start-time reminder, "Did you go?" and the review prompt. Fix: list the capped messages by name, say which sit outside the cap, and make mark 11 count the same set.

**m12. WhatsApp and call details not yet covered.** (a) GD-18 says "a recorded yes". If that means a recorded call, the venue must be told; `docs/product/07` already says never to record otherwise. Say "noted in the log". (b) The person who picks up may not be able to agree for the business; note the name and role. (c) Many venue numbers are a manager's own mobile; that is personal data, so keep it in the contact-permission record with its source. (d) Meta may class a first booking request to a business that is not our customer as marketing, or reject it; the plan treats approval as only a wait. Ask the provider now and have rung 5 as the stated fallback. (e) In stage A a person types the scripts, which say "(an AI)". Honesty rule 1 covers calls, not typed messages. Stage A scripts should say "Plansy's booking desk".

**m13. G10's pass line names a state that is not an end.** "Every scenario ends in one of `booked`, `happened`, `cancelled` or `expired`." `booked` is not an end state; a plan left there must still reach `happened` or `expired`. Fix: end states only, plus a check that no timer is left pending.

## What is sound

- The core change: a plan always has an answer; votes change it and never block it.
- The counting rule in 1.9 is explainable in one line. With M11 and M12 fixed it is hard to game.
- The re-pick rule is bounded (two asks, one re-pick, three places) and cannot restart the loop.
- Keeping a confirmed table until its replacement confirms.
- The honesty rules, the 5-minute release, and "a table is booked only on the venue's clear yes".
- Raising GD-18 rather than hiding it. Option (a), a call first, is the right answer and also fixes wrong numbers.
- The summary sizes in section 7 add up.

## What would make round 3 pass

1. One timer table that works for same-day plans (M1, M17).
2. Guards on the hold, and a real spec for its standing approval (M2, M3).
3. One wording each for cancel, move, head count, re-pick deadline and "ask both" (M4 to M7).
4. Close the state machine: `booking` on the night, a lost table, the RSVP shape (M8, M9).
5. Make friends reachable, and make Can't and the open link safe (M10 to M13).
6. An honest stage A and marks that can be counted and can fail (M14, M15).
7. The missing booking rows (M16).

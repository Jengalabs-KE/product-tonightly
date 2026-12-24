# 10. Group loop build-out

Version 7, 30 Nov 2026. Status: proposal for the founder. Nothing here is built yet. Version 7 answers the round 2 audit (`docs/REAPER-ROUND-2-2026-11-30.md`; fix log in section 12) and takes in founder decision 36 (`DECISIONS.md`): **Simple mode is the default plan flow**, and the in-app group flow "can't also be so many steps".

This plan turns the findings in `docs/REAPER-2026-11-30-group-loop-and-personas.md` ("the review") into a spec and workstreams. The aim: **a plan always has a current answer, the organiser can always book it, and every night out is counted, even when friends do not vote and the booking happens outside the app.**

How to read it: section 1.0 says what a person actually does, in steps and taps. Every time, wait and limit lives **once**, in the timer table (section 1.6), and has a number (K1 to K24). Every other section points to that number. The scenario table (section 4) is the one list of outcomes; the copy in the review is history.

## 0. Founder decisions

Status on 30 Nov 2026: GD-0 and GD-0a decided. GD-1 to GD-4 and GD-7 to GD-15 accepted ("we can move forward with the suggestions"). GD-5 decided as reworded. GD-6 overtaken by decision 37 (no venue payments for now). Decision 36 (Simple mode as the default) is taken in. GD-16, GD-17 and GD-18 accepted as recommended on 30 Nov 2026 ("Accept all three").

| # | Decision | Status and recommendation |
| --- | --- | --- |
| **GD-0** | Pilot scope: the user side only. Help people decide and get booked. No work on the venue's own side, no payment from venues. | **Decided.** Venue claims, dashboard, attribution for billing and fees are in the after-pilot pack (GV). |
| **GD-0a** | The booking agent acting **for the customer** is user side and stays in the pilot: hold, confirm, chase, change, cancel, release, runner-up. | **Decided.** Section 2. |
| GD-1 | The organiser can lock on any place at any time ("Just pick"). | Accepted. Shown honestly (GD-14). |
| GD-2 | No quorum and no extension; the leading place wins at the cutoff. | Accepted. |
| GD-3 | Guests can say "I'm in" and vote with a first name only. | Accepted. Limits in 1.4, 1.5 and 1.10; legal wording in G0. |
| GD-4 | Who is in is shown by name. Budgets stay private. | Accepted, refined by GD-10 and section 1.10 (names only after the visitor has joined). |
| GD-5 | **Hold a table for the customer.** The agent can ask a venue to hold a table. No venue claim or sign-up is needed. One hold per plan. Released automatically when the plan moves on. | **Decided as reworded.** Life of a hold: section 2.3. How the first contact is made: GD-18. |
| GD-6 | The venue fee applies only to venue-confirmed, checked-in bookings. | **Overtaken by decision 37** (`DECISIONS.md`): no venue payments for now. No billing logic is built. |
| GD-7 | When the organiser is silent, another member can step in. | Accepted. As a helper, not a replacement (K9; GD-16). |
| GD-8 | The winner rule: most In among the places everyone can do (1.9). | Accepted. |
| GD-9 | Silence is not a vote. | Accepted. |
| GD-10 | In by name; Pass and Can't as counts. Totals after your own vote. List order differs per person. | Accepted. **Note:** this changes decision 4 in `DECISIONS.md` ("keep live totals"); G0 records the change there. See 1.5 for what it does and does not achieve. |
| GD-11 | A personal "Can't" removes a place; Pass is a soft no. | Accepted, with the safety limits the audit asked for (1.5). |
| GD-12 | "Ask for another place": one ask per person, two per plan, private to the organiser. | Accepted. **Changed since he accepted it:** the wording then was "not inside 3 hours". It is now the one deadline K16 (later for plans with no table). Part of GD-16. |
| GD-13 | In a re-pick a confirmed table is kept until the new place confirms. | Accepted. |
| GD-14 | An organiser pick against the vote is always shown with the vote. | Accepted. |
| GD-15 | Concierge picks: 2 at most, no fixed first place, give way to people's picks. | Accepted. |
| GD-16 | The timings and message limits in section 1.6 and 1.7, which came from the real-life check and the audit. Four of them touch earlier decisions: the re-pick deadline (GD-12); totals after your vote (decision 4); one push that ignores quiet hours when a venue cancels a confirmed table (decision 13); and the open vote showing In and Pass only, with no Maybe button, to keep it short (decision 17 said three). | **Accepted by the founder, 30 Nov 2026.** Yes, including no Maybe button in the open vote (changes decision 17). **Amended 30 Nov 2026 (Nilay: "just keep maybe for now and implement it, we can see if we need to drop it later"; "keep it as a provision"): the open vote keeps In / Maybe / Pass as decision 17 says; dropping Maybe is a provision to revisit with pilot data. The other GD-16 timings stand.** |
| GD-17 | The pilot's stages, size, legal cover and go / no-go marks (section 10). | **Accepted by the founder, 30 Nov 2026.** Yes. |
| Decision 36 | B48's recommendations, all accepted: Simple mode is the default; "Let Tilly pick"; free concierge in one-to-one WhatsApp chats; paid Plan groups only after a hand-run test, the badge and the advocate's yes; section 8 lifted only for consented Plansy-made groups. | **Decided** (`DECISIONS.md` 36). Built into sections 1.0, 7 and 8. |
| GD-18 | How the agent first reaches a venue that has never heard from Plansy. WhatsApp's business rules ask for the recipient's yes before a business sends a first message; the research warns of bans (`knowledge/research/2026-11-29-market-data-booking-research.md`, section 3). Options: (a) the desk **calls first** and asks; the yes, with the name and role of the person, is noted in the log (the call is not recorded); (b) send the first template anyway, at the founder's risk; (c) the agent drafts and the organiser sends from their own WhatsApp. | **Accepted by the founder, 30 Nov 2026:** (a) for the top venues during the place-facts calls, (c) for the rest. So: **the agent messages only numbers the desk has confirmed by a call.** That also catches wrong numbers. Ask the WhatsApp provider now whether a booking request to a business that is not our customer is accepted as a utility template; if not, (c) is the route. |

### 0.1 Where this plan sits

| Point | Fact |
| --- | --- |
| File name | There are two files numbered 10 in `plan/`. `TRACKER.md` (30 Nov) says this one is committed as `plan/12-group-loop-build-out.md`. The orchestrator renames it at commit. |
| Workstream numbers | G0 to G12 here get B numbers from B49 (B46 to B48 are in use). |
| B48 and decision 36 | B48 audited the same flow; the founder accepted all of it (decision 36). Simple mode is now the default here (1.0). G0 takes in B48's spec update (WG0) so `docs/product/04` is changed once. Overlaps with WG1 to WG7 are settled in 7.4. |
| The one-week plan | `plan/11-one-week-plan.md` owns Mon 30 Nov to Mon 7 Dec. Section 7.3 says what waits for it. |

## 1. Target behaviour: the plan state machine

### 1.0 Two modes, and how many steps each takes

**Simple mode is the default for every new plan** (decision 36). The open vote is what runs only when the organiser taps "More options", or when someone asks for another place and the organiser opens a quick re-pick (1.8). Both run on the one state machine below. Simple mode is a preset, not a second engine.

**Simple mode**

| Person | Steps | Taps | Decisions |
| --- | --- | --- | --- |
| Organiser | **4:** (1) what and when; (2) options: "use these 3", pick 2 or 3, or "Let Tilly pick" one; (3) share one message; (4) Book | About 6 to share ("same as last time" makes it 4), then 1 to book | 2: when, and which options |
| Friend | **1:** "I'm in, B works". The only other button is "Can't make it". A small link, "None of these work for me", sends a private note to the organiser. | 1 (on a first visit also a name chip, or typing a first name) | 1 |
| Silent friend | 0. The organiser counts them in by name. | 0 | 0 |
| Late joiner | 1: "I'm in" on the plan card | 1 | 0 |
| Organiser, the whole night on the self route | Sharing is 3 of the 4 steps; Book is the fourth. Then the ordinary extras: add names, answer the lock prompt, send the venue message, "Did they say yes?", post the decided card, "We're here" | **About 12 to 15 taps over the day** | — |

What Simple mode leaves out, on purpose: the time slider and time proposals; private-needs screens (profile limits still apply, unseen); suggesting places (a small "Suggest another" link exists, off unless the organiser turns it on); Maybe, Pass and Can't; swipe; slots; the deadline field (K1 sets it).

How Simple mode decides: at the cutoff the option with the most picks wins. A tie goes to the option the organiser picked (their own "I'm in, B works" tap); if they picked neither, to the better fit score. Nobody picked: the first option stands and the organiser is asked (T4). "Let Tilly pick" makes an RSVP plan (shape D): the concierge proposes one place and the organiser's tap locks it; the line reads "Plansy's pick, confirmed by Wanjiru." The organiser can "Just pick" at any time.

When Simple mode cannot decide by itself, it still does not open a vote: every option ruled out by a profile limit → the concierge offers 2 new options; a tie and a silent organiser → the fit score, at K2.

**The open vote ("More options")**

| Person | Steps | Taps | Decisions |
| --- | --- | --- | --- |
| Organiser | Simple mode's 4, plus: open the vote; lock | About 6 to share, 1 to open, up to 6 votes, 1 lock, 1 book: **at most 15** | 3 or 4 |
| Friend | 2: "I'm in"; In or Pass on up to 6 places | **2 to 7.** Optional: one Can't (2 taps), one place added (3 taps) | 1 per place |

Cut from the open vote to keep it short: the Maybe button (no tap means "fine by me"); "Maybe to all"; the second suggestion per person (now 1); the private-needs screen; swipe on the guest page; time slots, unless the organiser chose a "when?" plan (shapes B and C).

Everything else in this plan (the fallback ladder, the booking agent, holds, the hand-off, the re-pick ask, the timers) is the same in both modes.

### 1.1 Plan shapes

| Shape | Value | Fixed | Open | Friends do | State at share |
| --- | --- | --- | --- | --- | --- |
| A | `pick_place` | time | place | **Simple mode: pick one of 2 or 3 options.** Open vote: In or Pass on up to 6 | open |
| B | `pick_time` | place | time (up to 3 slots, same day at MVP) | In or out; tap the slots that work. Under "More options" only. | open |
| C | `pick_both` | nothing | slots and places, one round | Under "More options" only. | open |
| D | `rsvp` | time and place | nothing | In or out. No votes, no Can't, no re-pick asks. Also what "Let Tilly pick" makes. | **`locked`**, reason `organiser_pick` or `concierge_pick` |

Shape D in full: it is locked the moment it is shared. The organiser can ask for a hold or a table at once. "RSVP by" (K4) is **not a state and not a cutoff**. It is a timer that asks the organiser to give the venue the final number. Friends who tap after it follow the late-joiner rule (1.4).

Area and a shared budget line are optional on any shape.

### 1.2 States

| State | Meaning | Leaves by |
| --- | --- | --- |
| `draft` | Being set up. | Share, discard |
| `gathering` / `voting` ("open") | Shared. A leading place and time exist from the first minute. | Lock, cancel |
| `locked` | Place and time set. No booking attempt active. | Booking starts, check-in, cancel, expire |
| `booking` | A booking attempt is active, by the agent or self-sent. | Confirmed, failed, check-in, cancel, expire |
| `booked` | Confirmed by the venue, by the organiser ("Confirmed by you") or as a walk-in. | Check-in, table lost, cancel, move, expire |
| `happened` | End state. A check-in or "we went". | — |
| `cancelled` | End state. | — |
| `expired` | End state. The day passed with no word. | — |

Who can act:

| Person | Can |
| --- | --- |
| Organiser | Everything. |
| Co-organiser (a helper, K9) | Lock, book by any route, answer "Did they say yes?", send a head-count change, answer a re-pick ask, tap "We're here". **Cannot** cancel the plan, move the day, remove people, or hand the role on. |
| Member, light guest | In, out, vote, Can't, suggest (within 1.5), re-pick ask, "We're here". |

### 1.3 Transitions

Timers are named by their K number (1.6).

| # | From | To | Trigger | Who | Rule |
| --- | --- | --- | --- | --- | --- |
| T1 | `draft` | open (A, B, C) or `locked` (D) | Share the link | Organiser | A leader must exist (the organiser's pick or the top concierge pick). |
| T2 | open | `locked` | "Just pick" | Organiser, co-organiser | Any place that breaks no profile limit. Reason `organiser_pick`. |
| T3 | open | `locked` | The lock prompt | Organiser's one tap | The prompt shows when K5 is met, **or when everyone who is in has voted on everything and the number in equals the head count the organiser set** (in Simple mode a tap is always a vote, so without this the prompt would show after the first friend). Reason `early_agree`. There is no automatic "everyone voted" lock. |
| T4 | open | `locked` | Cutoff (K1), then K2 | Timer | The leader wins by 1.9. The organiser sees "Lock on X? Yes / Pick another"; at K2 it locks. Reason `deadline`, or `default_pick` when nobody but the organiser replied. **Locking never sends a new request to a venue.** |
| T5 | open | `locked` | "We decided in the chat" | Organiser | Reason `outside`. Votes kept, not counted. |
| T7 | `locked` | `booking` | Book (agent route), or "Message the venue" / "Call the venue" (self routes) | Organiser, co-organiser | One active attempt per plan. If an agent attempt is active, a self-route tap first withdraws it (section 4, row 34). |
| T8 | `booking` | `booked` | Venue's clear yes; or "They said yes"; or "We're going anyway" | Venue; organiser or co-organiser | `confirmed_by` is `venue`, `user_reported` or `walk_in`. |
| T9a | `booking` (agent route) | `locked` | Venue says no; K11 with no reply; send failed | Venue, timer | The next place is offered (rung 6). |
| T9b | `booking` (self route) | `locked` | "They said no", "Wrong number", or "No answer, try the next place" | Organiser, co-organiser | No timer moves a self-route plan back. If nobody answers the sheet, the plan stays in `booking` and T11 or T17 ends it. |
| T10 | `locked` / `booked` | open | "Re-open the vote" | Organiser | Rare. A hold is released first (automatic). A confirmed table is cancelled first by the rule in 2.5. |
| T11 | `locked` / `booking` / `booked` | `happened` | "We're here", a location check with consent, or "Yes, we went" | Anyone in | Writes a `visits` row for a signed-in member; a light guest's tap moves the plan to `happened` with no `visits` row. An unanswered self-route booking is closed as `completed`, `confirmed_by: user_reported`. |
| T12 | every state except `happened`, `cancelled`, `expired` | `cancelled` | Cancel; or everyone is out and the organiser confirms | Organiser | Bookings follow 2.5. |
| T13 | open / `locked` / `booking` / `booked` | same state, new date | "Move to another day" | Organiser | Members stay and are asked In or Out again. List and votes stay. Bookings follow 2.5 (a change request, never a silent cancel). |
| T14 | any live state | (new plan) | "Start my own plan from this one" | Any member | `parent_plan_id` set. Joining it asks "Leave Wanjiru's plan?" A crew may hold one table per night across its plans (2.6, rule 8). |
| T15 | any past plan | (new plan) | "Repeat this plan", or the weekly prompt (K23) | Organiser or any member | Same crew and shape, fresh picks; last winner is not the leader. |
| T16 | open / `locked` / `booking` / `booked` | same state, a co-organiser added | K9, or the organiser's own "Let Sam help" | A reachable member who accepts | The organiser keeps the role. |
| T17 | `locked` / `booking` / `booked` | `expired` | K22 | Timer | Bookings: a hold is already closed by K7. A confirmed table becomes `completed` at K21 unless the venue reported a no-show. An unanswered self-route attempt becomes `expired`. |
| T18 | `locked` / `booking` / `booked` | same | "Ask for another place" | An eligible person (1.8) | Only the organiser and co-organiser are told. |
| T19 | same | same | Keep, or K17 | Organiser, co-organiser, timer | Ask closed as `kept` or `lapsed`. |
| T20 | same | `locked` on the new place | Swap or Pick another | Organiser, co-organiser | Reason `repick_swap`. Bookings follow 2.5. |
| T21 | same | `locked` | Quick re-pick, ends at K18 | Organiser starts; people in vote | Reason `repick_vote`. A tie keeps the current place. Once per plan. |
| T22 | open, or `locked` (shape D) | same, with a hold | "Ask them to hold a table" | Organiser's tap on the hold sheet (2.4) | A booking with intent `hold`. One per plan, one per crew per night. |
| T23 | open / `locked`, with a hold | `booked`, or hold released | The plan locks, or K7 | Agent, inside the standing approval (2.4) | The guards in 2.3 decide between confirm, ask the organiser, and release. |
| T24 | any state with a hold or a booking | per 2.5 | Plan cancelled, moved or re-picked | Organiser | One rule per route: section 2.5. |
| T25 | `booked` | `locked` | The venue cancels after its yes; or "They cancelled on us"; or "Problem at the door"; **or a release under K14** | Venue, organiser, co-organiser, anyone in at the door | The organiser and co-organiser are pushed at once, outside the message cap and quiet hours (GD-16). Offered together: the next place, a call script, walk-in places (after a K14 release: walk-in places). The card stops saying "Booked". |

(T6, the automatic "everyone voted" lock, is removed. Its job is done by the prompt in T3.)

### 1.4 People, reach and the head count

| Rule | Detail |
| --- | --- |
| Member | Signed-in user. Reachable by push. |
| Light guest | A first name and a browser token. Can say in or out, vote In or Pass, add 1 place, send one re-pick ask. **Not reachable** until they tap "Get updates on WhatsApp". The one-per-browser limit is weak (a private window is a new guest): the organiser sees every guest by name, sees "2 guests called Brian", and can remove a guest with their votes. |
| "Get updates on WhatsApp" | Shown right after "I'm in". It opens the guest's own WhatsApp with a ready message to the Plansy number. The guest starts the chat, so it is allowed, and it is the opt-in. From then on they are reachable. Needs the live number; before that, guests are reached only by what the organiser posts. |
| Named guest | A name the organiser typed. Counts for the head count only. Shown to other people as "+1 guest" until the organiser ticks "they know"; then as a first name. |
| Name chips | "Are you Brian?" shows only for named guests with "they know" ticked. A claim puts the visitor **in** as Brian; it can never mark Brian out. The organiser sees "Brian joined from the link" and can undo it. |
| Reachable person | A member, or a light guest who took WhatsApp updates. Rules that need to reach a friend say so, and fall back to **a line the organiser posts in the group**. |
| One tap for the passive friend | Simple mode: each option is a button, "I'm in, B works": the RSVP and the pick in one tap. Open vote: the top button is "I'm in, Mama Rocks works" (an In on the leader), then In or Pass on the rest if they wish. |
| **The head-count rule (the only one)** | The head count defaults to everyone who is in and can be set by hand. The booking uses it. After a table is asked for: **a change of 1 is never sent; the venue is told on arrival. A change of 2 or more goes to the venue after one tap** from the organiser or co-organiser (agent route: the sheet shows the message; self route: the text is given to send). A hold confirms without a new tap only when the count is **within 1** of the count on the hold sheet (2.3). This replaces `plan/03` 8.6 and `docs/product/07` section 5; G0 updates both. |
| Late joiner after the lock | Lands on the plan card. One tap: in. The vote stays closed. The head-count rule applies. |
| Organiser leaves or deletes their account | "Can't make it": the role passes to the co-organiser, else to the first member who joined; the table stays, and the name on it changes by a change message after the new organiser's tap. Account deletion: before it completes, holds are released; for a confirmed table the delete screen shows the cancel message and the delete tap sends it, unless a co-organiser accepts the table within 24 hours. **Changed 23 Dec 2026 (DECISIONS #59):** on account deletion the role passes by the same rule as soon as deletion is asked for; the table stays and everyone is told. |

### 1.5 The open vote: suggesting, voting and Can't

This section applies only when the organiser has opened the vote (1.0). In Simple mode friends pick one option and none of this is shown.

| Rule | Detail |
| --- | --- |
| Who can suggest | Members and light guests 1 each. The organiser fills the rest. Named guests none. Concierge 2 at most. |
| List size | 6. When full, a person's place replaces the lowest concierge pick with no In; else their own oldest; else the organiser is asked. |
| Votes | **In** and **Pass**. No tap on a place means "fine by me" and counts as nothing. (The database keeps room for Maybe and Love, decision 17; the app does not show them at MVP.) The organiser's own pick counts as their In until they vote otherwise. |
| **Can't** | Separate from Pass. One per person per plan, with a private reason. Not on shape D. |
| Can't from a member | Removes the place. The organiser sees a **count** of Can'ts per place, never who or why. |
| Can't from a light guest | Does not remove. The organiser sees "A guest can't do this one" with Keep and Remove. |
| Organiser's override | The organiser may keep a place despite a tapped Can't. They may never keep one that breaks a profile limit (allergy, diet, faith, age). The decided card then says: "Wanjiru kept this place although 1 person said they can't." |
| Floor | Tapped Can'ts can never take the list below 2 places. Past that, a Can't becomes a note to the organiser. |
| What people see | In by name (after they have joined, 1.10). Pass and Can't as counts. Totals after your own vote. A different list order per person. |
| What that does not hide | The leading place is public: it is on the top button, in the link preview and in the nudge text. One tap for the passive friend is worth more than hiding it. So the shuffle and late totals only stop the **rest of the list** from being read top-down; this plan does not claim they stop people following the leader. |
| New places while voting | Join the list; earlier votes stay; one grouped notice to reachable voters. Suggestions close at K3. |
| Time slots (B, C) | Up to 3 from the organiser. Most people in wins; ties go to the earlier slot. |
| A limit that hides most of the list | When one person's budget cap removes more than half the places, they are asked privately to loosen it; the organiser sees "One limit is hiding 5 places". Allergy, diet and faith are never questioned. |
| Late joiner with a profile limit | Before the lock: the list is re-checked. After: they are told privately and get a re-pick ask that does not count towards the two per plan. |

### 1.6 Timers and limits: the only table of numbers

Every other section points here.

| K | Name | Value | Then |
| --- | --- | --- | --- |
| K1 | Cutoff (`plan_deadline`) | **Same-day plan:** 2 hours 30 minutes before the time, or 2 hours after creation, whichever is earlier; never less than 20 minutes after creation. For a plan very soon: at the latest 5 minutes before the time (half-way there when it is under 10 minutes away). **Evening plan made a day or more ahead:** 12:00 on the day. **Plan before 15:00, made a day or more ahead:** 20:00 the evening before. The organiser can change it, within K8 when a hold exists. Shape D has no cutoff. | T4 prompt |
| K2 | Lock confirm (`plan_lock_confirm`) | 15 minutes after K1. **Near the time, at K1 itself** (Nilay, 23 Dec 2026, DECISIONS #58): when 15 minutes more would leave under 5 minutes before the time, or pass it, the plan is decided as the vote closes and the organiser is not asked to confirm. The same on WhatsApp. The web and the phone tell the organiser beforehand. When a change (an earlier time confirmed, a setting saved) leaves K2 in the past, K1 is set again: in an hour, or 15 minutes before the time if sooner (half-way there when it is within 30 minutes). When K2 passes and no place can win, the plan stays open with a next look 5 minutes before the time, and at the time it says that its time came. If a vote, an answer or a new place lets one win before that, K1 is set again in the same way, the organiser is asked, and K2 locks | T4 locks on the leader |
| K3 | Suggestions close | 30 minutes before K1. If K1 is under 45 minutes after creation, at K1. The organiser can still add one. | — |
| K4 | RSVP by (shape D only) | Plan 3 or more days ahead: 20:00 two days before. Otherwise as K1 would be. | Prompt to the organiser: "11 are in. Give Mama Rocks the final number?" Not a state change. |
| K5 | Early agreement | At least 2 people In on the leader, nobody passed, and either more than half the head count is In or 2 hours have passed since sharing | T3 prompt |
| K6 | Agent sending window | 09:00 to 21:00, and not inside 2 hours of the table time (`plan/03` 8.1). In the pilot also inside desk hours (K24). Calls by the desk may be made inside 2 hours. | Outside it: rung 5 |
| K7 | Hold "confirm by" (`confirm_by`) | K1 plus 20 minutes (shape D: K4 plus 20 minutes). **A hold is offered only when that moment is inside K6.** The time is shown on the hold sheet and told to the venue. If the venue names an earlier limit, that becomes K7 after the organiser's tap. | At K7 the venue hears "confirmed" or "released" (2.3) |
| K8 | Moving the cutoff with a hold | The cutoff cannot be moved past K7 minus 20 minutes, unless the organiser approves one "may we confirm by X instead?" message and the venue says yes | — |
| K9 | Silent organiser (`organiser_silent`) | Starts **only after a prompt to the organiser has gone unanswered** (the lock prompt of T4, or the "book it?" prompt shown at an automatic lock): 60 minutes after it; 30 minutes when the table time is 3 hours or less away. Never before K1. Not run when under 90 minutes remain (K13 covers it). Needs a reachable member. | T16: one reachable member is asked to help; the next one 30 minutes later |
| K10 | Agent chase | 20 minutes after the first message in peak (Thu to Sat 17:00 to 23:00, and same-day requests after 16:00); 30 otherwise | One follow-up |
| K11 | Agent "no reply" | **45 minutes from the first send.** Everywhere. The organiser may choose "wait 30 more" once (`plan/03` 8.3). | T9a; in desk hours the desk calls first |
| K12 | Self-route check (`booking_selfcheck`) | 45 minutes after the tap; a second and last one 2 hours after the first, or 3 hours before the table if sooner. None when the tap is inside 2 hours of the table. | Push: "Did Mama Rocks say yes?" with Call them |
| K13 | Walk-in offer (rung 7) | 2 hours before the table, **only from `locked` or `booking`**; if the plan locks later than that, at the lock | Walk-in places on the plan card |
| K14 | Still-on check (`still_on_check`) | For every confirmed table: 3 hours before the table. Skipped when the organiser or co-organiser confirmed by their own tap in the last 3 hours. **When the confirm comes later than 3 hours before the table, the check is skipped; the guards in 2.3 were just passed.** | One tap: "Still on for 8pm, 6 people?" The check goes to the organiser, the co-organiser and every reachable person who is in. **Any one tap on "Still on" keeps the table.** The table is released by timer **only** when it was confirmed with no fresh tap **and** fewer than 2 people are in at 2 hours before. In every other case with no answer, the table is kept, the desk is alarmed, and in desk hours the desk calls the organiser. A release under K14 uses the cancel wording, shown on the hold sheet, and triggers T25. |
| K15 | Cancel and release speed | Within 5 minutes of the trigger | — |
| K16 | **Re-pick deadline** (`repick_close_at`) | 90 minutes before the table. 3 hours before when a table is confirmed. Never after a deposit is marked paid. | No asks after it |
| K17 | Re-pick ask lapses | 30 minutes after the ask, or at K16 if sooner | T19 |
| K18 | Quick re-pick ends | 20 minutes after it starts, or 15 minutes after K16 if sooner | T21 |
| K19 | Approval life | Single tap: 30 minutes, one use, exact match (as built). Standing approval: section 2.4. | — |
| K20 | Check-in and "did you go" | "We're here" on the reminder at the table time. "Did you go?" at 10:00 next morning if no check-in. | T11 |
| K21 | Booking completed | 3 hours after the table time (`plan/03` 8.6) | — |
| K22 | Plan expires (`plan_expire`) | 48 hours after the table time with no check-in and no answer | T17 |
| K23 | Weekly prompt | 18:00 the day before the crew's usual day | T15 |
| K24 | Desk hours (pilot) | **Thursday to Sunday, 10:00 to 21:00.** Two people in shifts, about 44 hours a week; the founder names them. **While a person stands in for the agent, the desk route (hold or request) is offered only when the table time is inside desk hours. For any other table the app offers the self routes and says why.** The desk line is read at 10:00 on closed days for venue messages about live tables; a cancel found there triggers T25. Replaces the hours in `docs/product/07` and `plan/03` 8.3 for the pilot; G0 updates both. | Outside: rung 5, and the app says so before the tap |

Worked example: three plans for a table at **8:00pm**, each made the same day.

| Clock | Made 1:00pm | Made 4:00pm | Made 6:30pm |
| --- | --- | --- | --- |
| K3 suggestions close | 2:30pm | 5:00pm | 6:50pm (at the cutoff) |
| K1 cutoff | 3:00pm | 5:30pm | 6:50pm (the 20-minute floor) |
| K2 locks if the organiser is silent | 3:15pm | 5:45pm | 7:05pm |
| Hold offered? K7 | Yes; confirm by 3:20pm | Yes; confirm by 5:50pm | No (inside 2 hours) |
| K6 agent may send a new request until | 6:00pm | 6:00pm (15 minutes after an automatic lock; in practice the hold, the desk's call, or the organiser's own call) | Never; the desk calls in desk hours, else the organiser calls |
| K9 helper asked, if the lock was automatic and nobody has booked | 4:15pm | 6:15pm | Not run |
| K13 walk-in places shown | 6:00pm | 6:00pm | 7:05pm (at the lock) |
| K16 re-pick asks accepted | 3:15pm to 6:30pm (to 5:00pm if a table is confirmed) | 5:45pm to 6:30pm (none if a table is confirmed) | None |
| K18 a quick re-pick must end by | 6:45pm | 6:45pm | — |
| K14 still-on check | 5:00pm | Skipped (confirmed at 5:50pm, inside 3 hours; the 2.3 guards were just passed) | None |

No clock in a column comes before the cutoff of that plan except the hold, which the organiser starts by a tap.

### 1.7 Notifications

Push limits follow decision 11. Venue-reply prompts follow decision 13, with the one exception in T25.

Capped messages, per plan, from Plansy to one person:

| Person | Counted in the cap | Cap |
| --- | --- | --- |
| Friend (reachable) | "It's on" at the lock; one reminder (the day-before one at 18:00 for plans made ahead, else the leave-now one); one more only if the place or time changes or a quick re-pick starts | 2, or 3 with a change |
| Organiser | First friend's reply; the lock prompt; the booking result or the K12 check; a change; the K4 or K14 prompt | 5 before the table time |

Outside the cap, because the person needs them or asked for them: T25 (table lost), a venue's question or counter-offer, the K9 helper request, the answer to your own re-pick ask, "We're here" at the table time, "Did you go?" and the review prompt next morning. A head-count change of 1 never pushes. Everything else is in-app only. Pilot mark B8 counts exactly the capped set.

Who hears what:

| Event | Organiser and co-organiser | Reachable friends | Not reachable |
| --- | --- | --- | --- |
| Lock | Push | "It's on" | The organiser gets the decided card and a line to post |
| Quick re-pick | — | One push | The organiser gets a line to post: "Quick re-pick: A, B or C? 20 minutes: link" |
| Place or time changed | Push | One push | Line to post |
| Table lost (T25) | Push at once | In-app; push if the place changes | Line to post |
| Table released under K14 (T25) | Push at once: "We released the table at Mama Rocks: fewer than 2 people were in and nobody answered. Walk-in places are on the card." | One push | Line to post |
| Helper needed (K9) | "Sam can help book" | The request, one person at a time | Not offered |
| Re-pick ask answered | — | The asker | The asker sees it on next open; the ask sheet offers WhatsApp updates |
| Reminder | Push | Push | Line to post |

### 1.8 Re-pick after a loss: "Ask for another place"

| Part | Rule |
| --- | --- |
| Who | Someone who is in, and who picked an option that did not win (Simple mode); or passed on the winner; or suggested places and none won; or voted In on a leader the organiser overrode; or joined late with a profile limit the winner breaks (free, and outside the two per plan). Never the organiser. Not on shape D. |
| When | From the lock until K16. |
| Limits | One ask per person per plan. Two per plan. Asks within 15 minutes show as one. The organiser can turn asks off. |
| Payload | A reason chip and at most one preferred place. |
| Visibility | Organiser and co-organiser only. |
| Choices | **Keep. Swap** (runner-up or the preferred place). **Quick re-pick. Pick another.** With a confirmed table the sheet first says: "This means cancelling a confirmed table at Mama Rocks." |
| Quick re-pick | At most 3 places. In or Pass. Ends at K18. Offered only when at least one other reachable person is in; otherwise the organiser gets the line to post and votes come in by link. Most In wins; a tie keeps the current place. Once per plan. |
| No answer | K17: the ask lapses; the decision stays. |
| Bookings | Section 2.5. |

### 1.9 The winner rule and the "why this won" line

Simple mode's rule is in 1.0: most picks; a tie to the organiser's pick, then the fit score. Its lines: "Cultiva won. 3 of 5 picked it." / "A tie, 2 each. Wanjiru's pick, Cultiva, stands." / "Plansy's pick, confirmed by Wanjiru." The rule below is for the open vote.

Fair, in plain words: nobody is sent somewhere they can't go; every person counts the same; the place most people are happy with wins; nobody is quietly ignored; everyone can see why.

| Step | Rule |
| --- | --- |
| 1 | Remove every place that breaks a profile limit, hours or the head count, and every place removed by a Can't (1.5). |
| 2 | Most In wins. |
| 3 | Tie: fewest Pass. |
| 4 | Tie: the shorter trip for the person travelling furthest. Uses start areas that members gave; guests have none. With fewer than 2 known, this step is skipped. |
| 5 | Tie: the higher fit score (today's formula, no stand-in votes). |
| 6 | Tie: the organiser picks; at K2 a seeded coin flip. |
| Guard | A place cannot win if more than half the people who voted **on that place** passed on it, while another place is still in. |
| No votes | The fit score chooses; T4 asks the organiser. |

The engine returns a `why` object. Lines:

| Case | Line |
| --- | --- |
| Step 2 | "Mama Rocks won. 4 of 5 said In, nobody passed." |
| Step 3 | "3 In each. Mama Rocks won because fewer people passed." |
| Step 4 | "A tie. Mama Rocks is the shorter trip for whoever travels furthest." |
| Step 5 | "A tie. Mama Rocks fits the group's taste a little better and is easier to book." |
| Guard | "Nyama Mama had the most In, but more than half of those who voted on it passed. Mama Rocks won." |
| No votes | "Nobody voted, so this is Plansy's best fit for the group. Wanjiru confirmed it." |
| Organiser's pick | "Wanjiru picked this. It was also leading, 3 In." / "Wanjiru picked this. The vote had Nyama Mama ahead, 3 to 2." |
| Can't overridden | "Wanjiru kept this place although 1 person said they can't." |
| Chat | "Decided in the group chat." |
| Re-pick | "Changed after a request." / "Quick re-pick: Mama Rocks 4, Nyama Mama 2." |

"Just pick": always in the organiser's menu. Put in front of them at the T4 prompt, on a tie, after a venue's no, and under 3 hours to go. Against the vote it asks first: "The group is leaning to X (3 In). Pick Y anyway?" The line above always shows the vote.

### 1.10 The link and who can see what

| Rule | Detail |
| --- | --- |
| Before "I'm in" | The card and the link preview show the place, the time and a **count** ("Wanjiru + 3"). No friends' names. |
| After joining | First names of who is in. |
| Named guests | "+1 guest" until the organiser ticks "they know". |
| Reset | The organiser can reset a plan link or a crew link; the old one stops working. |
| Crew link | One stable link per crew. It shows only "Join Otieno's crew" until the visitor has joined that crew once. With more than one live plan it shows a chooser. |
| Legal | **WG3 is the only editor of `docs/legal/`.** G0 hands it this list, and the orchestrator needs one follow-up row for it (about 1 day), since WG3's first pass is done. `docs/legal/01`, `02`, `07` and `08` change for: light-guest tokens, named guests, the open plan card, the crew link, the standing approval (2.4), the organiser reliability count (2.6), venue contact notes (GD-18), and messages to venues that have not accepted Plansy's terms. These points are added to the advocate's review (decision 21). |

## 2. Booking

### 2.1 The fallback ladder

| Rung | Condition | What happens |
| --- | --- | --- |
| 0 | Plan created | A leader exists. The organiser sets time and head count. |
| 1 | Friends do not open the link | The share message holds the top 3 "in no order". The organiser adds friends by name and can tap "The group said 2" (T5). |
| 2 | Friends open but will not sign in | One-tap "I'm in" as a light guest. |
| 3 | Few or no votes at K1 | T4. No extension, no quorum. |
| 4 | The lock would be too late for a table | **Hold** (T22, section 2.3), when K7 allows it. Otherwise the organiser's own message with a hold wording (rung 5). |
| 5 | The agent cannot reach the venue: outside K6 or K24; no number the desk has confirmed (GD-18); a failed send; K11 | The organiser's own one-tap "Message the venue" or "Call the venue" (section 3). The text matches the need: a **hold** wording before the lock ("could you hold a table for 6 at 8pm? I'll confirm by 3:20pm"), a booking wording after. If the agent is mid-attempt, the tap withdraws it first. |
| 6 | The venue says no, or the table is lost (T25) | The next place that passes step 1 of 1.9, whatever its score. One tap. Another time at the same place comes first if the venue offered one. |
| 7 | No table at K13 | Walk-in places that fit the head count. "We're going anyway." |
| 8 | The night happens outside the app | K20. |

A re-pick (1.8) is a side step at rungs 3 to 5. It never moves a plan down the ladder.

### 2.2 What the agent does for the customer

| Action | Trigger | Approval (2.4) | What the venue hears |
| --- | --- | --- | --- |
| Hold | "Ask them to hold a table" | The hold sheet: single tap for the send, plus the standing approval | "Hello, this is Plansy's booking assistant (an AI), booking for our customer Wanjiru. Could you hold a table for 6 on Fri 6 Dec at 8:00pm? We will confirm by 3:20pm today. Ref TNL-4F2K. Reply YES, NO or another time." |
| Request | Book, after the lock, with no hold | Single tap | The same, without the hold line. |
| Confirm a hold | The plan locks on the held place and the guards in 2.3 pass | Standing approval | "Confirming Wanjiru's table for 6 tonight at 8:00pm, ref TNL-4F2K. Thank you." |
| Chase | K10 | Inside the send's approval | One follow-up. |
| Change | The head-count rule (1.4), or a new time or date | Single tap on a sheet showing the message | "Wanjiru's table tonight, ref TNL-4F2K: we are now 8, not 6. Is that all right?" |
| Cancel | Section 2.5 | Single tap on the cancel sheet | "Wanjiru's table for 6 tonight at 8:00pm, ref TNL-4F2K, is no longer needed. Sorry, and thank you." |
| Release a hold | The hold is no longer wanted, or K7 passes without a confirm | Standing approval | "We no longer need the table held for Wanjiru at 8:00pm, ref TNL-4F2K. Thank you for holding it." |
| Next place | Rung 6 | Single tap | A new request. |
| Counter-offer, hold limit | The venue offers another time, or says "we can hold until 5pm" | Organiser's tap, always | Accept or decline. A hold limit becomes K7. |
| Money asked | The venue asks for a deposit, pre-payment, a pre-order, a card number or a payment link | Never agreed by the agent | The organiser sees the venue's own words and: "Pay the venue directly if you choose to. Card details never go through Plansy or our desk." The organiser can then tap "Deposit paid". |

In stage A a person types these. The scripts then say "Plansy's booking desk", not "(an AI)".

### 2.3 The life of a hold (the only place it is defined)

| Step | Rule |
| --- | --- |
| Offered | Only when K7 falls inside K6, the number has been confirmed by the desk (GD-18), and no other plan of the same crew holds a table that night (for a plan with no crew: no other plan of the same organiser). |
| The sheet | Shows the venue, time, head count, **the confirm-by time (K7)**, and word for word the three messages that may follow: the confirm, the release, and the "may we confirm by X instead" (2.4). |
| Venue says yes | Booking state `held`. A hold is **not** ended by the 2-hour hard stop of `plan/03` 8.3; only K7 ends it. |
| Venue never answers the hold | At K11 the hold attempt ends `no_reply`. The organiser is offered the hold wording to send themselves (rung 5), or to carry on without a hold. |
| The plan locks on the held place | The agent confirms **without a new tap only if all of these are true:** the organiser or co-organiser tapped the lock, or has opened the plan in the last 3 hours; at least 2 people are in; the head count is within 1 of the sheet; the time is unchanged. |
| Shape D | The lock moment is K4, and sharing the plan counts as the organiser's own lock tap. |
| A guard fails | One push: "Confirm the table at Mama Rocks?" If the only failure is the head count, the agent confirms at the count on the sheet and drafts the change for a tap. |
| K7 arrives with no confirm | The agent **releases**. The one exception: "Deposit paid" is set. Then nothing is released; the agent confirms at the count on the sheet, the organiser is pushed, and the desk is alarmed. |
| The plan locks elsewhere, is cancelled or is moved | Released at once (K15). |
| After an automatic confirm | K14 runs. Any reachable person's "Still on" keeps the table. It is released by timer only when fewer than 2 people are in at 2 hours before; otherwise it is kept and the desk is alarmed. This is on the hold sheet, with the cancel wording that would be sent. |
| Who watches | The desk sees every hold with its K7 on one screen (the desk sheet in stage A, the console from stage B). A hold within 15 minutes of K7 with no outcome raises an alarm. |
| The organiser moves the cutoff | K8. |

### 2.4 Approvals: how "one tap" fits the gate and the legal promise

Today (`apps/api/src/modules/approvals`): a tap lasts 30 minutes, is used once, and must match what is sent exactly. That stays for every single send: request, change, cancel, counter-offer.

A hold needs more, so the spec adds a **standing approval**, created by the same tap on the hold sheet:

| Action | Covers | Expires | Allowed range, stored in `details` | Uses |
| --- | --- | --- | --- | --- |
| `hold_send` | The hold message | 30 minutes | Exact | 1 |
| `hold_confirm` | The confirm message | K7 | Place and slot exact; head count from N minus 1 to N plus 1 | 1 |
| `hold_release` | The release message | The table time | Place and slot exact | 1 |
| `hold_extend` | "May we confirm by X instead?" | K7 | X chosen by the organiser on a second sheet | 1 |
| `booking_cancel_on_swap` | Cancelling the old table once the replacement confirms (created on the swap sheet, not the hold sheet) | When the replacement attempt ends, or 2 hours before the table | Old booking exact | 1 |

Rules: the message texts are fixed templates with only the name, time, count and code filled in, and **the sheet shows each one word for word before the tap**. The gate checks the range instead of an exact hash for standing actions, and logs each use. A standing approval dies with the plan, the hold, or the organiser's "Stop".

Legal: `docs/legal/01` and `02` promise that Plansy "never sends, changes or cancels a booking without your tap" and that "the screen shows exactly what will be sent". G0 drafts, and WG3's follow-up writes into `docs/legal/`, wording that covers messages sent later on a tap already given (confirming or releasing a table the user asked us to hold; cancelling a table the user chose to swap), and the advocate reviews it.

Owners: G2 adds the actions and the `standing` fields to `user_approvals`. G4 owns the change to `modules/approvals` (gate and routes), reviewed by Fable.

### 2.5 Cancel, move and swap: one rule per route

| Case | Agent route | Self route |
| --- | --- | --- |
| **A hold, any case** (cancel, move, lock elsewhere, re-pick) | Released automatically under `hold_release` (K15). After a move, a new hold can be asked with a new tap. | The organiser gets "Tell them you no longer need it" with the text. |
| **Cancel the plan, table asked or confirmed** | The cancel sheet shows the exact venue message. **The tap sends it** (K15). | The sheet gives the text and a Call button; the organiser sends it and taps "I told them". |
| **Move the day** | Always a **change request first**, on a sheet: "Can we move Wanjiru's table to Sat 7 Dec, 8:00pm?" If the venue says no, the organiser chooses: keep the old day, or cancel (the row above). Never a silent cancel. | The text to send; then "They said yes / no". |
| **Swap in a re-pick, table confirmed** | The swap sheet shows the request to the new place and the cancel to the old. The old table is kept until the new place says yes; then the agent cancels it under `booking_cancel_on_swap`. If the new place says no, the group stays and is told. | The organiser contacts the new place first, then gets the cancel text for the old one. |
| **Swap, request not yet answered** | Withdrawn first with a short message, then the new place is asked. | "Tell them you no longer need it." |
| **Deposit marked paid** | No re-pick and no automatic release (2.3). A cancel shows the venue's refund words, if we have them. | Same. |
| **Re-open the vote (T10)** | As "cancel", on its own sheet. | As "cancel". |
| **Any agent-route cancel, change or late notice when the desk is closed or it is outside K6** | The organiser gets the text and a Call button (the self-route column), and the card says the venue has not been told yet. | — |

The single exception to "one venue at a time": a replacement request beside a table that is already confirmed. There is no "ask both".

### 2.6 Honesty rules

| # | Rule |
| --- | --- |
| 1 | Every first message and call says who it is (the booking assistant and that it is an AI; or "Plansy's booking desk" when a person is doing it) and that it books **for a named customer**. |
| 2 | A hold is called a hold, with its confirm-by time. By that time the venue hears "confirmed" or "released" (2.3). |
| 3 | No promise of payment, deposit, minimum spend or tip. No card details through Plansy or the desk. |
| 4 | No inflated head count. "About 12" when loose. |
| 5 | One venue at a time per plan; the only exception is in 2.5. |
| 6 | Nothing is sent without a tap, single or standing (2.4), and every later message was shown on the sheet. |
| 7 | "Stop" from a venue stops everything to it, at once. |
| 8 | Goodwill limits. One hold per crew per night. A venue with 2 holds released by Plansy customers in 7 days gets requests only, for the rest of that week. An organiser **or crew** with 2 released holds, or one no-show, in 30 days loses holds for 30 days. **A no-show counts only when the venue says so.** A customer's own "No, we didn't go" never counts against them; said before the table time, it is a cancel. The count is private to Plansy. |
| 9 | Everything is logged and the organiser can read it. |
| 10 | "Booked" only on the venue's clear yes. If the venue later cancels, the card changes at once (T25). |

### 2.7 Etiquette and no-show protection for the customer

| Risk | Protection |
| --- | --- |
| A late cancel | K15. If under 2 hours remain and the message is unread after 10 minutes, the desk calls (in K24), else the organiser gets "Please call Mama Rocks" with one tap. The card shows "Mama Rocks was told at 4:12pm." |
| The group forgets or shrinks | K14. |
| Everyone but the organiser is out | The organiser is asked: keep or cancel? |
| Running late | One tap, and the venue is told. |
| No record at the door, or the venue cancelled | T25. The card holds the proof offline: the venue's words, the time of its yes, the code. |
| A held table is forgotten | 2.3: K7 and the desk alarm. |

### 2.8 What the agent depends on

| Needed | State | Until then |
| --- | --- | --- |
| Booking agent end to end (B29) | Due Sat 5 Dec in `plan/11` | Stage A: a person on the desk, from a checklist and a sheet (section 10) |
| The hold, standing approvals and the rest of section 2 in code (G4, G8) | Not started | The desk |
| WhatsApp templates approved by Meta | Verification is on the founder's list (decision 22). Approval is not certain: Meta may class a first request to a business that is not our customer as marketing, or refuse it. Ask the provider now. | The desk's ordinary business WhatsApp line and phone. If templates are refused: rung 5 is the route, and the agent's value is the call. |
| First-contact permission (GD-18) | Decided 30 Nov 2026 | The desk calls first and notes the yes, with the name and role of the person. Many venue numbers are a manager's own mobile: that is personal data, kept in the contact note with its source. |
| A phone line and the desk people (K24) | Not bought, not named | Rung 5 |

## 3. The hand-off capture

| Step | Rule |
| --- | --- |
| Message the venue | One button; opens the organiser's own WhatsApp. "Hi, could I book a table for 6 on Fri 6 Dec at 8:00pm? Name: Wanjiru. Booked via Plansy, ref TNL-4F2K." Before the lock, the hold wording of rung 5. |
| Call the venue | One button; the script stays on screen. |
| The tap | Creates the booking row (route `self_whatsapp` or `call_self`, state `handed_off`) and starts K12. |
| On return | "Did they say yes?" **Yes / No / Another time / Still waiting / Wrong number.** |
| Yes | `confirmed`, `confirmed_by: user_reported`. Plan `booked`. Label "Confirmed by you". |
| No | T9b; rung 6. |
| Wrong number | T9b. The place is flagged for ops and its number is taken off the one-tap buttons until checked. |
| Another time | The organiser types it; accepting confirms. |
| Still waiting | K12 continues. The last push leads with the next place. |
| Forwarded reply | The organiser forwards the venue's reply to the Plansy number; the reader proposes the answer; still `user_reported`. Needs the live number. |
| The code and the log | The code is in every message and script. Every booking row, route, label and check-in is kept as data. **No billing logic** (GD-0). |
| Labels on the card | "Booked with Plansy" (venue said yes to the agent or desk), "Confirmed by you", "Walk-in", "Not confirmed yet", "Table lost". |

After pilot (pack GV): the venue page listing bookings by code, claim by code, the weekly venue count. Seated proof and any fee: only if decision 37 changes.

## 4. Every outcome: the one scenario table

This is the single list. G0 writes rules from it and G10 writes one test per row. The table in the review is history.

Rows 2, 3, 18, 26, 27 and 42 can happen only in an open vote (1.0); every other row applies to Simple mode as well. "Kept alive by" says what stops the booking from dying. T numbers are in 1.3, K numbers in 1.6. Nothing here needs Plansy to be inside a crew's own WhatsApp group; where a friend cannot be reached, the organiser posts the line.

| # | Outcome | Trigger | What the app does | Who is told | Kept alive by | Rule |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Agreement comes fast | K5, or everyone in has voted | "Lock on X now?" to the organiser | Organiser; all at the lock | An early lock | T3 |
| 2 | New places added while voting | A friend adds a place before K3 | Joins the list; votes stay | Reachable voters, once | The leader stays until votes change it | 1.5 |
| 3 | Someone wants another time | "In, but later" (shape A), or a slot vote (B, C) | The organiser sees who wants later and can move the time | Organiser; all if it moves | The plan does not wait | 1.1 (shapes B, C); on shape A it is a note to the organiser |
| 4 | Tie | Top two equal at K1 | Steps 3 to 6 of 1.9 | All, with the reason | A winner always exists | 1.9 |
| 5 | Nobody votes | K1 with no votes | The leader wins; prompt; locks at K2 | Organiser, then all | The default pick | T4 |
| 6 | Only the organiser votes | K1 | Their choice stands, shown as their pick | All | They can book at once | T4 |
| 7 | The group splits | A member taps "Start my own plan"; or a tie the losing side will not accept | A second plan; joining asks to leave the first. Or a free-text "then:" line on the card ("then drinks at the rooftop, about 10pm") | First organiser; the second plan's link is posted by its maker | Each plan has its own head count; one hold per crew per night | T14 |
| 8 | Late joiner after the lock | Opens the link late | Plan card; one tap in | Organiser (in-app) | The head-count rule | 1.4 |
| 9 | Someone drops after booking | "Can't make it" | The head-count rule. Under 2 left: keep or cancel? | Organiser; venue per the rule | The table stays | 1.4 |
| 10 | Venue says no after the vote | A no, or K11 | Next place, one tap | Organiser; all when the place changes | Rung 6 | T9a, T9b |
| 11 | The organiser goes silent | K9 | A reachable member is asked to help book | That member; the organiser | The helper; else K13 | T16 |
| 12 | Decided outside the app | "We decided in the chat" | Lock with that place | All get the card | The booking sheet opens | T5 |
| 13 | Plan cancelled | Cancel tap | Section 2.5 | All; the venue | A clean release | T12 |
| 14 | Plan moved to another day | "Move to another day" | Everyone asked again; a change request to the venue | All; the venue | The table moves if the venue agrees; the old day stays until then | T13, 2.5 |
| 15 | Same crew every week | K23 or "Repeat this plan" | New plan from the last one; the stable crew link | Organiser | Fresh picks | T15 |
| 16 | Friends answer only in WhatsApp | No taps | The organiser adds them by name and sets the head count | Nobody | A right head count | 1.4 |
| 17 | Friends will not sign in | Link opened | One-tap light guest | Organiser sees who is in | More people counted | 1.4 |
| 18 | Everyone passes on everything | All places fail the guard | Concierge offers 2 new places; "Just pick" | Organiser | The organiser's pick | T2 |
| 19 | Nothing passes the limits | Step 1 of 1.9 empties the list | Says which shared setting to loosen | Organiser | The organiser changes it | 1.5 |
| 20 | Too few people | Fewer than 2 in at K1 | Go anyway, move, or cancel? | Organiser | Their choice | T12, T13 |
| 21 | No table when the time is near | K13 | Walk-in places | Organiser, then all | "We're going anyway" | Rung 7 |
| 22 | The night happens, the app is not told | K20 | "We're here"; "Did you go?" | Reachable people in; always the organiser | The night is counted | T11 |
| 23 | A friend asks for another place | 1.8 | The organiser chooses | Organiser; the asker | Section 2.5 | T18 to T21 |
| 24 | The organiser picks against the vote | "Just pick" | Asks first; shows the vote after | All | They can book at once | T2, 1.9 |
| 25 | A late joiner's profile limit rules out the place | Join | Before the lock: re-check. After: private note and a free ask | Organiser; the joiner | 1.8 | 1.5 |
| 26 | One limit hides most of the list | 1.5 | The person is asked; the organiser sees a count | Both | The list is never empty unseen | 1.5 |
| 27 | The list is full | A 7th place | The swap rule | The suggester | — | 1.5 |
| 28 | The agent cannot reach the venue | Rung 5 conditions | The organiser's own message or call | Organiser | Rung 5, then 6 | 2.1 |
| 29 | A held table is no longer wanted | Lock elsewhere, cancel, move, K7 | Release (K15) | Venue; organiser in-app | The venue's goodwill | 2.3 |
| 30 | **The venue says yes, then cancels** | Venue's message, "They cancelled on us", or "Problem at the door" | Card stops saying "Booked"; next place, call script and walk-ins offered together | Organiser and co-organiser at once; all if the place changes | Rung 6, the desk's call inside 2 hours, rung 7 | T25 |
| 31 | **Wrong or dead venue number** | A permanent send failure; "Wrong number" on the sheet; the desk's call fails | The agent never messages a number the desk has not confirmed. The place is flagged and its one-tap buttons are hidden until checked. Next place offered. | Organiser; ops | Rung 6 | 3, GD-18 |
| 32 | **A hold request is never answered** | K11 on a hold | Offer the hold wording to send yourself, or carry on without a hold | Organiser | Rung 5 | 2.3 |
| 33 | **The venue sets its own hold limit** | "We can hold until 5pm" | "They can hold until 5:00pm. Close voting at 4:40pm?" Accept moves the cutoff; decline releases | Organiser | K7 becomes the venue's time | 2.2, K7 |
| 34 | **The agent and the organiser would both book** | A self-route tap while an agent attempt is active; or a helper and the organiser both tap | "Our assistant is already asking Mama Rocks. Take over yourself?" Yes withdraws the agent's attempt first. A second person sees the live status, not a second button. | The tapper | One active attempt per plan | T7 |
| 35 | **The venue asks for money, a card or a pre-order** | Venue's reply | The venue's words, and the line that card details never go through Plansy | Organiser | They pay the venue directly, or pick the next place | 2.2 |
| 36 | **Two plans, same crew, same night** | A fork or a second plan | The crew link shows a chooser. Only one of the plans may hold a table. | The second organiser, on the hold tap | One hold per crew per night | 2.6 rule 8, 1.10 |
| 37 | **The organiser leaves or deletes their account with a table** | "Can't make it", or account deletion | Leave: the role passes; the table stays. Delete: holds released; a confirmed table is handed to a co-organiser who accepts within 24 hours, else cancelled by the delete tap, whose screen shows the message | Members; the venue | The co-organiser | 1.4 |
| 38 | **A plan expires with a booking** | K22 | Hold: already closed by K7. Confirmed: `completed` at K21 unless the venue reported a no-show. Unanswered self-route: `expired` | Nobody | — | T17 |
| 39 | **No-show** | The venue says the group did not come | Counted for rule 8. The organiser is told and can dispute it with the desk. A customer's own "we didn't go" does not count. | Organiser | — | 2.6 rule 8 |
| 40 | **A self-sent booking is never answered** | The organiser never answers "Did they say yes?" | The plan stays in `booking`. "We're here" still works. | Organiser, at K12 | T11 or T17 end it | T9b |
| 41 | **A hold whose confirm needs the organiser, who is away** | A guard in 2.3 fails | Push to confirm; at K7 release, unless a deposit is paid (then confirm at the sheet's count and alarm the desk) | Organiser; desk | Money already paid is never thrown away | 2.3 |
| 42 | **A guest taps Can't on the organiser's place** | Light guest's Can't | Not removed. "A guest can't do this one": Keep or Remove | Organiser | The place stays unless the organiser agrees | 1.5 |
| 43 | **The link is forwarded to a stranger** | An unknown visitor opens it | They see place, time and a count, no names. If they join, the organiser sees a new name and can remove them or reset the link | Organiser | — | 1.10 |
| 44 | **RSVP plan: friends tap after "RSVP by"** | K4 has passed | Late-joiner rule | Organiser | The head-count rule | 1.1, 1.4 |
| 45 | **A confirmed table is released by the still-on check** | K14: confirmed with no fresh tap, fewer than 2 people in at 2 hours before, nobody answered | The venue is told (cancel wording). The card stops saying "Booked" and shows walk-in places | Organiser and co-organiser at once; reachable people in | Any one "Still on" tap would have kept it; rung 7 after | K14, T25 |

## 5. Place selection and features

### 5.1 Place selection

| # | Improvement | Release |
| --- | --- | --- |
| P1 | Bookability facts on the top 300 venues (largest group, how they book, usual reply time, deposit or pre-order habit, walk-in times, price per head with drinks, parking and security), gathered by our own calls and public pages. The same call asks the GD-18 question. | MVP |
| P2 | Facts first on place pages and vote cards, with a checked date | MVP |
| P3 | "See on Google Maps" and "See their Instagram" on every place page | MVP |
| P4 | Paste any link to add a place | MVP |
| P5 | One question with the group's limits in the Ask bar | MVP |
| P6 | "Open now near you" wording, not a promise of space | MVP |
| P7 | Share to Plansy from the share sheet; "our list"; friends' saves; two-person match | V1 |

### 5.2 Features by release

MVP: **Simple mode as the default** (1.0) with "Let Tilly pick"; the open vote under "More options"; the four shapes; "Just pick"; default pick; one-tap "I'm in"; name chips; add by name and head count; the share message and "the group said 2"; the lines to post; the booking agent for the customer (by the desk first); self routes with "Did they say yes?"; "We're here" and "Did you go?"; repeat and the weekly prompt; cancel, move, late joiner, helper, fork with a "then:" line; the stable crew link; "Ask for another place"; user-facing place facts.

After pilot (GV): the venue's own side. V1 (G12): two-person match, Share to Plansy, "our list", split suggestion, weekly auto-repeat, picking a day across the week, group memory, plan history, the fair-for-everyone view, streaks. Already planned for V1: deposits, invoices, chip-in, hidden guest of honour.

### 5.3 Workflow and transparency items in the MVP

All user-facing lines sit in one shared copy file.

| Item | Workstream |
| --- | --- |
| "Why this won", "Who decided", "Why not X" (the `why` object, 1.9) | G1, G5, G6 |
| "Why we suggested this" (facts line) | G1, G9, G6 |
| "Who's waiting on whom" | G3, G5, G6 |
| "Your say counted" after a vote | G3, G5, G6 |
| "What happens if no one votes", up front, from K1 and the leader | G5, G6 |
| "What changed" (`plan_changes` log; the latest on the card) | G2, G3, G6 |
| Booking status in plain words, including "Table lost" and "Held until 3:20pm" | G4, G8, G6 |
| "Nothing is sent without you", with the later messages shown (2.4); "The cost of a change" | G6 |
| Head count line: "Booked for 6: 4 joined here, 2 added by Wanjiru" | G3, G6 |
| "Your limits are private"; "A limit is hiding places" | G1, G5, G6 |
| Freshness line on vote cards | G9 |
| "Why you got this message" footer | G7 |
| Same as last time; three presets; five occasions | G3, G6 |
| Link preview (count, not names) and the decided card as an image | G5, G6 |
| Live countdown | G5, G6 |
| One reminder with everything | G3, G7 |
| "Split evenly" text; one-question review | G6, G4 |

## 6. Gap list against what exists

| Area | Exists now | Change | Build new |
| --- | --- | --- | --- |
| `packages/huddle-engine` | Scoring, limits, veto, ties, time overlap, pitch limits, quorum, extension, `all_voted` auto-lock, re-plan, join, drop, handover | `decide.ts`, `scoring.ts`: the score orders and breaks ties, the count decides; no veto, no stand-in votes. `lock.ts`: K1 to K5; no quorum, no extension, **no `all_voted` auto-lock** (it becomes a prompt reason). `replan.ts`: next place whatever its share. `pitches.ts`: 1.5 limits. | A `mode` on the plan (`simple`, `open`) and the Simple mode rule (most picks, tie to the organiser's pick); `shape`; slots; `why`; Can't with its source (member or guest), the override and the floor of 2; head count with guests; lock reasons; re-pick eligibility and K16 to K18; helper choice among **reachable** members; hold guard helper (2.3); move day |
| `apps/api/src/modules/plans`, `votes`, `pitches`, `crews` | Create, join, time, needs, pitches, votes, totals, deadline and nudge timers, lock, re-open | Lock handling; totals after your vote; names only after joining | T1 to T25 except the booking-side parts of T7 to T9 and T22 to T25; light and named guests, chips, "they know"; link reset; crew link and chooser (R12); "then:" line (R9); leave-on-fork (R10); timers K1 to K5, K9, K13, K16 to K18, K20, K22, K23; events for the pilot marks |
| `apps/api/src/modules/approvals` | Single-use, 30-minute, exact-hash taps for 6 actions | — | Standing approvals (2.4). Owner: G4. |
| `apps/api/src/modules/bookings` | A README; B29 owns the folder | — | `bookings/self/` (G4): self routes, the sheet answers, log, check-in. `bookings/hold/` (G8): hold, guards, release, T25, swap. B29 owns the rest. |
| Data model | `plans`, `plan_members`, `pitches`, `votes`, `plan_results`, `bookings`, `booking_events`, `user_approvals`, `job_timers`, `visits`, `whatsapp_member_links` | `plans`: `mode`, `shape`, `head_count`, `shared_budget_minor`, `parent_plan_id`, `repeat_of_plan_id`, `then_note`, `rsvp_by`, link reset. `plan_results.how`: new reasons. `bookings`: `intent`, `confirm_by`, `replaces_booking_id`, `deposit_paid`, `auto_confirmed`; states `handed_off`, `held`, `released`; `confirmed_by` gains `walk_in`. `user_approvals`: standing fields and actions. `job_timers.kind`: the K names. `crews`: stable link code. | `plan_guests` (light or named, name, token hash, `they_know`, reachable); `plan_cants`; `plan_slots`, `plan_slot_votes`; `plan_repick_requests`; `plan_changes`; venue contact notes (number, who said yes, role, date, source); hold counts per venue, organiser and crew |
| WhatsApp (`services/whatsapp`) | Invite, vote, "It's on", booking request, reminders; join by message; venue Yes / No / Another time | Reply reader: hold limit, money asked, venue cancels after yes | Templates: hold, confirm, release, change, cancel, extend. "Get updates on WhatsApp" join for guests. Forwarded-reply reader. Footer. |
| Guest page (`apps/web/app/(guest)`) | Name, phone, code, then vote | Code only behind "save my number" | **The Simple mode page: 2 or 3 option buttons, one tap.** Plan card first with a count; one-tap in; chips; In / Pass; Can't; slots; WhatsApp updates button; late-joiner view; crew link page |
| Mobile and web app plan screens | Being built this week from `04` (B14a, B14b, B16, B45) | **Create becomes the 4-step Simple mode screen**; shapes and the open vote sit under "More options"; decided screen shows the `why` | Everything in 5.2 and 5.3 |
| Metrics | Plan completion, votes, booking rates | North star counts `happened` | Events: `link_opened`, `taps_to_in`, `create_to_share_ms`, `create_to_share_taps`, `organiser_taps_total`, `first_friend_reply`, `message_sent` (per person, capped or not), lock reason, guest kind, reachable count, hand-off tap, sheet answer, check-in |

## 7. Workstreams

### 7.1 Summary

| ID | Workstream | Owns | Needs | Model | Size | Rounds | Release |
| --- | --- | --- | --- | --- | --- | --- | --- |
| G0 | Spec update, **including B48's WG0** | `docs/product/04`, `07`, `11`, `13`, and rule 9 in `16`, `17`; `plan/02`, `plan/03` section 8 (8.1, 8.3, 8.6); a line in `DECISIONS.md` for decisions 4 and 13; the list of legal points for WG3; briefs for G1 to G10 | GD-16 to GD-18 answered, or their recommendations accepted for now | Opus | 3 | 2 | MVP |
| G1 | Huddle engine v2 | `packages/huddle-engine/` | G0 | Opus | 4 | 2 | MVP |
| G2 | Schema | New files in `supabase/migrations/` | G0 | Opus; Fable reviews guest access and approvals | 3 | 4 | MVP |
| G3 | Plan lifecycle in the API, **including Simple mode's preset (WG1, API part)** | `apps/api/src/modules/plans`, `votes`, `pitches`, `crews`; worker handlers; `packages/contracts` | G1, G2 | Opus | 7.5 | 3 | MVP |
| G4 | Hand-off capture, booking log, standing approvals | `apps/api/src/modules/bookings/self/`, `apps/api/src/modules/approvals/` | G2; G3 (contract); B29 merged (it owns the folder) | Opus; Fable reviews | 3.5 | 4 | MVP |
| G5 | Guest page v2, **the one-tap Simple mode page first (WG1, friend part)** | `apps/web/app/(guest)/` | G3 (contract); B45 merged; WG2 (contract) for the WhatsApp updates button | Opus | 4 | 3 | MVP |
| G6 | Mobile and web app plan flows, **the 4-step Simple mode screen first (WG1, organiser part)** | `apps/mobile/src/features/plan`, `night`; consumer web plan pages | G3, G4 (contract); B14a, B14b, B16 merged | Opus | 8.5 | 3 | MVP |
| G7 | WhatsApp additions on the **booking** side (the people side is WG2) | `services/whatsapp/` (venue flows, templates, reader), `apps/api/src/modules/whatsapp/` | G4 (contract); Meta's answer on templates (asked through WG4) | Opus | 2.5 | 2 | MVP |
| G8 | Booking agent for the customer: hold, guards, release, change, cancel, swap, table lost; desk console | `services/agents/src/booking/` (hold files), `apps/api/src/modules/bookings/hold/`, a desk screen in `apps/admin`, `tests/fake-venues/` | B29 merged; G2, G4, G7 | **Fable** | 3.5 | 4 | MVP |
| G9 | Place facts for users | Place page and vote cards; `ops/` capture sheet; bookability input in `packages/ranking` | G2 | Opus; Sonnet for the sheet | 1.5 | 2 | MVP |
| G10 | Scenario test suite | `tests/scenarios/`, `packages/fixtures` | G0, then every workstream | Opus; Sonnet checkers | 3 | 2 | MVP |
| G11 | Pilot, stage A and stage B | `ops/pilot/` (no personal data in git) | Section 10 | Founder and desk; Haiku for write-ups | Elapsed weeks | — | — |
| G12 | V1 pack | As 5.2 | MVP live | Opus | 8 | 3 | V1 |
| GV | After pilot: the venue's own side (no fee work unless decision 37 changes) | Venue page | Pilot results | Opus | 3 | 4 | After pilot |

**MVP total: 44 agent-days of building (G0 to G10), about 59 with reviews.** That figure **includes** B48's WG0 (1 day, inside G0) and WG1 (3 days, inside G3, G5 and G6), which `TRACKER.md` lists as separate rows; they should not be added again. Version 6 said 35. The audit's fixes add about 5.5 (standing approvals, the lost-table transition and the new booking rows, reachability, link privacy, Can't safety, pilot events); Simple mode as the default adds about 3.5. B29's own 5 days and WG2 to WG7 are outside this total. **The open vote is about 3 of these days** (about 1 in G5, 2 in G6) and is built last, so it can be held back if stage A says so.

### 7.2 Scope and acceptance, per workstream

**G0.** One rewrite of `04` from sections 1 to 3, with Simple mode first (1.0) and the open vote second; this is also B48's WG0, so `04` is changed once. Update `11`, `13`, `07` (desk hours K24, the head-count rule, the WhatsApp modes of decision 36), rule 9 in `16` and `17`, `plan/02`, `plan/03` 8.1, 8.3 and 8.6 (states `handed_off`, `held`, `released`; K6, K11, K24; the head-count rule), and note the changes to decisions 4 and 13. Legal: G0 hands WG3 the list of points in 1.10 and 2.4; WG3 edits `docs/legal/`, so that folder has one editor. Acceptance: every row of section 4 maps to a rule in `04` and a screen in `11`; no number appears in two places with two values; one head-count rule across `04`, `07` and `plan/03`.

**G1.** Section 6, engine row. Tests: in Simple mode the option with most picks wins, a tie goes to the organiser's pick, and no Pass, Can't or suggestion is accepted; zero votes returns the default at K1; the organiser can lock with one voter; K5 raises the prompt; **everyone-voted raises a prompt and never locks by itself**; shape D is locked from the start and refuses votes, Can't and re-pick asks; more In always beats fewer; silence changes no count; a member's Can't removes, a guest's does not, the floor of 2 holds, a profile limit cannot be overridden; every result has a `why`, including the guard; re-pick eligibility is false after K16 for both the table and no-table cases; a tied quick re-pick keeps the current place and ends at K18; the helper choice returns only reachable members; the worked table in 1.6 is a test fixture and every cell matches.

**G2.** Section 6, data row. Tests: a light-guest token reads one plan's public view only, and sees names only after joining; a named guest without "they know" is never returned by name; one hold per plan and per crew per night by index; a standing approval cannot be used outside its range, after its expiry or twice; old plans read back as `pick_place`.

**G3.** T1 to T5, T10 to T21 and the plan side of T7 to T9 and T22 to T25; 1.4, 1.5, 1.7, 1.10; R9, R10, R12; the pilot events. Tests: one per transition; a same-day plan made at 4pm for 8pm fires K9 no earlier than the 1.6 table says, and never before K1; K13 does not fire on an open plan; cancel from `locked`, `booking` and `booked` all work; a self-route plan left unanswered reaches `happened` on "We're here" and `expired` at K22; the message cap counts the capped set of 1.7 and nothing else; a forked plan asks to leave the first; the crew link shows nothing to a stranger.

**G4.** Section 3; `modules/approvals` standing approvals (2.4); check-in. Tests: a self-route tap makes one `handed_off` booking with the code; K12 gives at most two pushes and none inside 2 hours; "Wrong number" flags the place; a self-route tap during an agent attempt withdraws it first; a standing `hold_confirm` at N plus 2 is refused; an exact-hash single tap still works as today; **a plan cancel on the self route produces the text and sends nothing.**

**G5.** Section 6, guest row. Tests: in Simple mode the page shows the options as buttons and one tap is both the RSVP and the pick; link to "I'm in" is one tap and under 300 KB; before joining no friend's name is in the page data; a chip claim shows to the organiser and can be undone; the WhatsApp updates button produces a linked, reachable guest on the simulator; the four shapes run on a phone-sized screen.

**G6.** 5.2 and 5.3 on mobile and web. Tests: a Simple mode plan is shared in 4 steps and at most 6 taps; "More options" is one tap away and never shown first; each shape created in under 30 seconds; each row of section 4 has a screen state; the hold sheet shows K7 and the three later messages word for word; no line names a person behind a Pass, a Can't, a budget or a re-pick ask.

**G7.** Venue-side templates (hold, confirm, release, change, cancel, extend), forwarded venue replies, the reader's new answers. The guest's "Get updates on WhatsApp" join and all people-side chats are WG2's; G5 only carries the button. Tests: the simulator plays hold, confirm and release inside the six-message budget; no venue is messaged without a contact note; "private event tonight, sorry" after a yes is read as a venue cancel; "we can hold until 5" is read as a hold limit; a request for card details is read as money asked.

**G8.** Section 2 on top of B29, and the desk console (stage B). Tests on fake venues: a hold then a lock with the guards met ends `confirmed` with no second tap; with the organiser absent for 3 hours it pushes and releases at K7; with "Deposit paid" it never releases; head count N plus 2 confirms at N and drafts the change; a hold survives the 2-hour hard stop and ends at K7; **a plan cancel on the agent route sends exactly the message shown on the sheet, after the tap**; a move sends a change request, never a cancel; a swap keeps the old table until the new yes; a venue cancel after yes moves the plan to `locked` and pushes at once; **with a person standing in for the agent, a table timed outside desk hours is offered the self routes only, with the reason; an agent-route cancel tapped when the desk is closed gives the organiser the text and a Call button and the card says the venue has not been told; a venue cancel found on the desk line at the 10:00 read on a closed day triggers T25;** a K14 release happens only with fewer than 2 people in, uses the cancel wording and triggers T25; a second hold for the same crew that night is refused; K14 runs on every confirmed table; no template promises payment.

**G9.** P1 to P3, P6. Tests: the facts block shows a checked date and hides empty facts; 300 venues have facts and a contact note before stage B.

**G10.** One end-to-end test per row of section 4 (45 rows) on each shape it applies to. Pass line: every scenario ends in `happened`, `cancelled` or `expired`, and no timer is left pending.

### 7.3 Order, and how this sits beside the one-week plan

`plan/11-one-week-plan.md` owns every builder from Mon 30 Nov to Mon 7 Dec, and its friends alpha ships the old rules of `04`. This plan does not compete with it.

| When | Runs | Waits for |
| --- | --- | --- |
| This week (to 7 Dec) | G0 only, as documents, if weekly usage allows (the rule in `plan/11`). The founder answers GD-16 to GD-18. Stage A is prepared on paper (section 10). | Nothing in code starts. G1 could run in its own package but would change what the API does at lock, so it merges after the alpha is tagged. |
| Week of 7 Dec, wave 1 | G1, G2, G9 in parallel. G7 writes the templates for Meta. | The 7 Dec tag. B42, B44 merged (schema quiet). |
| Wave 2 | G3 (after G1, G2). G4 (after G2 and B29). | B29 merged (due Sat 5 Dec in `plan/11`; if it slips, G4 waits and G3 goes on). |
| Wave 3 | G5, G6, G7, from the contracts. G8 after G4. | B14a, B14b, B16, B45 merged, so the plan screens are not edited by two workstreams. |
| Wave 4 | G10 full run. Reviews. Stage B. | Section 10's conditions. |
| After pilot | GV. | The pilot's results. |
| V1 | G12. | — |

Critical path: G0 (3) → G1 (4) → G3 (7.5) → G6 (8.5). That is **23 agent-days if each waits for the one before to merge, and about 17 if G6 starts from G3's contract** after G3's first day and a half. With reviews, plan on **about 4 to 5 working weeks from 7 Dec**. Inside G5 and G6 the Simple mode screens are built first, so the default flow can be tried before the open vote is finished. The agent in code (G8) is beside that path, not on it; it waits for B29, Meta's answer and GD-18, and the desk does its job until then.

### 7.4 Overlap with B48's workstreams (WG0 to WG7)

So that nothing is built twice. `TRACKER.md` is not edited here; this is the proposal for the orchestrator.

| B48 workstream | Overlap | Proposal |
| --- | --- | --- |
| WG0 spec update | The same files as G0 | **Folded into G0.** One edit of `04`. |
| WG1 Simple mode | The plan preset (G3), the friend page (G5), the organiser's screen (G6) | **No separate workstream.** Its 3 days are inside G3, G5 and G6, which build Simple mode first. |
| WG2 free concierge in one-to-one WhatsApp chats | The guest's "Get updates on WhatsApp" join; vote and "I'm in" replies; reminders | **WG2 owns the people side** of WhatsApp. G7 keeps only the venue side. G5 carries the button that opens the chat. WG2's message cap (4 a plan) is the ceiling; this plan's capped set (1.7) sits inside it. |
| WG3 legal | The legal points in 1.10 and 2.4 | **WG3 is the only editor of `docs/legal/`.** G0 hands it the list. |
| WG4 Meta badge and use-case check | The question whether a hold request to a venue that is not our customer is accepted as a template (GD-18, 2.8) | **Add that question to WG4's written ask.** No second ask. |
| WG-T hand-run Plan group test | Runs in pilot stage A, on the same desk and testers | **Inside G11 stage A.** One clash to settle: WG-T wants 6 to 10 crews; stage A is held to about 20 named testers (3 or 4 crews) for legal cover (10.1). Either WG-T runs with those crews, or it waits for stage B's cover. |
| WG5 paid Plan groups, WG6 billing | None | V1, outside this plan. |
| WG7 WhatsApp cost lines | The message cap in 1.7 | None to build. WG7 should cost the capped set. |

## 8. What stays out

- The scoring formula is unchanged; its job changes (GD-8).
- No holding of money; no deposits or card details through Plansy.
- Nothing on the venue's own side in the pilot (GD-0).
- No booking message without a tap, single or standing (2.4).
- **Plansy never posts into, reads or joins a crew's own WhatsApp group.** Meta does not allow it, and decision 36 rules out unofficial tools. Nothing in this plan depends on it: where a friend cannot be reached, the organiser posts the line.
- **The one exception, by decision 36:** a Plan group that Plansy itself creates, which each member joins by their own yes. That is V1, and only if the hand-run test (WG-T) passes, Meta grants the badge and the advocate agrees. It is built by WG5, not by this plan. This plan's rules (the state machine, the cap on messages, the booking agent) apply inside such a group unchanged.

### Related: B48 and decision 36

`docs/product/audits/2026-11-30-group-flow-and-whatsapp-group-mode.md` (B48) audited the same flow. The founder accepted all its recommendations (decision 36). This plan now follows it: Simple mode is the default (1.0), and workstream overlaps are settled in 7.4.

Points where version 6 of this plan and B48 disagreed, and how each is settled:

| # | B48 | Settled as |
| --- | --- | --- |
| 1 | One tap picks one option; no Maybe, Pass or Can't | **Simple mode, the default** (1.0). In, Pass and Can't exist only in an open vote. |
| 2 | Friends do not suggest unless the organiser allows it | Simple mode: off by default. Open vote: 1 each. |
| 3 | One fixed time; friends cannot propose times | Simple mode. Slots only in shapes B and C under "More options". |
| 4 | Friends get at most 4 messages a plan | 4 is the ceiling; the capped set in 1.7 is 2, or 3 with a change. |
| 5 | Lift section 8 for Plansy-made groups | Done above, as V1. |
| 6 | A hand-run Plan-group test in stage A, with 6 to 10 crews | **Still open:** stage A is 3 or 4 crews (7.4). |
| 7 | Cites this plan's "section 9.4, marks 5 and 6" | Now section 10, marks B3 and B4. |
| 8 | "Let Tilly pick" makes an RSVP plan | Shape D with reason `concierge_pick` and an honest line (1.0). |

## 9. Real-life check

Ten Nairobi nights, then the audit's four, walked through the rules above, **all in Simple mode** unless the row says the organiser opened a vote. Clock times come from the 1.6 table. These are reasoned walks, not measurements; section 10 is the measurement. "Friend" means the passive friend.

| # | Night | How it goes under these rules | Taps: organiser / friend | Messages: organiser / friend | Decided in | Where it can still stall, and the answer |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Friday office drinks for 8, Westlands, decided in WhatsApp. Plan made 3:30pm for 5:30pm. | Kevin taps Drinks; three places that take 8 as walk-ins. The group picks in the chat. He taps "We decided in the chat", sets 8, and calls the venue himself: it is inside 2 hours, so the agent does not message (K6); in desk hours the desk can call. | 8 / 0 or 1 | 0 or 1 / 0 or 1 | About 15 minutes | He never opens the app, because the chat was enough. Only the list of places that really take 8 at 5:30 earns the open (G9). |
| 2 | Birthday dinner for 12, a week ahead, with a deposit. | Shape D, locked at share. Amina taps hold at once: "about 12; we confirm Thursday 8:20pm". Friends tap in. Thursday 8pm (K4): "11 are in. Give them the final number?" 11 is within 1 of 12, so the agent confirms at 11. The venue asks KES 5,000; she sees its words, pays the venue, taps "Deposit paid". | About 12 / 1 | 3 / 2 | At once | RSVPs after Thursday: late-joiner rule; 2 or more extra is one tap. Not in the MVP: hiding the plan from the birthday person; chip-in. |
| 3 | A couple at 7pm. | Ask, three cards, one shared as a place link, a call or a walk-in. No plan is forced. No K12 push (inside 2 hours). "Did you go?" next morning. | 6 / 0 | 0 tonight / 0 | 3 minutes | Full on arrival: "call first" on places that fill up. |
| 4 | Four friends; two never open the link. Made Thursday 6pm for Friday 8pm. | Cutoff Friday noon. Achieng taps in. At 8pm Thursday K5 is met (2 In, 2 hours): Wanjiru adds Brian and Sam by name, locks, taps Book. It is 8pm: inside K6 on a Thursday, so the desk asks at once; a later tap would wait for 10:00. | 10 / 1 or 0 | 3 / 2 or 0 | 2 hours | Brian and Sam are not reachable: Wanjiru posts the decided card. |
| 5 | The organiser is in meetings, then traffic. Made 1pm for 8pm, with a hold tapped at 1pm. | Cutoff 3:00pm. Three friends each picked an option with one tap. No answer to the prompt; locks 3:15pm on the held place. The guards pass (she opened the plan at 1pm, under 3 hours ago; 4 are in; count unchanged): the agent confirms by 3:20pm. At 5:00pm K14 asks everyone reachable "Still on?" She is driving; Achieng, a member, taps "Still on" and the table is kept. Had nobody answered, the table would still be kept (4 are in) and the desk alarmed. | 7 / 1 | 3 / 2 or 3 | 2h15; table at 3:20pm | Had she been away since morning, or nobody else in: one push, then the hold is released at 3:20pm and K9 asks Achieng to book at 4:15pm. If Achieng were a light guest with no WhatsApp updates, nobody could be asked: the card shows walk-ins at 6:00pm. |
| 6 | The venue does not answer. | The agent sends at 12:10, chases at 12:40 (K10, outside peak), and at 12:55 (K11) the desk calls. Nothing: one push, "Mama Rocks isn't answering. Ask Nyama Mama?" One tap. | 2 / 0 | 2 / 2 | — | Outside desk hours it is her own call (rung 5) and K12. |
| 7 | A friend asks for another place 4 hours before; table confirmed. | 4pm is before K16 (5:00pm with a table). Wanjiru sees the cost line and taps Keep. Brian is told. | 1 / Brian 4 | 1 / 1 | 5 minutes | No answer: K17, the decision stays. Brian as an unreachable guest sees the answer when he next opens the link. |
| 8 | A late joiner at 7:15pm for 8pm. | Plan card, "I'm in", count 7. A change of 1: nothing sent, no push. | 0 / 2 | 0 / 0 | — | Three joiners: one tap, the agent or the organiser tells the venue. |
| 9 | The group splits 3 and 3. | In Simple mode a 3-3 tie goes to the organiser's own pick, and the line says so. Usual end: a "then:" line for drinks at the other place. Sometimes a fork; joining it asks to leave the first; only one of the two may hold a table. | 2 / 1 | 1 / 1 | At the cutoff | A real quarrel is not the app's to fix. It can make the reason plain. |
| 10 | The same crew every Thursday. | Wednesday 6pm (K23): one tap repeats the plan. The stable crew link is pinned in the group. | 3 to 5 / 1 | 3 / 2 | Thursday noon | Boredom: one pick is always new to the crew. Holding every week and releasing: rule 8. |
| A | Saturday nyama choma for 9, Kiambu Road. Made 11:00 for 2:00pm. | Cutoff 11:30 (2h30 before). Locks by 11:45. K9 does not fire: she is answering. The agent may send until 12:00, but the venue wants 3 kg ordered ahead with M-Pesa: the reply is read as money asked, and she calls and pays the venue herself. K13 at 12:00 finds the plan locked, as it should. Re-pick asks until 12:30. | 8 / 1 | 2 / 2 | 30 to 45 minutes | The agent adds little here. The place facts should say "order ahead; pays by M-Pesa", so the app offers Call first. |
| B | Friday drinks for 7. The venue says yes, then at 5:10pm cancels the 7:00pm table. | T25: the card stops saying "Booked"; Wanjiru is pushed at once (outside the cap and quiet hours). Inside 2 hours: the desk calls the next place; she can also call or pick a walk-in. | 1 or 2 / 0 | 1 extra / 1 if the place changes | 10 minutes | The desk is closed (Monday to Wednesday): her own call. |
| C | Sunday lunch for 10 in Karen, planned Thursday; a deposit; the count grows to 13; she is at a wedding. | Cutoff Saturday 8:00pm, K7 8:20pm, inside desk hours. Deposit paid, so nothing is released. At 8:20pm the agent confirms at 10 (the sheet's count), the change to 13 waits for her tap, the desk is alarmed and she is pushed. | 8 / 1 | 3 / 2 | Saturday 8:15pm | She never taps: 13 arrive at a table for 10. The Sunday 10:00 reminder repeats the unsent change. |
| D | The Thursday crew forks; later the organiser deletes his account. | The crew link shows a chooser. Achieng's hold tap is refused: "Otieno's plan already holds a table tonight." On deletion: holds released; the confirmed table goes to a co-organiser who accepts within 24 hours, else his delete tap sends the cancel. | — | — | — | Nobody accepts: the table is cancelled cleanly. |

What the walks say: it works when the organiser carries it and friends tap once or not at all. In no night did the organiser need to open the full vote; the friends' one-tap picks changed the result in 2 of the first 10. Step counts held: the organiser shared in 3 steps and booked in the fourth, and no friend needed more than 1 tap after their first visit. Over a whole night the organiser makes 7 to 12 taps in these walks. The agent earns its place on plans made a day or more ahead, and after the yes (nights B, C); on same-day plans the organiser's own call is the real path. The weakest night is the first: only good place facts earn the open.

Rules changed by the walks and the audit (all are in section 1 and 2; this is only the list):

| Was | Now |
| --- | --- |
| Cutoff the evening before for any plan made ahead | K1 |
| RSVP plans shared the cutoff | K4; shape D locked at share |
| Early agreement needed more than half the head count | K5 |
| Silent organiser at 30 minutes, role taken away, could fire before the cutoff | K9; a helper |
| "Did they say yes?" at 30 minutes | K12 |
| Re-pick asks until 3 hours before | K16 |
| Any head-count change told the organiser | The head-count rule (1.4) |
| A split had only a fork | "then:" line; leave-on-fork |
| Weekly prompt on Thursday; a new link each time | K23; the crew link |
| "I'm in", then vote, typing a name | One button; chips |
| The full vote for every plan | Simple mode by default; the open vote only under "More options" (1.0) |
| No limit on messages | The cap in 1.7 |
| A hold could confirm with nobody watching | The guards in 2.3; K14 on every table |

## 10. The pilot (G11): stages, cover and marks

### 10.1 Stage A: a paper pilot, small and honest

| Point | Stage A |
| --- | --- |
| What it is | A hand-run test of the **behaviour**: who decides, how, and whether a table gets booked when a desk does the asking. It is not a test of the new screens; they do not exist yet. |
| Who | The friends alpha of `plan/11`: about 20 named testers, so 3 or 4 crews. That is the size the missing advocate review and regulator registration were accepted for. Not more. |
| What the organiser uses | A WhatsApp message to the desk ("Dinner Friday 8pm, 6 of us, Kilimani") and, from 7 Dec, the staging link if they like. The staging build runs the old rules; plans made on it are noted as a baseline, not scored. |
| What the desk uses | A printed checklist of sections 2.2 to 2.7, an ordinary business WhatsApp line, a phone, and one private spreadsheet. No console; that is stage B. Scripts say "Plansy's booking desk". |
| The sheet's columns | Crew; plan date and time; shape; head count asked and arrived; when shared; first friend reply (time); how it was decided (vote, early agreement, organiser, default, chat); who decided; hold asked, K7, outcome and time; request sent and venue answer with times; route (desk message, desk call, organiser's own); table lost (yes / no); cancel or release sent (time); did they go (asked next day by a call or message); problem at the door; messages the desk sent to each person; complaints. |
| True needs | One phone line. One or two people on the desk (K24). The sheet. A consent line each tester agrees to in WhatsApp before their first plan (G0 drafts it, WG3's follow-up owns it; it says what is noted and for how long). |
| When | From the weekend after the needs are in place. It does not wait for code. It does not start "this week" unless the phone line and consent line exist. |
| Length | At least 3 weekends, plus 14 days after each crew's first plan for mark A6. |

Stage A marks, counted from the sheet. With 3 or 4 crews these are signals, not statistics.

| # | Measure | Go | No-go |
| --- | --- | --- | --- |
| A1 | Plans decided by a person (vote, early agreement, organiser, chat), not left to the default | At least 8 of 10 plans | Fewer than 5 of 10 |
| A2 | A friend other than the organiser replied, anywhere | At least 6 of 10 plans | Fewer than 4 of 10 |
| A3 | A table or walk-in was settled before the time | At least 6 of 10 decided plans | Fewer than 3 of 10 |
| A4 | The night happened (asked next day) | At least 5 of 10 plans | Fewer than 3 of 10 |
| A5 | Every hold was confirmed or released by its K7 | All | Any miss: holds stop until the cause is fixed |
| A6 | Crews that asked for a second plan within 14 days | At least 2 of the crews | None |
| A7 | Told "booked" when it was not, or no record at the door (asked next day) | None | Any: the desk's steps are fixed before the next weekend |
| A8 | Organisers who say it was less work than usual | Most | Fewer than half |

Recorded, no mark: venue reply times; how each plan was decided; which route booked; what venues said to a hold.

### 10.2 Stage B: the built loop

| Point | Stage B |
| --- | --- |
| Needs | Wave 3 merged (G1 to G7), the desk console (G8) or the agent itself, and **legal cover for the size**: the advocate's review and the regulator registration (decision 21), or the founder's written decision to widen the alpha (GD-17). |
| Reach | WG2 and the live WhatsApp number make light guests reachable. If the number is not live, only app members are reachable: friends get the lines the organiser posts, and B8 is recorded only. |
| Size | At least 12 crews and 30 plans, over at least 3 weekends, plus 14 days after each crew's first plan. |
| Shares | The counts below ("24 of 30", "19 of 20", "5 of 12") are shares; with more or fewer plans or crews, keep the same share. |
| Counting | From the event log (section 6, Metrics) for B1 to B8. B9 and B10 from a call to the organiser the next day, and the log says so. Two marks are interviews. |

| # | Measure | How it is counted | Go | No-go |
| --- | --- | --- | --- | --- |
| B1 | Decided by a person | Plans locked with reason `early_agree`, `organiser_pick`, `outside`, `repick_*`, or `deadline` with at least one friend's reply; not `default_pick` | At least 24 of 30 plans | Fewer than 15 |
| B2 | Time to the first friend's reply | Median minutes from share to `first_friend_reply` | 60 or less | Over 240, or no reply on more than half the plans |
| B3 | Taps for a friend, Simple mode | `taps_to_in` | Median 1; 27 of 30 within 2 | Median over 2 |
| B4 | Organiser's start, Simple mode | `create_to_share_ms`, taps and steps | 4 steps, 6 taps and 60 seconds or less (median) | Over 10 taps or 2 minutes |
| B5 | A friend took part | Plans with any tap by someone else | At least 18 of 30 | Fewer than 12 |
| B6 | Booking outcome known | Decided plans marked confirmed (venue or organiser) or walk-in | At least 15 of 30 | Fewer than 9 |
| B7 | Nights out | Plans in `happened` | At least 12 of 30 | Fewer than 8 |
| B8 | Messages to a friend | Median capped messages (1.7) per reachable friend per plan | 3 or fewer | Over 4 |
| B9 | False "booked" | Next-day call: was the table there? | None | Any: holds and agent confirms pause |
| B10 | Problems at the door | Next-day call | At most 1 | 3 or more |
| B11 | Holds closed by K7 | Log | All | Any: holds pause until fixed. This stops holds only, not the loop. |
| B12 | Cancels and releases on time (K15) | Log | At least 19 of 20 | Fewer than 16 of 20 |
| B13 | They come back | Crews with a second plan within 14 days of their first | At least 5 of 12 crews | Fewer than 3 of 12 |
| B14 | Less work | Interview | At least 8 of 12 organisers | Fewer than 6 |
| B15 | Annoyance | A STOP, a mute complaint, or "too many messages" in the interview | At most 1 of 12 crews | 4 or more |

Recorded, no mark: the organiser's total taps per plan; B3 for first visits and return visits apart; how many plans the organiser opened to a full vote, and friends' taps in those (the aim is a median of 4 or fewer; if under 1 plan in 10 is opened, the open vote is a candidate to cut); venue reply time (a slow venue is not a product failure); share of decisions by route; "Did they say yes?" and "Did you go?" answer rates; reachable friends per plan; re-pick asks; helper use; Can'ts and overrides.

### 10.3 The decision rule

| Result | What happens |
| --- | --- |
| **Go** | B1, B6, B7 and B13 meet "go" and none of B1 to B8, B13 to B15 is at "no-go". G12 and GV are planned. |
| **Fix and re-run** | Something sits between the lines. Fix that step, run one more weekend. |
| **No-go** | Any of B1, B6, B7, B13 at "no-go" after one re-run. Stop G12 and GV. Rethink around the routes that worked, most likely "I've picked, who's in?" and finding a place for two. |
| **Agent stops** | B9, B10, B11 and B12 judge the agent and the desk, not the loop. A miss pauses holds or agent confirms until fixed; the loop carries on with the self routes. |

Stage A's result decides one thing: whether the open vote in G5 and G6 is worth building at all, or whether Simple mode alone ships first. The Simple mode screens are built first either way.

## 11. Open minors

Left open on purpose, each with its owner.

| # | Minor | Why open | Owner |
| --- | --- | --- | --- |
| 1 | The file is still named `plan/10-…`; two files carry that number | The orchestrator renames it at commit (`TRACKER.md`) | Orchestrator |
| 2 | `DECISIONS.md`, `docs/legal/*`, `plan/03` and `docs/product/07` still hold the old wording (decisions 4 and 13, the tap promise, 8.6, desk hours) | This pass may edit only two files | G0 |
| 3 | Start areas for step 4 of 1.9 exist only for members who gave one; guests have none | Location needs its own consent; the step is skipped when fewer than 2 are known | G1, pilot data |
| 4 | Whether Meta accepts a hold request as a utility template | Only the provider can say | Founder, G7 |
| 5 | The light-guest limit of one per browser can be beaten with a private window | Accepted; the organiser sees and can remove guests, and a guest's Can't does not remove | Pilot data |
| 6 | WG-T's size (6 to 10 crews) against stage A's (3 or 4) | Needs the founder or the advocate (7.4) | Founder |
| 7 | The desk people and the phone line (K24) are not named or bought | The founder's decision | Founder |

Round 3 minors (n1 to n11):

| # | Minor | Status | Owner |
| --- | --- | --- | --- |
| n1 | A hold on an RSVP plan: when it confirms | **Fixed** (2.3, shape D row) | — |
| n2 | The hold's confirm-by is tight for plans made a day ahead (5 minutes to answer; the "opened in the last 3 hours" guard rarely true at noon) | **Open.** The audit suggests K7 = K1 plus 45 minutes and a guard of "opened since the hold was asked, or in the last 12 hours". It changes K7, the worked table and night 5, so it goes to G0 with GD-16. | G0, founder |
| n3 | Three timer slips (K9's prompt unnamed; night 6's chase time; "under 3 hours") | **Fixed** (K9; section 9 night 6) | — |
| n4 | Who edits `docs/legal/` | **Fixed in the text:** WG3 only. **Open:** the orchestrator adds a follow-up row for WG3 (about 1 day). | Orchestrator |
| n5 | Reachability depends on WG2 and the live number | **Fixed** (G5 needs; 10.2 "Reach") | — |
| n6 | Simple mode's four loose ends | **Fixed** (1.0; T3; 1.8) | — |
| n7 | Step counts cover the start, not the whole night | **Fixed** (1.0 row; section 9; 10.2 no-mark measures) | — |
| n8 | Pass-mark details | **Fixed** (events; shares; the open vote sized at about 3 days) | — |
| n9 | The venue fee still appears | **Fixed** (3; GV; 7.3) | — |
| n10 | Two approval details: the cancel after account deletion can come 24 hours after the tap, longer than a single tap lives; a K14 release needs the cancel wording | **Half fixed:** K14 now uses the cancel wording. **Open:** a standing action `booking_cancel_on_delete` (expires 24 hours after the delete tap) to add to 2.4. | G2, G4 |
| n11 | Three schema and table loose ends | **Fixed** (T11; section 4 row 3; 2.3) | — |

Open items for GD-16 to GD-18 (G0, 2 Dec 2026). All three are decided (decision 38); these are the places where their text is still pending. Until this file is rewritten, `docs/product/04` and `DECISIONS.md` (17, 38) win where they differ from the sections named here.

| # | Item | What is still pending | Owner |
| --- | --- | --- | --- |
| GD-16a | The open vote keeps **In / Maybe / Pass** (decision 17; the GD-16 drop of Maybe reversed) | Sections 1.0 (friend row and the "Cut from the open vote" line), 1.4 (light guest "vote In or Pass"), 1.5 (Votes row), 1.8 (quick re-pick "In or Pass") and 1.9 (winner rule) still read In and Pass only. `docs/product/04` steps 5, 7 and 10 now carry the rule: Maybe is neither In nor Pass, breaks a tie after fewest Pass, is shown as a count, and is offered in a quick re-pick. Fold this into a later version of this file. | Next plan/12 revision; G1 builds from `04` |
| GD-16b | Totals after your own vote (changes decision 4) and the T25 push outside quiet hours (an exception to decision 13) | The note on decisions 4 and 13 in `DECISIONS.md` is not written (outside the files G0's 2 Dec pass may touch). `docs/product/04` step 5 states it. | Orchestrator (one line in `DECISIONS.md`) |
| GD-16c | n2: K7 tight for plans made a day ahead | Still open, as in the round 3 list above. | Founder, next plan/12 revision |
| GD-17 | Pilot stages, size, cover and marks (section 10) | Section 10.1 still says the desk is "one or two people" from "the weekend after the needs are in place"; N-9 (taken as recommended, decision 39) starts the paper pilot on 11 Dec with the founder as the desk. The tester consent line G0 was to draft is not drafted (WG3 owns `docs/legal/`). | Next plan/12 revision; WG3 |
| GD-18 | First contact with venues: the desk calls top venues first; the organiser sends for the rest | The question to the WhatsApp provider (is a request to a venue that is not our customer a utility template?) is not yet asked; it goes in WG4's written ask (7.4). The legal point on venue contact notes is in the list for WG3 (1.10). `docs/product/07`, `plan/02` and `plan/03` now say "only numbers the desk has confirmed by a call". | Founder via WG4; WG3 |

## 12. Fix log for the round 2 audit

| Finding | What changed | Where |
| --- | --- | --- |
| M1 Timers collide on same-day plans | Same-day cutoff is now 2h30 before or 2h after creation. The silent-organiser timer starts only after an unanswered prompt, never before the cutoff, and not in the last 90 minutes. Walk-ins show only from `locked` or `booking`. One table of all numbers, with a worked example for plans made at 1pm, 4pm and 6:30pm. | 1.6 (K1, K9, K13, K16, worked table); G1 and G3 tests |
| M2 Hold confirmed with nobody watching | Guards on the automatic confirm (organiser recently present, 2 people in, count within 1, time unchanged). Otherwise a push, and release at confirm-by. Never released once a deposit is paid. Still-on check on every confirmed table. Night 5 rewritten. | 2.3; K14; section 4 row 41; section 9 nights 5 and C |
| M3 One tap against the approvals gate | A standing approval is specified: actions, expiry, ranges, uses, messages shown word for word. Owners named. Legal wording added to G0 and the advocate's list. | 2.4; 1.10; section 6; G0, G2, G4 |
| M4 Cancel and move written two ways | One table, one rule per route. Cancel: the sheet shows the message and the tap sends it (agent), or gives the text (self). Move: always a change request first. T10, T12, T13 and T24 point to it. The G3 and G4 tests now cover the self route and G8 the agent route; they no longer clash. Review rows corrected. | 2.5; 1.3; 7.2; review |
| M5 "Ask both" | Deleted. The only exception to one venue at a time is a replacement beside a confirmed table. | 2.5; 2.6 rule 5 |
| M6 Four head-count rules | One rule: 1 is told on arrival; 2 or more needs a tap; a hold confirms without a tap only within 1. `plan/03` 8.6 and `07` added to G0. Night 2 corrected. | 1.4; 2.3; 2.4; G0 |
| M7 Two re-pick deadlines | One deadline, K16. GD-12 reworded with a note that it changed after the founder accepted it (now part of GD-16). Quick re-pick ends at K18. G1 test fixed. | 0 (GD-12, GD-16); 1.6; 1.8; 7.2 |
| M8 No exit from `booking` or a lost table | "We're here" and expiry now start from `booking` too. New T25 for a table lost after the yes. T9 split by route. Cancel allowed from every live state. A hold is not ended by the 2-hour hard stop. | 1.2; 1.3 (T9a, T9b, T11, T12, T17, T25); 2.3 |
| M9 RSVP shape unclear | Shape D is `locked` at share. "RSVP by" is a prompt, not a state or cutoff. No votes, Can't or re-pick asks on it. | 1.1; K4; T1; section 4 row 44 |
| M10 Friends cannot be reached | "Reachable" defined. A "Get updates on WhatsApp" button the guest starts. Helper and quick re-pick only with a reachable person; otherwise a line the organiser posts. Reachable friends counted in the pilot. | 1.4; 1.7; 1.8; K9; section 10 |
| M11 Anonymous Can't | A guest's Can't does not remove; the organiser sees a count and can override any Can't that is not a profile limit, shown honestly; a floor of 2 places; chip claims shown and undoable, and can never mark someone out. | 1.4; 1.5; 1.9; section 4 row 42 |
| M12 "Everyone voted" locks too soon | The automatic lock is removed; it is now a prompt to the organiser. | 1.3 (T3, T6 removed); section 6; G1 test |
| M13 Open link and the legal pack | Count, not names, before joining. Named guests hidden until "they know". Link reset. Crew link shows nothing to a stranger. Four legal files and the advocate's points added to G0. Stage A cut to the 20 named testers; stage B needs legal cover. | 1.10; 1.4; G0; 10.1; 10.2 |
| M14 Stage A and the one-week plan | Stage A is a paper pilot with its true needs listed; the desk console moved to stage B. A section places every workstream against `plan/11`: nothing in code starts before 7 Dec. | 10.1; 7.3; 0.1; 2.8 |
| M15 Pass marks | "Decided by a person" replaces "reached locked". "First friend's reply" replaces the timer-bound mark. Missing events added. Stage A has its own marks from the desk sheet. False "booked" and door problems are counted by a next-day call. Venue reply time is recorded only. Marks are counts of plans and crews. The 14-day wait is built into the stage length. Agent marks stop the agent, not the loop. | 10.1 to 10.3; section 6 (Metrics) |
| M16 Missing booking outcomes | Ten rows added, each with a rule and a test: venue cancels after yes, wrong number, both book, unanswered hold, venue's hold limit, money or card asked, two plans one crew, organiser leaves or deletes, expiry with a booking, no-show defined. | Section 4 rows 30 to 41; 2.2; 2.6 rule 8; 3; G10 |
| M17 "Confirm by" undefined | Defined once (K7), offered only inside the sending window and desk hours, shown on the sheet, with a rule for moving the cutoff and for the venue's own limit. | K6, K7, K8, K24; 2.3 |
| m1 | Opening line corrected. | 0 |
| m2 | Totals recomputed and checked against the table (44); the critical path shown with its sum (23, or about 17). | 7.1; 7.3 |
| m3 | Tracker facts, B48 and the file name stated. | 0.1 |
| m4 | G3's scope lists its transitions; R9, R10, R12 have an owner; `bookings/self/` and `bookings/hold/` split from B29's folder. | 6; 7.2 |
| m5 | "45 minutes from the first send", once. | K11 |
| m6 | One set of desk hours, with staffing. | K24 |
| m7 | The scenario table lives here; the review's copy is marked history and its stale lines corrected. | Section 4; review |
| m8 | The change to decision 4 is noted; the bandwagon claim is dropped and the limits said plainly. | 0 (GD-10); 1.5 |
| m9 | The guard has a line and a definition; step 4's data is stated; the organiser's pick counts as In; the free ask is outside the two. | 1.5; 1.8; 1.9 |
| m10 | Helper wording and a rights table. | 1.2; 1.7 |
| m11 | The capped messages are named; the pilot mark counts the same set. | 1.7; B8 |
| m12 | "Noted in the log", name and role, personal numbers, Meta's possible refusal, stage A wording. | GD-18; 2.2; 2.8 |
| m13 | G10's pass line uses end states and a pending-timer check. | 7.2 |
| B48 and decision 36 | Simple mode is the default everywhere, with plain step counts; the open vote is trimmed and opt-in; section 8 reflects decision 36; G0 takes in WG0; overlaps with WG1 to WG7 are settled without duplicate workstreams. Nothing depends on Plansy being inside a crew's own group. | 1.0; 1.1; 1.5; 1.9; 7.1; 7.4; 8; 9; 10 |
| **Round 3** | | |
| N1 A confirmed table cancelled by timer | Any reachable person's "Still on" keeps the table. A timer release happens only when the table was confirmed with no fresh tap and fewer than 2 people are in at 2 hours before; otherwise it is kept and the desk alarmed. The check is skipped when the confirm is inside 3 hours. A release under K14 is a trigger of T25, with a notice and a scenario row. Worked table and night 5 corrected. | K14; 2.3; T25; 1.7; section 4 row 45; 1.6 worked table; section 9 night 5 |
| N2 A table timed outside desk hours | The desk route is offered only when the table time is inside desk hours. Outside hours, cancel, change and late notices fall to the self-route text, and the card says the venue has not been told. The desk line is read at 10:00 on closed days. Three G8 tests added. | K24; 2.5; 7.2 (G8) |
| n1 to n11 | Nine fixed in the text, two left open with owners. | Section 11 |

> **Amendment, 30 Nov 2026:** the open vote keeps **In / Maybe / Pass** (decision 17 back in force; DECISIONS.md #38 amended). Wherever this plan says the open vote shows In and Pass only, read In / Maybe / Pass; dropping Maybe is kept as a provision to decide with pilot data.

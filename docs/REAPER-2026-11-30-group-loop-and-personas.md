# Reaper review: the group loop and the personas

Date: 30 Nov 2026. Scope: the group loop, the booking hand-off, place selection and five personas. Job: try to kill the idea, then say honestly if it survives.

Read for this review: the repo rules file; `DECISIONS.md`; `docs/product/01`, `02`, `04`, `07`, `10`, `11`, `13`, `14`, `15`, `17`; `briefs/B03`, `B06`; `plan/02`, `plan/03` (section 8), `plan/04`; the code in `packages/huddle-engine`, `apps/api/src/modules/plans`, `apps/web/app/(guest)` and `services/whatsapp/src/flows`; `knowledge/research/2026-11-29-market-data-booking-research.md`; `knowledge/respia-2020/A`, `B`, `C`. A few web searches. Where I found no evidence I say so.

The build plan that follows from this review is in `plan/12-group-loop-build-out.md`.

## Verdict

**ALIVE WITH CHANGES.**

Findings: **3 critical, 15 major, 14 minor.**

The idea survives, but not in the shape the docs give it. Today the docs describe a fair voting system that needs six people to take part. Real groups do not behave like that. One person plans, one or two reply, the rest ask "where are we going?" on the day. If Plansy needs the vote to finish before anything gets booked, most plans will die in the WhatsApp group, as they do now.

What survives is this: **a tool for the one person who always plans.** It gives them a shortlist that fits the group, one message to drop in WhatsApp, a table booked or a clean hand-off to the venue, and a plan card everyone can open. The vote is a nice extra on top, not the engine.

Three things must change before the build goes further:

1. A booking must be able to happen with zero votes.
2. The organiser must be able to just pick.
3. The loop must be tested with real crews before more of it is built. Respia never reached a user. That must not happen twice.

### Status after the round 2 audit and decision 36 (30 Nov 2026)

Read this first. Three things happened after this review was written.

1. **A second, independent audit failed the build plan** (`docs/REAPER-ROUND-2-2026-11-30.md`: 0 critical, 17 major, 13 minor). Version 7 of `plan/12-group-loop-build-out.md` answers every major; its section 12 is the fix log. A third audit (`docs/REAPER-ROUND-3-2026-11-30.md`) found 2 more majors and 11 minors; both majors are fixed in the plan and the minors are in its section 11.
2. **The founder made Simple mode the default** (decision 36 in `DECISIONS.md`, from the B48 audit) and said the in-app flow "can't also be so many steps". In Simple mode the organiser takes 4 steps and a friend 1 tap ("I'm in, B works"). The In / Pass / Can't vote and the "most In, no can'ts" rule in this review now run **only when the organiser opens a vote**. The plan, section 1.0, gives the step counts.
3. **The build plan is now the one source** for every rule, number and scenario. This review is the reasoning behind it. Where the two differ, the plan wins.

What in this review is now history:

| Here | Superseded by (in the plan) |
| --- | --- |
| "Every possible outcome of the group loop", Parts 1 to 3 (29 rows) | Section 4: one table of 45 rows, with the booking outcomes the audit found missing |
| "Keep the booking alive: the fallback ladder" | Section 2.1 |
| "Re-pick after a loss" table | Sections 1.8 and 2.5; one deadline (K16) |
| "The rule: most In, no can'ts" and the vote audit | Sections 1.5 and 1.9, for the open vote only; Simple mode's rule is in 1.0 |
| Every time and limit quoted here (30 minutes, 45 minutes, 3 hours and so on) | Section 1.6, the only table of numbers |
| Pilot of "10 to 15 crews" starting now | Section 10: a paper stage A with about 20 named testers, then stage B |
| Venue fee findings | Decision 37: no venue payments for now |

The findings F1 to F32 and the persona audit stand as written. Finding counts are unchanged: 3 critical, 15 major, 14 minor.

### Pilot scope (founder decision, 30 Nov 2026)

The first pilot is **the user side only**: helping people decide and get booked. It does not work on the venue's own side and does not seek payment from venues. This is decision GD-0 in `plan/12-group-loop-build-out.md`.

**Founder correction (GD-0a):** the booking agent that acts **for the customer** is user side and stays in the pilot. It asks a venue to hold a table, confirms, chases, changes the head count or time, cancels, releases a hold, and moves to the runner-up, always starting from the organiser's one tap. Only the venue's own side waits: claims and opt-in screens, the venue dashboard, attribution for billing, fees. Until the agent is built and the WhatsApp templates are approved, a person on the desk does the agent's job by hand, so the pilot does not wait (`plan/10`, section 2.1).

One caution I must flag: the founder's wording is "no venue opt-in needed". No claim or sign-up is needed. But WhatsApp's business rules ask for a recipient's yes before a business sends the first message, and the market research warns of bans. The build plan raises this as GD-18 and recommends a first phone call that records the venue's yes.

What this changes in this review:

| Item | Status |
| --- | --- |
| F9 (venues cannot tell which guests came from Plansy) | Moves to after the pilot. The booking code stays in every message because it helps the user; the venue page and billing use of it wait. |
| F3, the venue-fee part only | After the pilot. The user part of F3 (one-tap message or call, "Did they say yes?", the booking log, "Did you go?") stays in the pilot. |
| F6 (the lock is too late for a table) | Fixed in the pilot by the agent's hold: "hold a table for 6 at 8pm, we confirm by 3pm", released automatically if the plan goes elsewhere (ladder rung 4). |
| F31 (bookability as a commercial edge) | No commercial side in the pilot. The rule (never for sale, shown when it decides) stays written down for later. |
| Persona (e), the venue manager | Not a pilot persona. The audit stands as input for the venue pack after the pilot. Venues still receive bookings as they do today, from the guest's own WhatsApp or a call. |
| Question 3, point 7 (attribution for venue billing) and the weekly venue count | After the pilot. |
| F8 and question 4 (bookability facts on the top 300 venues) | Stay. They are user-facing, and are gathered by our own calls and public pages, not through venue claims. |
| Everything else | Unchanged. The three critical findings are all user-side. |

### Founder's answer and the real-life check (30 Nov 2026)

The founder accepted the suggestions (decisions GD-1 to GD-4 and GD-7 to GD-15 in the build plan). He asked that the loop be checked against real organising. `plan/12-group-loop-build-out.md`, section 9, walks ten Nairobi nights (and the second audit's four) through the final rules, in Simple mode. Result: the passive friend taps once or not at all and the table still gets booked; in no night did the organiser need to open the full vote. The pilot's stages and pass marks are in section 10 of the plan.

## Findings

### Critical

**F1. Nobody has yet seen a real group use this loop. Respia never got that far, and the MVP plan repeats the pattern.**
- Evidence: Respia's records show no users, no traction, no pilot (`respia-2020/B`, summary: "No validated numbers: no users, no traction"). Customer research was left open (`respia-2020/A`, discovery page 1: "what happened to the Google form we created??"). The group problem rested on "no data ... beyond anecdote" (`B`, section 3). The team's own weak point 9 was scope: "too many products for a pre-seed team" (`B`, section 11).
- Plansy tests the loop (H1) only in a closed beta, after the hub, finder, booking, night tools, reviews, parties, venue page and warehouse are all built (`14`, "In the MVP" and "Launch plan").
- The build is already well ahead of the evidence. The decision engine (98 tests), the guest vote page, the WhatsApp gateway and the plan routes are merged (`TRACKER.md`). No real crew has used any of it.
- I searched for a group "vote where to eat" app that grew large and found none. I also found no published post-mortem. Treat that as "unproven", not "proven dead". The products that did grow around groups are invite tools (Partiful) and money tools (Splitwise-style), where one person does the work and the rest only tap once.
- Fix: run a two-week hand-run pilot with 10 to 15 real Nairobi crews now. Use the guest page that is already built, with a person behind the curtain doing the concierge and the booking. Measure how many friends open, how many vote, who really decides, and whether a table gets booked. Build only what the pilot shows is used.

**F2. The loop needs every friend to do four or five steps. The docs' own targets say most will not.**
- Evidence: a web guest must enter a name and phone number, wait for a code, answer the time, set private needs, then vote on at least 3 places (`04`, steps 2 to 6; `11`, W1 to W3).
- The docs' own targets: 60% of invites opened, 80% of those answer, 70% of those vote (`13`, group conversion). Multiply: about 34% of invited friends vote. In a crew of six that is the organiser plus one or two others.
- The design assumes the opposite. Quorum, anonymity, the least-happy-member score, the veto rule and fairness memory all need most of the group to vote (`04`, scoring formula).
- The organiser "has no extra vote weight" and may pick only in a tie (`04`, roles). So the one motivated person has the least power.
- Fix: design for "organiser plus one or two replies" as the normal case. Let a friend say "I'm in" and vote with one tap and a first name, no code. Ask for the phone number only when they want reminders. Give the organiser a "Just pick" button at every step.

**F3. Most bookings will leave the app, and the docs do not say what happens then. The north star and the venue fee both depend on it.**
- Evidence: at launch only 60 to 100 venues take the agent's WhatsApp request (`14`, launch plan; `10`, onboarding). Every other venue gets a `wa.me` link or "call it yourself" (`07`, booking agent, WhatsApp rules).
- The docs' own targets: 70% of plans lock, 60% of those get a Book tap, 75% of those are confirmed (`13`). Multiply: 31.5% of plans end in a confirmed booking, and only at venues that opted in. The goal is 40% (`01`, winning at 3 months). The gap must come from "we went" check-ins, which no flow in `11` describes.
- The call route has "they said yes / no" buttons (`03`, F3). The `wa.me` route has no return step at all (`11`, F-5).
- The KES 100 fee per seated booking (`10`, pricing) has no way to prove a guest was seated.
- The build plan is ahead of the product docs here. `plan/03`, section 8, and the `bookings` table already have the routes `self_whatsapp` and `call_self`, a booking code (`TNL-XXXX`) and "Confirmed by you" (`confirmed_by: user_reported`). But the bookings module in the API is still empty, and nothing anywhere covers the question on return, the follow-up, a forwarded venue reply, or "we went".
- Fix: the hand-off design in question 3 below. It is small and belongs in the MVP.

### Major

**F4. WhatsApp already does the vote. Voting is not the product.**
- Evidence: WhatsApp group polls now have deadlines and hidden voter names (Aug 2026), and group events have RSVPs and reminders ([WhatsApp blog](https://blog.whatsapp.com/your-group-chats-upgraded-introducing-better-polls-all-and-more); [Lowyat on events](https://www.lowyat.net/2024/328466/whatsapp-events-group-chats/)). These live inside the group, with no link to open.
- Plansy cannot sit inside a crew's own WhatsApp group. The Plansy number is a one-to-one chat (`17`, where it lives; `briefs/B06`).
- Fix: sell what WhatsApp cannot do. A shortlist that fits everyone's diet, budget and travel. A table booked. A plan card. Let the group vote wherever they like, including a native WhatsApp poll, and let the organiser record the answer in one tap.

**F5. The head count will be wrong.**
- Evidence: the booking uses the members who tapped "in" (`04`, step 9). By the numbers in F2, about half the crew never opens the link, but they still turn up. The venue gets "table for 4" and six arrive.
- Fix: the organiser sets the number to book for. They can add friends by name ("Brian, coming") without Brian doing anything.

**F6. The plan locks too late to get a table on a Friday.**
- Evidence: default lock is 2 hours before the time window, plus a 30-minute extension, then up to 45 minutes of venue reply time (`04`, step 7; `07`, WhatsApp timers). A Friday 8pm table is asked for at about 6pm on Friday. Good places are full by then.
- Real organisers book first and tell the group after.
- Fix: offer to ask the venue early (see the fallback ladder, rung 4). Default the deadline to the evening before for Friday and Saturday plans made a day or more ahead.

**F7. Solo and two-person use are treated as second class, but the docs' own numbers need them.**
- Evidence: "Solo search exists, but the group is the reason to come" (`01`, principle 1). Yet the target is 1,500 confirmed nights a month by month 3 (`13`), against 1,000 groups making a plan in the whole first 3 months (`01`). At a 30% to 40% finish rate, groups supply about 100 to 130 nights a month. The other 90% must be solo and couples.
- A crew goes out about twice a month (`01`, who it is for). That is too rare to build a habit on.
- Fix: make "find a place and book it, alone or for two" a first-class flow. Change principle 1 to: "Finding the place is the daily job. The group is why you share it."

**F8. At launch the place page is thinner than Google Maps plus Instagram.**
- Evidence: review text from the vendor is recommended off at public launch (`15`, Q3). Live Google data is recommended off (`15`, Q2). Our own reviews start at zero. The quality score uses "our trust-weighted rating" (`04`, Q). Friends' signals are empty until friends join.
- So a user sees facts, a star number and a link out. They will go to Google Maps for reviews and to Instagram for the vibe, and may not come back.
- Fix: win on facts Google does not have (question 4). Verify the top 300 venues deeply, not 5,000 thinly.

**F9. Venues cannot tell which guests came from Plansy.**
- Evidence: a `wa.me` message arrives from the guest's own number. The venue page shows only requests the agent sent (`10`, "See bookings from Plansy"). So most Plansy-driven bookings are invisible to the venue, and the case for paying is lost.
- Each booking row already has a code (`plan/02`, section 6). No doc says the code goes into the message the guest sends, or that guest-sent bookings show on the venue page.
- Fix: every pre-written message carries "via Plansy, ref TNL-4F2K". After the pilot, the venue page lists every code, however it was sent.

**F10. The office and birthday personas are promised things the MVP does not have.**
- Evidence: they want a deposit, an invoice, chip-in and a hidden guest of honour (`02`, personas 3 and 4). All are V1 or later (`14`, waits). What they get is a human desk open Thursday to Saturday, 5pm to midnight (`07`, human concierge). An HR lead works Monday to Friday, 9 to 5.
- Fix: either open the desk in office hours for groups over 15, or take these two personas out of the launch message.

**F11. Nudges come from a business number. The nudge that works is the organiser's own message in the group.**
- Evidence: reminders to web guests go by WhatsApp from Plansy (`04`, step 7). Friends who tapped a link once now get messages from a company. Many will mute or block it. Each template message also costs money (`market research`, section 3).
- Fix: a "Nudge the group" button that writes a short message with the live score ("Kilimani Rooftop is leading 3 to 1. Voting closes at 5. [link]") for the organiser to post in the group themselves. Free, and it comes from a friend.

**F12. The MVP is too wide to learn from.**
- Evidence: `14` lists about 20 areas and well over 100 features for a "fun MVP". Respia's own review named this as a cause of the stall (`respia-2020/B`, section 11, point 9).
- Fix: the cut list in question 6.

**F19. Only one of four plan shapes exists.**
- Evidence: every plan in `04` is "time fixed by the organiser, place open". Real plans are just as often "place fixed, when can you come?", "both fixed, are you in?" or "both open". The engine's `Plan` type and the API have no shape field. A fixed-place plan still runs pitch limits, quorum and the extension. "Both fixed" exists only as a party (`plans.kind = party`), with a different page and rules.
- Fix: four shapes on one plan type: pick a place, pick a time, pick both, just RSVP. See "Every possible outcome of the group loop" below.

**F20. A silent organiser freezes the plan.**
- Evidence: confirming the time, confirming a lock without quorum, tapping Book and accepting another time all wait for the organiser (`04`, steps 3, 7, 9; `07`, autonomy table). The engine hands the role over only when the organiser does it themselves or taps "can't make it" (`packages/huddle-engine/src/plan.ts`, `handOverOrganiser`, `organiserLeaves`). If they simply stop answering, nothing moves.
- Fix: when a prompt to the organiser goes unanswered (the wait is timer K9 in the build plan), ask one reachable member to **help** book. The organiser keeps the role.

**F21. The plan has no life after the decision.**
- Evidence: no flow in `04` or `11` for: a decision made in the WhatsApp chat and logged back, a friend who joins after the lock, cancelling a plan, moving it to another day, or repeating it next week. The status `cancelled` exists in the schema with no rule for who is told or what happens to the booking. Repeat plans are V1 (`crews.repeat_rule`).
- Fix: the scenario table below gives each of these a trigger, an action and a booking rule. All are small.

**F25. The winner can be a place with fewer votes than another, and nobody can say why in one line.**
- Evidence: the vote is half of each member's score; the member scores are 70% of the group score; taste, travel, budget comfort, quality and bookability fill the rest (`04`, scoring formula; `packages/huddle-engine/src/config.ts`, `group` weights). A place with 3 In can lose to a place with 2 In and a better taste match. The decided screen then says "Most liked" only when it happens to be true (`decide.ts`, `reasonsFor`).
- Friends will accept "most people said yes". They will not accept a formula.
- Fix: a counting rule people can check themselves. See "Fairness" below.

**F26. The app's guesses outweigh quiet friends, and its picks get the best seats.**
- Evidence: a member who has not voted is given a stand-in vote worth 0.8 of their taste match (`config.ts`, `silentVoteFactor`). With two real voters in a crew of six, four of the six "votes" are guesses. The concierge's picks arrive first, sit first in the list (new suggestions go to the end, `04` step 6) and may hold 3 slots. At the cutoff with no votes, a concierge pick wins.
- Fix: silence is not a vote. Taste is used to order the first shortlist, to choose the default when nobody votes, and to break ties. Concierge picks: 2 at most, never first by right, and they give up a slot when a person wants to add a place.

**F27. A friend who lost has no way to say so.**
- Evidence: after the lock the only buttons are "can't make it" and chat (`04`, step 8). The 10-minute re-vote exists only when a venue is full (`replan.ts`, `resolveQuickRevote`). A friend whose three suggestions all lost, or who passed on the winner, goes to WhatsApp to complain, and the plan is re-decided there.
- Fix: "Ask for another place". One private ask to the organiser, who decides. Spec below.

### Minor

**F13. Anonymous by default hides the thing that pulls people in.** Seeing "Achieng and Brian are in" is why the third friend opens the link (Partiful's growth is built on a visible guest list, [Sacra](https://sacra.com/research/partiful)). Keep budgets private. Show who is in, and show votes, by default. Decision 4 (`DECISIONS.md`) already admits that small plans are not really anonymous, so little is lost. Touches `04` step 5 and 6, `15` Q11.

**F14. The vote scale differs between docs.** `04` has four levels (Love, Yes, Fine, No). Decision 17 (`DECISIONS.md`) settled on three in the app (In, Maybe, Pass). `04` has not been updated. For a guest on a web page, two would do: In and Pass.

**F15. The time targets disagree.** `04` goal 1 says under 30 minutes. `13` says median under 3 hours. The default deadline is 3 hours. Pick one.

**F16. One wrong budget slider silently empties the shortlist.** The lowest private cap filters every place (`04`, hard filters). Nobody can see why the list is short. Also, most venues will have no confirmed diet data at launch, so most places carry a "not confirmed" flag and the flag stops meaning anything. Fix: tell the organiser "one budget is hiding 8 places" without the name, and show the diet flag only when a member has that need.

**F17. "Ask for anything" promises more than the targets.** The answer-rate target is 60% (`17`, metrics), with 10 live searches a month on the free plan. Four in ten asks failing will feel broken. Fix: in the app, say what it is good at ("places and events in Nairobi") and seed the Ask bar with examples that work.

**F18. The time-window step is a vote before the vote.** A slider, an overlap view and a 2-hour wait for the organiser (`04`, step 3) come before anyone sees a place. Fix: the organiser sets the time. Friends answer "In", "Out" or "In, but later". Nothing waits on it.

**F22. A split group has no path.** When half want one place and half another, the engine picks one by score. In real life the group splits or the plan dies. Fix: any member can tap "Start my own plan from this one". Later, the app can suggest it when it sees a clear split.

**F23. The weekly habit is parked in V1.** Recurring crews and plan templates wait for V1 (`14`, waits), yet the retention target is "crews with a plan in 2 of the last 4 weeks" (`13`). Fix: a one-tap "Repeat this plan" and the Thursday prompt at MVP. True auto-repeat can wait.

**F24. Two docs disagree on a smaller party.** `04` (edge cases) drafts a message to the venue whenever someone drops after booking. `07` (plan manager) drafts one only when the change is more than 2 people. Pick one. I suggest: always for a drop of 2 or more, or when the group falls under the venue's minimum; otherwise tell the venue on arrival.

**F28. "I can't" and "I'd rather not" are mixed up.** Pass is a soft no, yet a third of members passing blocks a place (`config.ts`, `vetoShare`). A private budget cap is a hard no that nobody sees (F16). There is no way to tap "I can't do this one" for a reason the profile does not hold. Fix: two different things. **Can't** removes a place. **Pass** only counts against it.

**F29. The list order and the live totals push people to the first and the leading place.** The order is fixed, with concierge picks first. Totals show before a person has voted (`04`, step 6). Fix: a different order for each person, and totals only after their own vote.

**F30. A late friend can be refused while the app's picks hold slots.** When the list is full, a new suggestion replaces the suggester's own oldest one; with none, it is refused (engine README, note 16). Fix: a person's suggestion replaces the lowest concierge pick that has no In votes.

**F31. Bookability is a quiet commercial edge.** It is 10% of the score and tie-break 4 (`04`). Venues that opted in to Plansy requests win close calls. That is defensible ("easier to book"), but only if it is said on the card, is never for sale, and comes after the votes. Fix: it moves into the last tie-break and the reason is shown.

**F32. My own earlier advice needs a correction.** F13 said to show all votes by name. Names on a Pass create pressure to say In. Better: **In by name, Pass and Can't as counts only.** In a small crew people can still work it out, and decision 4 already says so plainly.

## Question 1. Does the group loop make practical sense in real life?

**Partly. The first half works. The middle breaks.**

What works: one person starts a plan, gets three good options that fit the group, and drops one link in WhatsApp. That is useful on its own.

Where it breaks, in order:

| # | Dropout point | What really happens | How bad |
| --- | --- | --- | --- |
| 1 | The link in the group | Two of five friends tap it. The rest read the preview and reply in the chat: "I'm down", "anywhere but Westlands". | High |
| 2 | Name, phone number and a code | Half of those who tapped give up at the code, or on patchy data. | High |
| 3 | "Does 7:30 to 10 work?" plus private needs | Feels like a form. People skip to the places or leave. | Medium |
| 4 | Suggesting places | Almost nobody but the organiser suggests. The concierge picks win by default. | Low (fine) |
| 5 | Voting on 3 or more places | One or two friends vote. The loud friend says "let's just do Brew Bistro" in the group and the chat agrees. | High |
| 6 | The deadline | Quorum is not met. The plan extends, nudges, then asks the organiser anyway. Time lost. | Medium |
| 7 | The decision | The app says place A. The group chat has already said place B. The organiser follows the chat. | High |
| 8 | Booking | The venue has not opted in. The organiser taps the WhatsApp link and leaves the app. | High |
| 9 | The night | Six arrive, the table is for four. Or nobody tells the app they went. | Medium |

The honest picture: **the organiser decides, with one or two voices.** The app should make that fast and make it look fair, not fight it.

## Question 2. What keeps a booking alive when the loop breaks?

All of the founder's ideas are right. Ranked by value for effort:

1. **Organiser override ("Just pick").** Always on. The organiser can lock on any place at any time. The decided screen says "Wanjiru picked, 2 friends agreed". No cost to build.
2. **Default pick at cutoff.** Every plan has a leading place from the first minute (the top concierge pick or the organiser's own). At the cutoff it wins unless votes say otherwise. No extension. No quorum.
3. **Solo mode ("I'll pick, you RSVP").** A plan type with no vote. One place, one time, friends tap In or Out. This will be the most used type. It is also the couple and birthday flow.
4. **Vote without the app, and without the link.** The share message carries the shortlist as numbered text: "1 Kilimani Rooftop, 2 Mama Rocks, 3 Nyama Mama. Reply with a number or tap [link]". Friends answer in the group. The organiser taps "the group said 2". One tap on the link also votes, with no code.
5. **Hold a table, confirm later.** As soon as there is a leading place, the organiser taps once and the agent asks: "Can you hold a table for 6 on Friday at 8? We confirm by 5pm." If another place wins, the agent sends a polite release. One hold per plan. No venue sign-up is needed (GD-0a, GD-5); see GD-18 on how the first contact is made.
6. **Hold-then-confirm with money.** Not for the MVP. Plansy must not hold customer money (`14`, out of scope). Deposits go to the venue's own till in V1.

## Question 3. People decide, then leave to book themselves. How do we still capture it?

Accept that this is the main path at launch, and design for it.

1. **One-tap WhatsApp with a pre-written message.** "Hi, table for 6 on Fri 6 Dec at 8pm, name Wanjiru. Booked via Plansy, ref TNL-4F2K." Opens the organiser's own WhatsApp. Works for every venue with a number, opted in or not.
2. **One-tap call with a script on screen.** Already in the docs (`03`, F3). Add the reference to the script.
3. **Ask when they come back.** When the app or web page is next opened after the tap, show one sheet: "Did they say yes?" with Yes, No, Another time, Still waiting. If not answered, a push later (timer K12 in the build plan). The plan card keeps a "Booked? Tap to confirm" row until answered.
4. **Let them forward the venue's reply.** The organiser forwards the venue's "confirmed" message or a screenshot to the Plansy number. The same reader that handles forwarded posters (`17`) fills in the status.
5. **Log two kinds of booking.** "Venue confirmed" (agent route) and "Organiser confirmed" (self-reported). Show the label honestly on the plan card.
6. **Close the loop on the night.** The reminder at start time has one button: "We're here". Next morning, if nothing came in: "Did you go?" One tap. That is the "we went" check-in the north star needs.
7. **Attribution for venue billing.**
   - The reference in the message lets the venue see the source at once, even if it never claimed its page. Add "Claim your free page" under the first one a venue receives.
   - The light venue page lists every reference with its status.
   - Bill the KES 100 fee only on bookings the venue confirmed and the group checked in to. Never on self-reports.
   - Send each claimed venue a weekly WhatsApp line: "Plansy sent you 7 groups, 38 guests this week." This is the sales case for Pro, and it costs one message.

## Question 4. Is place selection good enough to be the reason to open the app?

**Not yet.** See F8. With review text off, no own reviews and no friends yet, a launch-day place page loses to Google Maps for reviews and to Instagram for vibe. The ranking formula is sound, but it ranks on data the app will not have for months.

It becomes clearly better when it answers the questions those apps cannot:

1. **Can I actually go there tonight, with my people?** "Takes groups of 8. Books by WhatsApp, usually replies in 10 minutes. Deposit for 10 or more. Walk-ins fine before 7." No other app in Nairobi has this. It needs ops calls to the top 300 venues, not agents.
2. **What will it cost each of us?** A real price per head in KES with drinks, not a "$$" band.
3. **Is it safe and easy?** Parking, guards, ride pick-up point, how loud, how late.
4. **Is it right for my group's needs?** Halal, vegetarian and Jain options confirmed by the venue, with the date.
5. **What is on there tonight?** The event, the DJ, the cover charge, the happy hour. This is today spread across Instagram stories. If the hub promise holds, "Tonight" is the reason to open the app on a Thursday with no group at all.
6. **One question with all the limits.** "Dinner for 6 on Friday, one halal, under 2,500 each, near Kilimani." Three answers, each bookable. This is the one query the big map apps answer badly here.
7. **Be the basket, not the source.** People will keep finding places on Instagram, TikTok and Maps. Add "Share to Plansy" on the phone's share sheet. Any link becomes a saved place, and a save becomes a suggestion. `04` step 5 already allows pasted links; promote it to the front door.
8. **Friends' signals without reviews.** Saves are easier than reviews. "3 of your crew saved this" and a shared "our list" per crew work from week one.
9. **Do not hide the exits.** Put "See on Google Maps" and "See their Instagram" on every place page. Users will check anyway. Keep "Book" and "Add to plan" on screen for when they come back.

Risk to name: the "95% of venues, fresh within 7 days" goal on about 45 human hours a week (`14`, H2) is a stretch. If it slips, depth on 300 venues beats thin data on 5,000.

## Question 5. Persona audit: a real Friday night

### (a) The organiser who always plans (Wanjiru)

- **Her Friday:** Wednesday evening she thinks about it. Thursday she asks the group. Friday at 2pm she is still chasing. She already has two places in mind from Instagram.
- **Would she use it?** Yes. She is the only persona with real pain, and the one to build for.
- **Convenient?** Only if it is faster than typing "Mama Rocks, 8pm, who's in?" in the group. Today's flow is slower: more steps, a deadline she cannot skip, a vote she cannot overrule.
- **Annoys her:** the app picks a place the group chat did not. Friends ask her "what is this link?" The table is for the wrong number. Having to wait for a lock before she can book.
- **Sticks?** Yes, if it saves her the calls and the chasing. Trigger: a Thursday message, "Same crew this Friday? Here are 3 new ideas." One tap repeats last week's plan.
- **Good:** shortlist that fits the group, booking hand-off, plan card, private budgets.
- **Bad:** no override, no solo mode, anonymous votes.

### (b) The friend who just wants to be told where to show up (Brian)

- **His Friday:** sees a link at 3pm between meetings. Reads the preview. Replies "I'm in" in the chat. Opens the link at 6pm, if at all, to find the address.
- **Would he use it?** He will tap once. He will not enter a code, set a budget or vote on three places.
- **Convenient?** Only if the link opens straight to the answer: where, when, who is in, directions, one "I'm in" button.
- **Annoys him:** any form. Messages from a business number. An install prompt.
- **Sticks?** He never becomes a weekly user, and that is fine. His job is to tap "I'm in" and one day to be the organiser. The target of 25% of web guests installing (`13`) is high for this person.
- **Good:** the plan card, offline address, "running late".
- **Bad:** everything before the plan card.

### (c) A couple, or two people

- **Their Friday:** 6:30pm, "where do you want to go?", "I don't mind". They scroll Instagram and end up at one of their usual three places.
- **Would they use it?** For finding, yes. For the group loop, no. A deadline, anonymity and suggestion limits mean nothing for two.
- **Convenient?** With a two-person mode: both swipe ten cards, the first match wins, book it. Under two minutes.
- **Annoys them:** being pushed through "create a plan, invite". Places that turn out to be full.
- **Sticks?** This is the most frequent persona, weekly or more. Triggers: "Right Now" at 6pm, and "something new this weekend". Right Now only works if "open and has space" is true, which needs live venue data the MVP does not have. Without it, call it "Open now near you" and do not promise space.
- **Good:** Surprise me, new ideas, price per head.
- **Bad:** treated as an afterthought in the docs.

### (d) Office team lunch or a birthday

- **Their Friday:** HR lead, Tuesday 11am, needs lunch for 18 on Friday near Upper Hill, with a quote and an invoice. Or a friend planning a birthday dinner for 14, collecting KES 1,000 each.
- **Would they use it?** They would love the result. They will not vote on anything. This is "I pick, you RSVP, tell me your diet" by nature.
- **Convenient?** Only if a person replies in office hours with three quotes. The MVP desk is open on weekend evenings (F10).
- **Annoys them:** no invoice, no deposit path, no chip-in, no way to hide the birthday person. All are after the MVP.
- **Sticks?** Rare but high value: a few times a year, big spend, 15 to 30 new people see Plansy at once. The best invite engine in the product.
- **Good:** the RSVP list with diets is already valuable on its own. Venues want these bookings most.
- **Bad:** the MVP serves them by hand or not at all. Say so, or staff the desk.

### (e) A venue manager

- **Her Friday:** 5pm to 9pm is chaos. WhatsApp has 40 unread messages. Bookings are in a paper book. Two big tables did not show last week.
- **Would she use it?** She will reply YES to a clear message about a group of six. She will not log in to a page on a Friday. She will claim the listing on a quiet Tuesday if someone visits or calls.
- **Convenient?** The message is. A message from an AI number she does not know is not; some will ignore it. The first few should be followed by a human call.
- **Annoys her:** asks that never confirm. Groups that arrive bigger or smaller than booked. A fee for guests she cannot trace to Plansy. Bad old reviews she cannot answer.
- **Sticks?** If Plansy sends real groups, yes, without her doing anything. Trigger: the weekly "we sent you 38 guests" message. Deposits for big groups (V1) are what she will pay for. One Nairobi restaurant already asks groups above 9 for a consumable payment to confirm ([Bamba on Eat App](https://eatapp.co/reserve/bamba)), so the habit exists.
- **Good:** clean structured requests, free claim, deposits later.
- **Bad:** no attribution today (F9). Early asks that get released could annoy her; cap them. I found no public Nairobi no-show figures, so the size of that pain is unproven. Ask the first 20 venues.

## Question 6. Features to add and features to cut

### Add (ranked by value for effort)

| # | Feature | Value | Effort |
| --- | --- | --- | --- |
| 1 | Organiser "Just pick" at any step | Very high | Very low |
| 2 | Default pick that wins at cutoff, no quorum | Very high | Low |
| 3 | Solo mode: "I pick, you RSVP" | Very high | Low |
| 4 | "Did you book?" loop with a reference code in every venue message | Very high | Low |
| 5 | One-tap "I'm in" and vote on the link, no code | High | Low |
| 6 | Numbered shortlist in the WhatsApp message, and "record the group's answer" | High | Low |
| 7 | Organiser sets the head count; add friends by name | High | Very low |
| 8 | "Nudge the group" message the organiser posts | High | Very low |
| 9 | Thursday "same crew this Friday?" one-tap repeat | High | Low |
| 10 | "We're here" and "Did you go?" check-in | High | Low |
| 11 | Share to Plansy from Instagram, TikTok and Maps | High | Medium |
| 12 | "Our list": a shared saved list per crew | Medium | Low |
| 13 | Two-person match mode | Medium | Low |
| 14 | Weekly "guests we sent you" message to venues | Medium | Low |
| 15 | Ask the venue early, confirm later | High | Medium (needs venue consent) |
| 16 | Bookability facts on the top 300 venues (group size, reply time, deposit, price per head) | Very high | Medium (ops work, not code) |

### Cut from the MVP

Some of these reverse founder decisions of 29 Nov (`15`, D-B and Q5). They are his to make; this is the case for cutting.

| Cut or defer | Why |
| --- | --- |
| Quorum, the 30-minute extension, the quick re-vote | Replaced by the default pick and the organiser's tap. |
| Anonymous suggestions and votes by default | Hides social proof (F13). Keep budgets private. |
| Four-level votes, the Love vote, per-size suggestion limits, the pool cap rule | Too much for a web guest. Yes or No, up to 6 places. |
| The time slider with overlap and the 2-hour wait | Organiser sets the time (F18). |
| Private "not tonight" items | Rarely set. Diet and budget cover it. |
| Private party page, age gate, hidden address | A separate product. Solo mode covers the birthday dinner. |
| Business feed and partner hotels at launch | A second audience before the first is proven. |
| Home-safe check and trusted contact | Real duty of care if it fails. Keep the ride link only. |
| Multi-criteria reviews, comment rules, reactions, 12 collections, creators' lists | No reviews exist yet. Start with one tap and a voice note. |
| Finder on the WhatsApp number | Keep the number for plan messages and forwarded replies only. |
| Bill split calculator | Low value without M-Pesa requests. Wait for V1. |
| Taste models and warehouse beyond a plain event log | Nothing to learn from until there is use. |

Keep: the hub for food, drinks, nightlife and events; the Ask bar; the plan link; hard diet and budget filters; the scoring core (it is a good way to rank the shortlist even with zero votes); the booking routes; the plan card; the light venue page as already built (no new venue-side work in the pilot, GD-0).

## "Keep the booking alive": the fallback ladder

**History.** The ladder is specified in section 2.1 of the build plan.

The rule: **a plan always has a current answer, and the organiser can always book it.** Votes only change the answer. They never block it.

| Rung | Failure | What happens |
| --- | --- | --- |
| 0 | (start) | The plan is created with a leading place already set: the organiser's own pick or the top concierge pick. The organiser sets the time and the head count. |
| 1 | Friends do not open the link | The share message already holds the top 3 as numbered text. Friends answer in the group. The organiser taps "the group said 2", or adds friends by name. |
| 2 | Friends open but will not sign in | One tap on the link says "I'm in" and votes Yes or No with a first name only. The phone number is asked for later, only for reminders. |
| 3 | Few or no votes by the cutoff | No extension. The leading place wins. The organiser sees "Lock on Kilimani Rooftop? Yes / Pick another". With no answer in 15 minutes the plan locks on the leader and tells everyone. Locking never sends a booking on its own. |
| 4 | The lock comes too late for a table | From the moment there is a leader, the organiser can tap "Ask them to hold a table". The agent asks the venue and says when the group will confirm. If that place wins, the agent confirms with no new tap. If another place wins, or the plan is moved or cancelled, the agent releases the hold at once. One hold per plan. |
| 5 | The agent cannot reach the venue (no number it may message, no reply after one chase, desk closed) | One-tap WhatsApp from the organiser's own phone, pre-written with the reference. Or one-tap call with a script. On return: "Did they say yes?" One push at 45 minutes if unanswered. |
| 6 | The venue says no or full | The runner-up is offered at once with the same one-tap routes. The organiser taps. No re-vote. |
| 7 | Nothing booked 2 hours before | "These 3 take walk-ins for 6 tonight." The organiser picks one. The plan card updates and the group is told. |
| 8 | The night happens outside the app | The start-time reminder has "We're here". Next morning: "Did you go?" One tap. The night is counted, the review prompt follows, and the venue's weekly count goes up. |

Build size: rungs 0 to 3 are rule changes in the decision engine (simpler than today's rules). Rungs 5, 6 and 8 are two sheets, one push and the booking code that already exists. Rung 4 needs the hold templates and the standing approval (build plan, 2.3 and 2.4); no venue claim is involved. Rung 7 uses the walk-in data already in scope. The full spec is in `plan/12-group-loop-build-out.md`.

## Every possible outcome of the group loop

**History.** The one scenario table is now section 4 of the build plan (45 rows). The rows below are kept as the reasoning; the lines the second audit found out of date have been corrected, but for any rule or number use the plan.

The founder asked for every scenario, not only the happy path. This section maps them. It is the base for the state machine in `plan/12-group-loop-build-out.md`.

Checked against: `docs/product/04-group-decision.md` ("04"), `docs/product/11-screens-and-flows.md` ("11"), `briefs/B03-huddle-engine.md` ("B03") and the code in `packages/huddle-engine` ("engine").

Marks: **OK** = handled. **Badly** = handled, but the booking can stall or the flow fights real behaviour. **Missed** = no rule or code.

### Part 1. What is fixed when the plan starts

| Shape | Example | What friends are asked | Today | What it should be |
| --- | --- | --- | --- | --- |
| A. Time fixed, place open | "Dinner Friday 8pm. Where?" | In or out, then vote on places | **OK.** This is the only shape `04`, `11`, B03 and the engine know. | Keep. Start with a leading place already set. |
| B. Place fixed, time open | "Mama Rocks this weekend. When?" | In or out, then pick from 2 or 3 times the organiser offers | **Missed.** The time step exists (`04`, step 3; engine `time.ts`) but always runs before a place vote, with pitch limits and quorum still on. Picking across days (date finder) is V1. | The place is locked from the start. Friends tap the times that work. The time with most people wins at the cutoff. The venue can be asked early for the leading time. |
| C. Both open | "Let's do something Saturday." | Time first, then places | **Badly.** Two rounds in a row: up to 2 hours for the time, then the place vote. | One round. The organiser offers up to 3 times and the shortlist together. Each friend taps a time and a place. No waiting between the two. |
| D. Both fixed | "Brew Bistro, Friday 8pm. Who's in?" | In or out. Nothing else. | **Missed** for plans. It exists only as a party (`plans.kind = party`), on a different page. | A plan with no vote. This is solo mode and will be the most used shape. Booking can go out at once. |
| E. Budget or area fixed | "Westlands, about 2,500 each." | Same as A or C, inside the limits | **Badly.** Area is a plan setting (`11`, screen 21). Budget is private per member only; the organiser cannot state a shared one. The lowest private cap filters in silence (F16). | The organiser can set a shared budget line and an area. Both show on the plan. Private caps stay private and still apply. |

### Part 2. Every outcome

"Told" means push in the app, and a WhatsApp message only for people who opted in. Push limits follow decision 11 (`DECISIONS.md`).

| # | Outcome | Trigger | What the app does | Who is told | What keeps the booking alive | Today |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Everyone agrees fast | More than half the head count says In on the leader, with no Pass | Shows the organiser "Lock on Kilimani Rooftop now?" One tap locks and opens the booking sheet. | Organiser first. Everyone at the lock. | The lock is early, so there is time to book. | **Badly.** The engine locks early only when everyone has voted on every place (`lock.ts`, `all_voted`), or the organiser taps with quorum. A clear early winner still waits. |
| 2 | Time accepted, new places added | A friend adds a place while voting is open | The place joins the end of the list. Votes already cast stay. Voters see "1 new place". New places close 30 minutes before the cutoff, unless the organiser lets one in. | The members who already voted, once, in one grouped message. | The leader stays the leader until votes change it. Nothing resets. | **OK**, mostly. Voting in parallel is in `04` step 6 and the engine. Missed: the late-pitch cut-off and the "1 new place" notice. |
| 3 | Someone proposes another time | A friend taps "another time" | Shape A: the answer is saved as "In, but later"; the organiser sees the overlap and can move the time in one tap. Shapes B and C: it is just a vote for another slot. | Organiser. Everyone, if the time moves. | The plan does not wait. If a venue was already asked, the organiser gets a drafted change message. | **Badly.** `04` step 3 and `time.ts` find the overlap and auto-confirm after 2 hours, but the step sits before the place vote (F18). |
| 4 | Tie | Top two within the tie margin at the cutoff | Tie-break rules, then a coin flip. The organiser can tap "pick the other". | Everyone, with the reason. | A winner always exists. | **OK** (`04` tie-breaks; engine `decide.ts`). |
| 5 | Nobody votes | Cutoff with zero votes | The leading place (organiser's pick or top concierge pick) wins. The organiser sees "Lock on X? Yes / Pick another". After 15 minutes with no answer it locks anyway. | Organiser, then everyone. | The default pick. No extension. | **Badly.** The engine extends 30 minutes, then returns `lock_needs_confirm` and waits for the organiser with no end. |
| 6 | Only the creator votes | Cutoff; one voter, who is the organiser | The organiser's choice is the decision. Shown honestly: "Wanjiru picked". | Everyone. | The organiser can book at once. | **Badly.** Quorum needs 2 voters when 2 or more are in (engine README, note 4). The plan extends and then waits. |
| 7 | Split group | Two places (or two times) each have a third or more of the In votes, and the backers of one voted Pass on the other. Or a member taps "Start my own plan". | MVP: the member's tap makes a second plan with the same day, their place and a share link. People choose one. Later: the app suggests the split to the organiser. | The organiser of the first plan. Members who backed the second place get the new link. | Each plan has its own leader, head count and booking. The first plan carries on with a smaller head count. | **Missed** in all four sources. |
| 8 | Late joiner after the decision | Someone opens the link after the lock | They land on the plan card, not the vote. One tap: "I'm in". The head count goes up by one. The vote does not reopen. | Organiser. | If a table is booked: the organiser gets "Tell the venue 7, not 6?" with the message drafted. | **Missed.** The engine lets people join and notes the pitch limit (README, note 15). Nothing covers a join after the lock. |
| 9 | Someone drops after booking | "Can't make it" after the venue confirmed | The head count goes down. The rule in F24 decides whether a message to the venue is drafted. If a deposit was paid, the venue's refund rule is shown. If the head count falls under 2, the organiser is asked: cancel or keep? | Organiser. The venue, after the organiser's tap. | The booking stays. Only its size changes. | **Badly.** `04` and `07` disagree (F24). The engine drops the member's votes; the booking side is not built. |
| 10 | Venue full or says no after the vote | The venue declines, or 45 minutes pass with no reply | Offers another time at the same place if the venue gave one. Otherwise the next best place, with one tap to ask it. If nothing is bookable: walk-in places. | Organiser at once (quiet hours apply, decision 13). Everyone when the place changes. | The runner-up is always offered. No re-vote. | **OK**, with drag. `04` step 10 and `replan.ts` do this, but the runner-up must score 85% of the winner, and a 10-minute re-vote sits in the path. |
| 11 | The creator goes silent | A prompt to the organiser goes unanswered (timer K9 in the build plan; never before the cutoff) | Asks one reachable member to help book; the organiser keeps the role. Original wording: offers the role to the member who has done the most: "Wanjiru is quiet. Take over and book?" The first to accept is the organiser. | The members who are in. The first organiser, who can take it back. | Someone can always lock and book. | **Missed** (F20). Handover exists only by the organiser's own act. |
| 12 | Decided outside the app | The organiser taps "We decided in the chat" | They pick the place (from the list, by search or by pasting a link) and the time. The plan locks with the label "decided in the group". Votes are kept for the record but do not count. | Everyone gets the plan card. | The booking sheet opens straight away. | **Missed** in all four sources. |
| 13 | Plan cancelled | The organiser taps Cancel, or everyone is out | The status becomes cancelled. The cancel tap is the approval: the agent tells the venue within 5 minutes (a hold is released, a table is cancelled) and logs the time. | Everyone. The venue. | Nothing to keep alive. The aim is a clean release, so the venue trusts the next request. | **Missed** as a flow. The status exists in the schema. `07` lists "cancel a booking" as the organiser's tap. No rule joins them. |
| 14 | Plan moved to another day | The organiser taps "Move to another day" | Same plan, new date. Members stay. Everyone is asked In or Out again. The shortlist stays; places closed on the new day drop out. Votes stay. | Everyone. | If booked: a change request to the venue is drafted. If the venue says no, outcome 10 applies. | **Missed.** Today it needs a new plan and a new link. |
| 15 | Recurring plan | A crew has gone out with a plan before | MVP: "Repeat this plan" on any past plan, and a Thursday prompt to the organiser: "Same crew this Friday?" One tap makes the new plan with new picks. V1: a crew can set "every Friday" and the plan starts itself. | Organiser on Thursday. The crew when the plan is made. | Last time's winner is not the default (variety), but it is one tap away. | **Missed** at MVP (F23). `crews.repeat_rule` is marked V1. |
| 16 | Friends answer only in WhatsApp | Replies in the group chat, no taps on the link | The organiser adds them by name ("Brian, in") and sets the head count. They can record the group's choice (outcome 12). | Nobody extra. | The head count is right and the organiser can book. | **Missed** (F5). Members must be signed-in users (`plan_members`). |
| 17 | Friends open the link but will not sign in | The guest page asks for a phone number and a code | One tap says "I'm in" with a first name. Voting works at once. The phone number is asked for only for reminders. | Organiser sees who is in. | More people counted before the cutoff. | **Badly.** The built guest page needs name, phone and a 6-digit code before anything (`apps/web/app/(guest)`, W1 and W2). |
| 18 | Everyone passes on everything | Every place is vetoed | The concierge offers 3 new places. The organiser can also just pick. | Organiser, then everyone. | The organiser's pick. | **OK** in the engine (`all_vetoed`). The "just pick" part is missed. |
| 19 | Nothing passes the hard limits | Diet, budget and time leave no place | Says which shared setting to loosen, without naming anyone. | Organiser. | The organiser changes area, time or the shared budget. | **OK** (`04`, edge cases). |
| 20 | Too few people | Fewer than 2 are in at the cutoff | Asks the organiser: go anyway, move the day, or cancel. | Organiser. | Their choice. A table for one or two is still a booking. | **Missed.** |
| 21 | The venue never confirms and the time arrives | 2 hours before, with no confirmed booking | Shows walk-in places that take the head count. "We're going anyway" keeps the plan card live. | Organiser, then everyone. | The night still happens and is still counted. | **OK** in the build plan (`plan/03`, section 8, hard stop) and `replan.ts` (walk-in). |
| 22 | The night happens, the app is not told | The start time passes | The reminder has "We're here". Next morning at 10:00: "Did you go?" | Members who are in. | The night is counted and the review prompt follows. | **Missed** as a flow. The `visits` table can already store it. |
| 23 | A friend asks for another place after the decision | A member who passed on the winner, or whose suggestions all lost, taps "Ask for another place" | The ask goes to the organiser only, with a reason and at most one proposed place. The organiser chooses: keep, swap to the runner-up or the proposed place, a 20-minute re-pick between at most 3 places, or pick another. No answer in 30 minutes: the decision stays. | The organiser. The asker gets the answer. The group is told only if the place changes or a re-pick starts. | A confirmed table is kept until the new place confirms. An unanswered request is withdrawn first. Not offered once a deposit is paid or after the re-pick deadline (K16 in the build plan). | **Missed** (F27). |
| 24 | The organiser picks against the vote | "Just pick" on a place that is not leading | Asks first: "The group is leaning to X (3 In). Pick Y anyway?" The decided screen says: "Wanjiru picked Y. The vote had X ahead, 3 to 2." | Everyone. | The organiser can book at once. Members who voted for X may send a re-pick ask. | **Missed.** Today the organiser cannot override at all. |
| 25 | A late joiner's hard limit rules out the leader or the winner | Someone joins whose diet, allergy or faith limit the place fails | Before the lock: the place drops out, the next one leads, and the organiser is told (no name). After the lock: the joiner is told privately and can send a re-pick ask, which does not count against their one ask. | Organiser. The joiner, privately. | Before the lock nothing is booked. After it, outcome 23 applies. | **Badly.** The engine re-filters when asked to decide again, but nothing re-checks after the lock. |
| 26 | One person's limits hide most of the list | A budget cap or a tapped "Can't" removes more than half the places | Allergy, diet and faith are always honoured. For budget and distance the person is asked privately: "Your budget hides 5 of 8 places. Raise it for this plan?" The organiser sees "One limit is hiding 5 places", with no name. | That person. The organiser. | The list is never empty without the organiser knowing why. | **Badly** (F16, F28). |
| 27 | The list is full when a friend wants to add a place | A suggestion arrives with 6 places in the list | It replaces the lowest concierge pick with no In votes. If there is none, it replaces the suggester's own oldest. Otherwise the organiser is asked to swap one out. | The suggester. | Not a booking matter. | **Badly** (F30). |
| 28 | The agent cannot reach the venue | No reply 45 minutes after one chase, a failed send, the desk closed, or no number the agent may message | The organiser is offered "Message them yourself" and "Call them" with one tap each, and the next place. In desk hours the desk calls first. | Organiser, one push. | The organiser's own message or call; then the runner-up. | **OK** in the build plan (`plan/03`, section 8, `no_reply`), once built. The bookings module is empty today. |
| 29 | A held table is no longer wanted | The plan locks on another place, is cancelled, is moved, or the "confirm by" time passes | The agent releases the hold within 5 minutes and logs it. The plan card shows "Mama Rocks was told at 4:12pm". | The venue. The organiser sees it in the app; no push. | The venue's goodwill, so the next hold is accepted. | **Missed.** Holds do not exist in `04`, `11`, B03 or the engine; `plan/03` has no hold or release state. |

### Part 3. Coverage by source

| Source | Handles well | Handles badly | Misses |
| --- | --- | --- | --- |
| `04-group-decision.md` | Shape A, parallel suggest and vote, ties, re-plan, hard limits, "can't make it" at any time | No votes, one voter, time counter-proposals (a step before the vote), a smaller party after booking | Shapes B and D, organiser override, default pick, split, late joiner after the lock, silent organiser, outside decision, cancel, move day, repeat, friends added by name |
| `11-screens-and-flows.md` | Screens for shape A (21 to 32) and the guest page (W1 to W4) | The guest path (code before anything) | Screens for every missed outcome above; the question after a self-sent booking; "We're here" |
| `briefs/B03-huddle-engine.md` | Asked for edge cases: one member, everyone passes, ties, late joiner, deadline with no votes | "Minimum turnout rule" and "auto-lock" were specified as blockers, not as fallbacks | Shapes, override, default pick, split, outside decision, move day |
| `packages/huddle-engine` | Scoring, hard limits, ties, veto, re-plan, join, drop, rejoin, handover by the organiser, a floor on short-notice deadlines | `lockStatus` (quorum, one extension, then waits for the organiser), `lockEarly` (needs quorum), the 10-minute re-vote | A plan shape, a head count that is not the member count, a default winner, a lock by organiser pick or outside decision, a silent-organiser rule, split detection, moving the date |

The good news: the engine's scoring core does not need to change. The gaps are almost all in the lock rules and in the plan's life after the decision. Those are small, and most make the code simpler.

## Re-pick, the suggest-and-vote audit, and fairness

Added after the founder's follow-up. The spec is in `plan/12-group-loop-build-out.md`, sections 1.5, 1.8 and 1.9.

### What "fair" means here, in plain words

1. **Nobody is sent somewhere they can't go.** Allergy, diet, faith, age, a budget they cannot stretch, a trip they cannot make.
2. **Every person counts the same.** The organiser's vote is one vote. The app has no vote.
3. **The place most people are happy with wins,** and among those, the one fewest people dislike.
4. **Nobody is quietly ignored.** If you lost, you can say so once and get an answer.
5. **Everyone can see why it won,** in one line they could check by counting.
6. Later: **nobody loses every week** (fairness memory, V1).

### The rule: "most In, no can'ts"

1. **Remove what someone can't do.** A place is out if it breaks anyone's allergy, diet, faith or age limit, is over a budget cap, is closed, or cannot take the head count. Each person may also tap **Can't** on one place per plan, with a private reason. Unknown diet data stays in, flagged (decision 10).
2. **Count the In votes.** Most In wins. Maybe counts as "fine by me": not In, not Pass. Silence counts as nothing.
3. **Tie? Fewest Pass.**
4. **Still tied? The shorter trip for the person travelling furthest.**
5. **Still tied? The better fit score** (taste, quality, ease of booking: today's formula, used here only).
6. **Still tied? The organiser picks.** If they do not, a coin flip, and the screen says so.
7. **Nobody voted?** The best fit score chooses, the organiser is asked to confirm, and the screen says nobody voted.

One guard: a place that more than half the voters passed on cannot win while any other place is still in.

### The "why this won" line, shown to everyone

| Case | Line |
| --- | --- |
| Clear win | "Mama Rocks won. 4 of 5 said In, nobody passed." |
| Tie on In | "3 In each. Mama Rocks won because fewer people passed." |
| Tie on Pass | "A tie. Mama Rocks is the shorter trip for whoever travels furthest." |
| Tie on fit | "A tie. Mama Rocks fits the group's taste a little better and is easier to book." |
| Nobody voted | "Nobody voted, so this is Plansy's best fit for the group. Wanjiru confirmed it." |
| Organiser's pick, with the vote | "Wanjiru picked this. It was also leading, 3 In." |
| Organiser's pick, against the vote | "Wanjiru picked this. The vote had Nyama Mama ahead, 3 to 2." |
| Decided in the chat | "Decided in the group chat." |
| After a re-pick | "Changed after a request. Quick re-pick: Mama Rocks 4, Nyama Mama 2." |

### How today's engine and `04` compare

| Topic | Today (`04`, `packages/huddle-engine`) | Against the rule | Change |
| --- | --- | --- | --- |
| How the winner is chosen | One weighted score. Votes are about a third of it. | Fails points 3 and 5: fewer In can win (F25). | Counting first. The score becomes the first shortlist order, the zero-vote default and tie-break 5. The formula itself stays. |
| Silent members | Given a stand-in vote from their taste profile | Fails point 2: the app votes for them (F26). | Silence is nothing. Their hard limits still protect them. |
| Hard limits | Allergy, diet, faith, age, budget cap, hours, group size | Passes point 1. | Keep. Add the personal Can't. Tell people when a limit hides most of the list (outcome 26). |
| Group veto | More than a third Pass: cannot win. 0.15 off per extra Pass. | Too strong for a soft no; two friends can sink a place four want (F28). | "Fewest Pass" as the tie-break, plus the more-than-half guard. |
| Least-happy-member weight | 25% of the score | A good idea that cannot be explained. | Its job is done by Can't, fewest Pass and the furthest-trip tie-break. |
| Travel fairness | 10% of the score, plus reach inside each member's score | Fine, but hidden. | Becomes tie-break 4, named in the line. |
| Bookability | 10% of the score and tie-break 4 | A commercial edge before the votes (F31). | Inside the fit score only (tie-break 5), and named when it decides. |
| Ties | Six steps ending in a coin flip; the organiser can pick the other | Passes. | Shorter list, same end. |
| Organiser | No extra weight; no override | Passes point 2, but freezes plans (F2). | One vote, plus "Just pick", always shown with the vote next to it. |
| Concierge picks | Up to 3, listed first, win when nobody votes | Fails point 2 in practice (F26). | 2 at most, mixed into the order, give way to people's picks, labelled when they win by default. |
| Display | Fixed order; totals visible before voting | Bandwagon (F29). | Order differs per person; totals after your own vote. |
| Names | Anonymous by default | Hides who is in (F13). | In by name; Pass and Can't as counts (F32). |
| After the decision | Nothing | Fails point 4 (F27). | "Ask for another place". |

### Audit of the suggest-and-vote workflow

| Question | Verdict | Rule to use |
| --- | --- | --- |
| Who can suggest? | Members only today. Guests on the link cannot once sign-in is light. | Members: 2 each. Light guests: 1. Named guests: none. The organiser has the same 2. |
| How many places? | 12 is too many to vote on with a thumb. | 6 in the list. |
| When do suggestions close? | Never, today. A place added at the last minute has no votes and can still win on score. | 30 minutes before the cutoff. The organiser can let one in. Under the counting rule a late place with no In cannot beat one with votes. |
| Do late suggestions reset votes? | No, and that is right. | Keep. One grouped notice to people who already voted. |
| Does the app get unfair weight? | Yes: first position, 3 slots, stand-in votes, the zero-vote default (F26). | 2 picks, shuffled order, no stand-in votes, honest label. |
| Does the organiser get unfair weight? | Not in the vote. Their leading pick does anchor the group. | Label it "Wanjiru's pick". It leads only until the first vote; after that the count leads. An override is always shown with the vote. |
| Ties | Handled. | The shorter list above. A tie in a re-pick keeps the place already chosen. |
| First-item bias | Present (F29). | Shuffle per person. In the WhatsApp share text the order is fixed; say "in no order". |
| Votes by name | Pressure on Pass if named (F32). | In by name, Pass and Can't as counts. |
| Hard "can't" against soft "rather not" | Mixed (F28). | Can't removes. Pass counts against. One personal Can't per plan. |
| One person blocking everyone | Possible and silent through the budget cap (F16). | Outcome 26: ask them privately, tell the organiser there is a blocker without a name. Health and faith limits are never questioned. |
| The quiet friend | Today the app votes for them. | Their limits protect them without a tap. One tap on "Maybe to all" says "I'm easy". Silence is never turned into a vote. The re-pick ask is their voice afterwards. |
| People who join late | Can vote until the lock. Their limits can knock out the leader. | Outcome 25. After the lock they see the plan card, and get a free re-pick ask only if the winner breaks one of their hard limits. |

### Re-pick after a loss: "Ask for another place"

**History.** Specified in sections 1.8 and 2.5 of the build plan.

| Part | Rule |
| --- | --- |
| Who can ask | A member or light guest who is in, and who either passed on the winner, or suggested places and none won, or voted for the leader the organiser overrode, or joined late with a hard limit the winner breaks. Not the organiser; they can just change it. |
| Before the lock | Not needed. Pass, tap Can't, or add a place. |
| After the lock, before booking | Allowed. |
| While a booking is waiting on the venue | Allowed. The organiser sees the booking status next to the ask. |
| After the venue confirmed | Allowed until the re-pick deadline (K16 in the build plan). The organiser sees the cost first: "This means cancelling a confirmed table at Mama Rocks." |
| After a deposit is paid, or after the re-pick deadline (K16) | Not offered. The friend sees "The table is set. Can't make it?" |
| Limits | One ask per person per plan. Two asks per plan in total. Asks that arrive within 15 minutes of each other show as one. The organiser can turn asks off for a plan. No cooldown is needed. |
| What the asker sends | One tap, a reason chip (too far, too pricey, was there recently, food doesn't work for me, other), and at most one place they would prefer. |
| Who sees it | Only the organiser. The group is not told that someone asked. |
| Organiser's choices | **Keep.** **Swap** to the runner-up or the proposed place (the sheet shows how the group voted on it). **Quick re-pick.** **Pick another.** |
| Quick re-pick | At most 3 places: the current one, the runner-up, the proposed one. In or Pass only. 20 minutes. One push to people who are in. No new suggestions. Most In wins; a tie keeps the current place. Once per plan. |
| No answer | The ask lapses (K17 in the build plan) and the decision stays. The asker is told. |
| What the others see | Nothing, unless the place changes ("Changed to Nyama Mama after a request") or a re-pick starts. Never who asked. |
| Why it cannot restart the loop or spam | Two asks per plan, one re-pick per plan, three places, twenty minutes, one push. |
| A booking already made | **Confirmed:** kept until the new place confirms; then the agent cancels the old table; the swap sheet showed that message and the swap tap approved it (build plan, 2.5). On the self route the organiser gets the text to send. If the new place says no, the group stays put and is told. **Sent, not yet answered:** withdrawn first, with a polite message, because it is not a table yet. **Early ask held:** released automatically once the new place is locked. **Deposit paid:** no re-pick. |
| Where it sits in the fallback ladder | A side step at rungs 3 to 5. It never moves the plan down a rung: a table in hand is not given up for a table hoped for. |

## The whole workflow, step by step: how to make each step better

Added after the founder's follow-up. MVP items are folded into the workstreams in `plan/12-group-loop-build-out.md`, section 5.1.

### Step-by-step audit

| Step | Friction today | Cut | Add | Faster, more fun, stickier |
| --- | --- | --- | --- | --- |
| 1. Start a plan | Six fields before sharing: occasion, day, time slider, who, area, deadline (`11`, screen 21). Thirteen occasions to choose from. | The deadline field (use the default). The occasion list down to 5. | **Same as last time**: the last plan with this crew fills day, time, area and budget. Three presets: Dinner, Drinks, "I've picked, who's in?". One line up front saying what happens if nobody votes. | Start from a place ("Plan this") or from an Ask answer. Occasion templates with their own defaults (birthday, team lunch): V1. |
| 2. Invite | Friends see a bare link. They must sign in before they see anything. Contacts need a permission. | Contact matching at MVP (the WhatsApp share is enough). The keycode. | A rich link preview: the place photo, "Fri 8pm · Wanjiru + 2 in · vote closes 5pm". The numbered shortlist in the message text. | A preview of who is coming is the pull. A crew remembered from last time: one tap re-invites. |
| 3. Suggest | Almost nobody but the organiser suggests. Search inside a plan is slow on a phone. | The per-size limit table. The 12-place pool. | Paste a link from Instagram or Maps. "From our last plans": places this crew liked or passed on. An auto-shortlist of 3 balanced on distance and budget, each with a "why we suggested this" line. | "Our list" per crew (V1). Group memory: "You all liked Mama Rocks in October." (V1). |
| 4. Vote | Sign-in first. Three places to vote on before it counts. Totals shown early. Swipe and list both exist. | Quorum. The Love vote. Swipe mode on the guest page: with 6 places a list is faster. | One-tap In or Pass. "Maybe to all". A "your say counted" line after each vote. A live countdown to the cutoff. "Who's waiting on whom". | The swipe deck stays in the app for people who like it. A small moment when the leader changes ("Nyama Mama just took the lead"). |
| 5. Decide | Extension, then a wait for the organiser. No reason people can check. | The 30-minute extension. The 10-minute re-vote. The "deciding" animation if it adds delay. | The counting rule, "why this won", "why not X", "Just pick" shown at the right moments, "Ask for another place". | A decided card made to be shared into WhatsApp as an image: place, time, who is in, why it won. |
| 6. Book | Most venues are outside the agent route. No return path. The head count is the member count. | Nothing. | One-tap message or call with the code. "Did they say yes?". Ask the venue early. Booking status in plain words. | "Usually replies in 15 min" from real venue data. A "Booked" stamp on the shared card. |
| 7. Remind | Reminders come from a business number to people who tapped a link once. | WhatsApp reminders to anyone who did not opt in. The day-before push when the plan was made today. | One reminder with everything: place, time, map link, parking note, who is in. "Nudge the group" text for the organiser to post. | "Add to calendar" on the decided card. A leave-now time from traffic (V1). |
| 8. On the night | Home-safe check and bill split add buttons most groups will not use. Nobody tells the app they arrived. | The home-safe check and trusted contact at MVP (keep the ride link). | "We're here" on the reminder. "Running late" with one tap, told to the group. | The plan card works offline. One group photo added to the plan (V1). |
| 9. After: bill split | The calculator says who owes what but cannot ask for money. People already do this sum in WhatsApp. | The calculator at MVP. | A "split evenly" line the organiser can paste: "KES 14,400 / 6 = 2,400 each, to Wanjiru 07xx". M-Pesa requests in V1. | Paid ticks per person (V1). |
| 10. After: review | Sliders, criteria and tags for a product with no reviews yet. | Multi-criteria and long templates at MVP. | One question next morning: "Did you go?" then a thumb and an optional voice note. The review is tied to the booking code. | "Would the crew go back?" becomes the group memory (V1). |
| 11. After: repeat | Every plan starts from zero. Recurring crews are V1. | Nothing. | "Repeat this plan" and the Thursday prompt: "Same crew this Friday? 3 new ideas." | Crew streaks ("4 Fridays in a row"), a crew page with past nights, a year in review: V1 and later. |

### Trust and transparency touches, with the exact words

These are cheap, and they are what makes a group accept a result they did not choose.

| # | Touch | Where it shows | Example wording | Tag |
| --- | --- | --- | --- | --- |
| 1 | Why this won | Decided card, for everyone | "Mama Rocks won. 4 of 5 said In, nobody passed." | MVP |
| 2 | Who decided | Decided card | "Decided by the vote." / "Wanjiru picked this. The vote had Nyama Mama ahead, 3 to 2." / "Decided in the group chat." | MVP |
| 3 | Why we suggested this | Each concierge pick | "Under everyone's budget · 25 min at most for anyone · vegetarian mains confirmed." Later also: "3 of you liked places like this." | MVP (facts); V1 (taste line) |
| 4 | Why not X | Tap any place that lost or is hidden | "Nyama Mama: 2 In, 2 Pass." / "Over the group's budget." / "Doesn't work for someone in the group." / "Closed on Fridays after 10pm." | MVP |
| 5 | Who's waiting on whom | Plan home | Organiser: "Waiting on Brian and Achieng. Voting closes at 5:00pm." Member: "Waiting on you." Booking: "Waiting on Java House." | MVP |
| 6 | Your say counted | Right after a vote | "Got it. You're In for Mama Rocks. It's leading with 3 In. Voting closes at 5:00pm." | MVP |
| 7 | What happens if no one votes | Create screen and the guest page, up front | "Voting closes Fri 5:00pm. If nobody votes, Wanjiru's pick, Mama Rocks, goes ahead." | MVP |
| 8 | What changed | Plan card and one push | "Changed from Mama Rocks to Nyama Mama at 4:12pm. Wanjiru swapped after a request." / "Time moved from 8:00 to 8:30pm. Java House offered 8:30." | MVP |
| 9 | Booking status in plain words | Plan card | "Asked Java House at 6:02pm. Waiting for a reply. They usually answer in 15 min." / "Java House said yes at 6:14pm. Table for 6, 8:00pm, ref TNL-4F2K." / "Confirmed by Wanjiru, not yet by the venue." / "No table booked. This place takes walk-ins." | MVP |
| 10 | Nothing is sent without you | Booking sheet | "Nothing goes to Java House until you tap Send." | MVP |
| 11 | Head count, honestly | Booking sheet and plan card | "Booked for 6: 4 joined here, 2 added by Wanjiru." | MVP |
| 12 | Your limits are private | Private needs and Can't | "Only you see this. The group sees only that some places were hidden." | MVP |
| 13 | A limit is hiding places | Organiser's list; the person, privately | Organiser: "One limit is hiding 5 places." Person: "Your budget hides 5 of 8 places. Raise it for this plan?" | MVP |
| 14 | Fair for everyone | Under each place | "Longest trip 35 min, shortest 10. Under everyone's budget." V1: a small bar per person, no names. | MVP (line); V1 (view) |
| 15 | How fresh | Place card | "Hours checked 3 days ago by the venue." / "Not checked since August. Call before you go." | MVP |
| 16 | Why you got this message | Every WhatsApp message to a person | "You're getting this because you joined Wanjiru's Friday plan. Reply STOP to end." | MVP |
| 17 | The cost of a change | Re-pick and move-day sheets | "This means cancelling a confirmed table at Mama Rocks." | MVP |
| 18 | Your ask was heard | To the person who asked for another place | "Wanjiru is keeping Mama Rocks. Still in?" / "Wanjiru opened a quick re-pick. Vote in the next 20 min." | MVP |
| 19 | What happened, in order | Plan history, a list anyone in the plan can open | "2:04 Wanjiru started the plan · 3:10 Brian added Nyama Mama · 5:00 voting closed · 6:14 Java House said yes." | V1 |
| 20 | Fair over time | Decided card, when it applied | "Brian's picks lost the last two times, so the tie went his way tonight." | V1 |
| 21 | Paid placement never moved the result | Any deal or promoted place in a plan | "This is a deal from the venue. It did not change the ranking." | V1 (deals); V2 (promoted) |
| 22 | The venue's own words | Booking card, when a reply was unclear | "Java House wrote: 'we can do 8:45 inside'. Take it?" | MVP (in the booking agent spec already) |

### Additions ranked by value for effort

| Rank | Addition | Value | Effort | Tag |
| --- | --- | --- | --- | --- |
| 1 | The transparency lines 1, 2, 4 to 13 and 15 to 18 above | Very high | Low (words on data the plan already holds) | MVP |
| 2 | "What happens if no one votes", shown up front | High | Very low | MVP |
| 3 | Same as last time (defaults from the crew's last plan) | High | Low | MVP |
| 4 | Rich link preview with place, time and who is in | High | Low (the preview image route exists) | MVP |
| 5 | Decided card as a shareable image | High | Low | MVP |
| 6 | Live countdown to the cutoff | Medium | Very low | MVP |
| 7 | Three start presets, five occasions | Medium | Very low | MVP |
| 8 | "Why we suggested this" facts line on each pick | High | Low | MVP |
| 9 | "Maybe to all" and one-tap votes | Medium | Very low | MVP |
| 10 | "Split evenly" text to paste | Medium | Very low | MVP |
| 11 | One-question review with a voice note | Medium | Low (review flow exists; this is a shorter door into it) | MVP |
| 12 | "From our last plans" as a suggestion source | Medium | Low | MVP if G6 has room, else V1 |
| 13 | Group memory of likes and passes per crew | High | Medium | V1 |
| 14 | "Our list" per crew | Medium | Low | V1 |
| 15 | Occasion templates with their own flows | Medium | Medium | V1 |
| 16 | Plan history timeline | Medium | Low | V1 |
| 17 | "Fair for everyone" view | Medium | Medium | V1 |
| 18 | Group photo and memory on the plan | Medium | Medium | V1 |
| 19 | Leader-change moment, small celebrations | Low | Low | V1 |
| 20 | Leave-now from live traffic | Medium | Medium | V1 |
| 21 | M-Pesa requests and paid ticks for the split | High | High (needs the payments partner) | V1 |
| 22 | Crew streaks | Medium | Low | V1; test whether it pushes people or annoys them |
| 23 | Fair over time (fairness memory) with its line | Medium | Medium | V1 |
| 24 | Year in review for a crew | Low | Medium | Later |

A warning on fun: streaks, celebrations and swipe decks help a product people already use. They do not create the use. The order above puts trust and speed first for that reason.

## Top 5 changes before the build goes further

| # | Change | Docs and briefs it touches |
| --- | --- | --- |
| 1 | **Put the fallback ladder and the missed outcomes into the decision rules.** Four plan shapes (pick a place, pick a time, pick both, just RSVP). Default pick, organiser "Just pick", no quorum, no extension, organiser-set head count. Then the missed outcomes: silent organiser, decided in the chat, late joiner after the lock, split, cancel, move day, repeat (F19 to F23). Then the counting rule "most In, no can'ts", the "why this won" line and "Ask for another place" (F25 to F32). | `docs/product/04` (roles, steps 1 to 10, auto-lock, edge cases); `briefs/B03` and `packages/huddle-engine` (`types.ts`, `lock.ts`, `plan.ts`, `replan.ts`, tests); `apps/api/src/modules/plans`; `plan/02` (plans, plan members); `11` (F-4, screens 21 to 33); `13` (group conversion); `15` (Q10, Q11, Q16) |
| 2 | **Make the guest path one tap.** "I'm in" and vote with a first name, no code. Numbered shortlist in the share message. Who is in, shown by default. "Nudge the group" from the organiser. | `04` (step 2, web guest role, step 7 nudges); `11` (W1 to W4); `briefs/B06` (plan invite and reminder templates, user flows); `12` (consent for reminders) |
| 3 | **Design the hand-off.** Reference code in every venue message, "Did they say yes?", forwarded replies, two booking labels, "We're here" and "Did you go?", fee only on confirmed and checked-in bookings, weekly venue count. | `07` (booking agent routes, confirmation); `11` (F-5, screens 31 and 33); `10` (see bookings, pricing); `13` (north star definition, booking metrics); `docs/business/06` (per-booking fee); `briefs/B06` (venue flows) |
| 4 | **Make finding a place, alone or for two, a first-class job.** Rewrite principle 1. Add two-person match mode. Add bookability facts for the top 300 venues. Add Share to Plansy and "our list". Put Google Maps and Instagram links on every place page. | `01` (principle 1, the promise); `02` (couple persona, S2); `05`; `08`; `16` (what ops collect); `11` (F-3, screen 16); `briefs/B01`, `B02` |
| 5 | **Pilot now, and cut the MVP.** A small paper pilot first (about 20 named testers), then the built loop with 12 or more crews (build plan, section 10). Then cut `14` to the keep list in question 6. | `14` (in the MVP, launch plan, add an assumption H0: "organisers will start a plan and at least one friend will tap"); `plan/04-workstreams`, `plan/11-one-week-plan`; `15` (new question: cut list and pilot) |

## What I could not verify

- No public numbers on how Nairobi groups plan, or on no-show rates in Nairobi restaurants. The pilot and the first 20 venue talks should supply them.
- No published case of a group "vote where to eat" app that scaled, and none of one that failed for a stated reason. The claim that voting alone is not a product rests on the WhatsApp features and on the docs' own funnel numbers.
- The funnel sums in F2, F3 and F7 use the docs' own targets, not measured data. Real numbers could be better or worse.

## Sources

- WhatsApp, group chat upgrades with poll deadlines and hidden voters, Aug 2026: https://blog.whatsapp.com/your-group-chats-upgraded-introducing-better-polls-all-and-more
- Lowyat, WhatsApp events with RSVP in group chats: https://www.lowyat.net/2024/328466/whatsapp-events-group-chats/
- Sacra, Partiful research (link-based growth, RSVP without an install): https://sacra.com/research/partiful
- Eat App, Bamba Nairobi reservation page (payment to confirm groups above 9): https://eatapp.co/reserve/bamba

# UX review: prototype v3, round 1 (task pr3a, R3a)

Reviewer: a fresh session that did not design, build, fix or review prototype v3. Model opus, effort high. 9 Dec 2026.
Reviewed: `design/prototype-v3/` on `origin/main` at `b86e9f51407bf606acdf9848c701dcf08ddada7c` ("Land pv3"), copied with `git archive` to `/tmp/v3` and walked there. 113 screens.
Scope: journeys only (plan/19 row R3a). The look is task pr2's.

## In short

You can tap through sign-up, sign-in, Today, Explore, the place page, Simply decide, the full vote (organiser and friend), a guest join, a group of 1 and Leave a Take without getting stuck. Both test scripts pass.

It is not ready to be called "every journey can be done with no dead end". The main problems:
- **The full vote lets people vote before pitching closes.** "Preview the vote" is a live vote, and a guest votes straight after pitching.
- **Four journeys in the R3a row have no screens:** Tilly (recommend, book, change, cancel, declined, waitlist), the booking status after "Book with Tilly", getting home, and square up. Organiser confirm or override after a vote is not drawn either.
- **The group of 12 ends inside the group of 6's vote, and a group of 3 is not drawn.**
- **On the night, a friend's "Yes, still coming" opens the organiser's "change the table" request**, about a table that no screen ever confirmed.
- **A person with no account who keeps a plan cannot open it as its organiser**; they get an invite to it.

## Journeys

How: each journey was clicked in headless Chromium (Playwright) at 390 by 844, from the first screen, by tapping the visible button or card on top (Playwright refuses a tap on anything covered by a sheet). I did not type screen ids, except to open the first screen of a walk. The main journeys were walked again in dark (sign-up, first open, Simply decide with the second best, full vote organiser, friend, guest, group of 1, group of 12, Leave a Take): they end on the same screens, and the end screens read well in dark. I also read every link on all 113 screens.

| Journey | Taps (main path) | Start → end | Done |
| --- | --- | --- | --- |
| First open, no account | 5 | `welcome` → `today-guest` → `place-guest` → `account-ask` → `no-account-me` → own plan opens `guest-join` ("Amani invited you") | no (4) |
| Sign-up | 7 plus the code | `welcome` → `signup-phone` → `signup-code` → `signup-name` → `taste` → `taste-needs` → `move-done` → `today`; back out works (`signup-code` → `signup-phone` → `welcome`) | yes (25) |
| Sign-up from no-account Today | 6 | `today-guest` → "No account yet" → … → `move-done` → `today` | yes |
| Sign-in (and wrong code) | 3 (5) | `welcome` → `signin` → `signin-code` → `today-back` ("Welcome back") | yes |
| Today | 1 to 2 | cards open the place page; Right now asks location first, then `today-late`; area sheet works | yes, with gaps (14, 21) |
| Explore | 5 | `explore` → map → pin → card → `place` → Add to plan → `plan-join` | yes, with gaps (13, 15) |
| Place page | 1 to 2 | Why this, alert, Add to plan, Book with Tilly (entry) | yes; booking not drawn (6) |
| Make a plan: Simply decide, organiser, 6 | 6 | `plans` → + → Who → Done → `simply-decide` → `simply-sent` → `decided-pick` | yes |
| Simply decide: a no, the second best | 6 | … → `second-best` → `second-best-asked` → `decided-second` | yes |
| Simply decide: everything rejected | 5 | … → `second-best-no` → call off → "Keep the plan" lands on `plan-join` | yes, with a wrong landing (16) |
| Simply decide: "Pick myself" | 3 | `second-best` → `pitch-search` → `plan-join-2` (a Join and pitch vote) | no (3) |
| Make a plan: full vote, organiser, 6 | 7 | `plans` → + → `new-plan-vote` → `plan-join` → `pitch-search` → `plan-join-2` → `vote-list` → `decided` | yes, but voting opens during pitching (1) |
| Full vote: friend, 6 | 8 | `activity` → `join` → `pitch-search-friend` → `plan-join-friend` → `vote-list` → swipe → `match` → `vote-list` → `decided` | yes, same rule gap (1) |
| Full vote: friend can't go | 3 | `join` → `join-cant` → "Send to Amani" → `plans` | yes (24) |
| Guest join, 6 | 4 | `add-people` → "Share a link instead" → `guest-join` → `guest-pitch` → `guest-vote` → `guest-done` | yes, but no Tilly (7), votes during pitching (1) |
| Group of 1 | 3 | `plans` → `plans-empty` → `plan-solo` → `decided-solo` | yes |
| Group of 3 | — | "Work Fridays · 4 people" opens `new-plan` for "Uni crew · 6" | not drawn (2) |
| Group of 12, organiser | 4 | `plans` → `plan-12` → `pitch-search-12` → `plan-12-after` → "Preview the vote" → the 6-person `vote-list` | no (2) |
| Time ends: tie / no votes | 3 / 3 | `vote-list` → `vote-ended` → `decided-tie`; `vote-list` → `vote-none` → "Add an hour" → a vote with 5 of 6 voted | yes / yes, wrong landing (17) |
| Nobody joins; call off and undo | 2; 3 | `plan-nobody`; `plan-join` → … → `plan-calloff-ask` → `plan-called-off` → Undo → `plan-join` | yes (17) |
| Late guest (opens the link after pitching, voting or the decision) | — | `guest-join` always shows "pitching closes 6pm" | not drawn (12) |
| Decide and book | 1 to 2 | `decided` → Book with Tilly → "Continue" → back to Mlima Rooftop's place page | not drawn: confirm or override (5a), booking status (5b) |
| Tilly | 2 | `today` → Ask Tilly → `tilly-entry` → "Ask" → `search` | not drawn (6) |
| The night | 2 to 3 | only via "Square up later" → `still-coming` → Yes, Late or No → `resize` (the organiser's sheet) → `book-tilly` → place page | no (8) |
| Getting home | — | nothing; no screen names Bolt, Uber, Little, share my trip or home safe | not drawn (9) |
| Square up | — | "Square up later" opens `still-coming` | not drawn (10) |
| Takes | 5 | `activity` → `take-new` → `take-dish` → `take-new` → `take-posted` → `takes` | yes |
| Me: light and dark | 2 | `me` → `me-theme` → "Dark" → `me`, still light | no (19) |
| Me: edit taste; privacy | 3; 1 | `me` → `taste` → `taste-needs` → `move-done` ("You're set… we moved"); Privacy → contacts only | no (20, 11) |

**Groups and roles walked.** Group of 1: organiser (there is nobody else). Group of 3: not drawn for any role; I walked the group of 6 as organiser, friend and guest in its place (the README's own stand-in). Group of 12: organiser only; no friend or guest screens exist for it, and its vote is not drawn.

## Findings

Round: 1
Findings: 30
Blockers: 0
Majors: 12
1. [major] Full vote, `plan-join`, `plan-join-friend`, `plan-12-after`, `guest-pitch`, `guest-vote`, `vote-list`: the rule "Join and pitch until a set time, then the vote" (F20, a must) can be got round in normal use. `plan-join` shows 1h 20 of pitching left, yet "Preview the vote" opens `vote-list`, a live vote (No, Maybe, Yes; "36m"; "5 of 6 voted"; "It's on"). `plan-12-after` says "Voting opens after pitching closes, Sat 8pm" and its "Preview the vote" opens the same live vote. The guest is told "skip and just vote at 6pm" on `guest-pitch`, then votes and taps "Send my votes" at once, on a list that later pitches will change. Fix: during Join and pitch, make the preview read-only ("Voting opens at 6pm", no vote buttons); draw the "voting is open" state as its own screen; after a guest pitches, show "We'll send you the vote at 6pm" instead of the vote. Owner: pv3.
2. [major] Plan for 3 and 12, `plan-12-after`, `vote-list`, `plans`, `groups`, `plan-solo`: the group of 12 cannot be walked to a result. "Preview the vote" on `plan-12-after` opens the 6-person Friday choma night vote ("5 of 6 voted", Stage Nine Bar "by you"); `vote-list` names no plan, so a person cannot tell. There is no 12-person vote or "It's on". A group of 3 is not drawn: "Work Fridays · 4 people" (on `plans` and `groups`) opens `new-plan` with "Who: Uni crew · 6", and "Invite people" on the solo plan also ends on Uni crew · 6. Fix: draw a 3-person Join and pitch plan (3 pitches each) through to its result; draw the 12-person vote and its "It's on"; open `new-plan` with the group that was tapped; put the plan name on `vote-list`. Owner: pv3.
3. [major] Simply decide, `second-best` "Pick myself", `simply-decide`: an organiser who wants to choose for the group is sent into a vote. "Pick myself" opens `pitch-search` ("2 pitches each for 6 people. You have 1 of 2 left") and "Pitch" ends on `plan-join-2`, a Join and pitch plan with "Then everyone votes". The Simply decide plan silently becomes a full vote. On `simply-decide`, tapping the second or third option does nothing, so the organiser can only send the best fit. Fix: "Pick myself" opens a place list whose choice locks the plan in (`decided-pick` style); let the organiser choose any of the three options, with the main button naming the chosen one. Owner: pv3.
4. [major] First open, no account, `no-account-me`, `account-ask`, tab bar: a person with no account who keeps a plan cannot run it. `place-guest` → "Add to plan" → "Keep the plan on this phone" → `no-account-me` → "Friday choma night · share a link to invite" opens `guest-join`: "Amani invited you… Your name… Join and pitch". The plan they kept is shown as someone else's invite, with no organiser view, pitches or vote. The kept plan is also not the place they tapped (Mlima Rooftop is not in it). From `today-guest`, the Plans, Activity and Me tabs open the signed-in Amani screens (pv3-r1 finding 10, still open). Fix: an organiser view of a no-account plan (share link, who joined, pitches, vote) that keeps the place they added; guest tab targets (`no-account-me`, an empty Plans, a guest Activity). Owner: pv3.
5. [major] Decide and book (F21, F14), `decided`, `decided-pick`, `decided-second`, `decided-tie`, `book-tilly`: (a) the organiser's confirm or override after a vote is not drawn. "It's on" shows straight after the last vote, and "Runner-up: Mlima Rooftop" only opens the place page; there is no "Choose the runner-up instead". Owner: the 3.4 session. (b) the booking status is not drawn. "Book with Tilly" → "Continue" returns to the place page, always Mlima Rooftop's, even when the winner is Moto Choma Garden (`decided`). Owner: the 3.5 session. Fix: draw both (this review does not say how they should work).
6. [major] Tilly (F9, F24), `tilly-entry`, `book-tilly`: Tilly recommending and booking (book, change, cancel, declined, waitlist) has no screens. "Ask" on `tilly-entry` opens the place search for "nyama ch", not an answer to "cheap rooftop for 6 tonight". Owner: the 3.5 session. Fix: draw the Tilly screens; until then, label "Ask" as the entry point, as `book-tilly` does.
7. [major] Guest join (F11), `guest-join`, `guest-pitch`, `guest-vote`, `guest-done`: a guest cannot ask Tilly. F11 says a guest votes, pitches and asks Tilly without an account; no guest screen has a Tilly entry. Fix: add the Tilly entry point to the guest screens. Owner: pv3 (entry), the 3.5 session (what Tilly does).
8. [major] The night (T35, T44), `still-coming`, `resize`: a friend's answer reaches the venue. `still-coming` is a friend's screen ("Amani is booking for 6"), but Yes, Late and No all open `resize`, the organiser's sheet ("Baraka can't come now… Change the table from 6 to 5?"), whose "Ask to change to 5" opens `book-tilly`. So a friend who says "Yes" is shown someone else's "No" and can ask the venue to change the booking without the organiser. Both screens also speak of a table for 6 when no screen on the path ever showed a booking as confirmed (T44). The only way into the night is the "Square up later" row. Fix: Yes, Late and No end on the friend's own "Amani is told" state; show `resize` only to the organiser and only after a confirmed booking; word the table line as "if the table is confirmed" until the 3.5 status exists; add a real entry to the night (the plan card on the day). Owner: pv3 (the 3.5 session for the status).
9. [major] Getting home (T42): not drawn. No screen has Bolt, Uber or Little links, "share my trip" or a "home safe?" ping. plan/19 lists T42 for design in P3, but the pv3 brief did not ask for it. Fix: draw it, or have the orchestrator name the session that does. Owner: orchestrator to assign (pv3 by plan/19 P3).
10. [major] Square up (T40): not drawn. "Square up later · Bill split after the night" on all five "It's on" screens opens `still-coming` (pv3-r1 finding 17, still open). Bill split and who has paid have no screens. Fix: draw them, or point the row at a "coming soon" note until the owner is named. Owner: orchestrator to assign.
11. [major] Me, `health-consent`, `me` "Privacy and consents": the health-facts consent promises "Turn it off any time in Me, Privacy. We then delete them", but Me → "Privacy and consents" opens only the contacts consent sheet. There is no way to see or turn off the health facts or location consent (Kenya Data Protection Act 2019, rule 2). Fix: a Privacy screen listing contacts, location and health facts, each with its switch and a "delete" note. Owner: pv3.
12. [major] Late guest or friend (Look for 2): no state for someone who opens the plan link after pitching closed, after the vote, or after the plan was decided or called off. `guest-join` and `join` always show "pitching closes 6pm" and "Join and pitch". Fix: draw what a late person sees at each stage. Owner: pv3 (screens), the 3.4 session (the rule).
13. [minor] Many screens: every place card and place row opens Mlima Rooftop's page. Search "Moto Choma Garden" → Mlima Rooftop; `pitch-search` "Details" on Stage Nine Bar → Mlima Rooftop; "First pick: Moto Choma Garden" on `decided-second` → Mlima Rooftop. A first-time person thinks they tapped the wrong thing. Fix: at least a Moto Choma Garden page (it exists inside `take-posted`) and a "Stand-in: one place page" label. Owner: pv3.
14. [minor] Back buttons go to a fixed screen: Today → a card → back lands on Explore, not Today; the guest place page goes back to the signed-in Explore. README "known limits" names this. Fix: back to where you came from on the main paths (Today, plan, search). Owner: pv3.
15. [minor] Explore map, `explore-map-pin`, `explore-map`: tapping the Sauti Lounge or Moto Choma pin keeps Mlima Rooftop's card. The locate button opens the Today location sheet, and "Allow" leaves the map for Today (pv3-r2 finding 9, still open). Fix: a card per pin, or label the pins as stand-ins; a map version of the sheet that returns to the map. Owner: pv3.
16. [minor] Call off, `plan-calloff-ask`, `plan-called-off`: from the Simply decide plan (`simply-sent`, `second-best-asked`, `second-best-no`), "Keep the plan" lands on the Join and pitch plan; on `plan-called-off`, "…" offers to call it off again (pv3-r2 finding 7, still open). Fix: return to the plan you came from; hide "Call off" once called off. Owner: pv3.
17. [minor] `vote-none`, `plan-nobody`: "Add an hour to voting" after 0 votes opens a vote with "5 of 6 voted"; "Send the nudge to all 5" stays on the same screen with no "sent" state (pv3-r2 finding 8, still open). Fix: a 0-votes vote with the new time; a "Nudge sent" note. Owner: pv3.
18. [minor] Guest, `guest-join`, `guest-done`: "Can't go" ends on "You're in" (pv3-r1 finding 22, still open). "See the plan" on `guest-done` goes back to the invite and asks the guest's name again; the guest cannot see or change their votes. Fix: a can't-go confirmation; "See the plan" opens a read-only plan with "Your votes". Owner: pv3.
19. [minor] Me, `me-theme`: tapping System, Light or Dark goes back to Me in the same theme, so the switch looks broken (F5). Fix: let the link carry the chosen theme (`app.js` uses the current theme for every tap). Owner: pv3.
20. [minor] Me, "Taste and food needs": opens sign-up's `taste` (back goes to "What do friends call you?"), and "Done" ends on `move-done`: "You're set, Amani. We moved what you had on this phone". Fix: an edit version that saves and returns to Me. Owner: pv3.
21. [minor] Today: the "Tomorrow" chip reloads the same Thursday screen; collections (Sundowners, After 11pm, Choma Sundays) open plain Explore; "Want to go · See all" opens Me, and Me's "Want to go 9" and "Visited 12" open Today scrolled. There is no Want to go or Visited list. Fix: a Tomorrow state, a collection page, and one list screen for Want to go and Visited. Owner: pv3.
22. [minor] `plans`: the "Date night · Simply decide · Leaf Garden" card opens Friday choma night at Moto Choma Garden (pv3-r1 finding 27, still open). Fix: link it to its own state or rename the card. Owner: pv3.
23. [minor] `event`: "Tickets" does nothing; "Add to plan" opens Mlima Rooftop's Add to plan sheet, not the event's. Fix: a tickets hand-off note; an event version of the sheet. Owner: pv3.
24. [minor] Friend, `join-cant`: "Send to Amani" ends on the Plans list, where Friday choma night still shows "Pitching", with no sign that you said you can't go. Fix: a "Sent to Amani" note and the plan marked "You can't go". Owner: pv3.
25. [minor] `signup-phone`, `move-done`: a fresh phone (welcome → Create account) is told "You have 2 saves and 1 plan on this phone", and `move-done` lists them (pv3-r1 finding 16, still open). Fix: the empty-phone version on that path. Owner: pv3.
26. [minor] Most people and the line: `new-plan-vote` (Uni crew, 6) → "Most people 8" → `waitlist` (Choma Sundays, 8 going, 2 in line) → "Raise the limit to 10" → `plan-12` ("12 people", "8 of 12"). The plan and the numbers change on the way. Fix: one plan through the path, and a limit of 10 shown after raising it. Owner: pv3.
27. [minor] Who you are: the friend's journeys still use Amani as the user ("Amani invited you" in Amani's own Activity; `still-coming` "Amani is booking") (pv3-r1 finding 11, still open). It is the root of finding 8's mix-up. Fix: give the friend journey its own user. Owner: pv3.
28. [minor] `check.py`: passes with findings 1 to 3, 8 and 19 open. Its journeys stop before the night, square up, the theme switch and the group of 12's vote, and it does not check that a vote screen belongs to the plan you came from. Fix: add journeys for the night, the 12-person vote and the theme switch, each ending on a key line of text. Owner: pv3.
29. [low] `plan-join`: "People · 6" lists seven people (4 going, Njeri maybe, Achieng can't go, Baraka not joined), and a guest joins on top. Fix: make the counts add up. Owner: pv3.
30. [low] `vote-list`: the header says only "Vote", with no plan name or date. Fix: show the plan name (it also exposes finding 2). Owner: pv3.

Tests: pass
Verdict: fix needed

## Was round 1 earned (decision 144 (6))

Yes. The builder's hand-over `.handover/pv3-build.md` (commit `4fea59db` on `oracle/pv3`; removed from `main` in `1a057e12`, read with `git show 59206099:.handover/pv3-build.md`) has `Status: finished`, the model and effort (opus, medium), test output (`shoot.py` 170 shots; `check.py` PASS with 8 journey lines), a self-check against the brief line by line, and known limits. Two fix rounds followed (pv3-r1, pv3-r2, check 2), each with its own hand-over. The README's "Known limits" names the undrawn rows 3.4 and 3.5, T40 bill split, the group of 3, fixed back buttons and the still-open round 1 and 2 findings.

## Look-for notes

- **Dead ends (1):** no screen is a true dead end (every screen has a way out). The dead taps are listed above: 3, 15, 19, 23 and the self-links in 17 and 21.
- **Group cases (2):** organiser alone (`plan-solo`, `plan-nobody`), nobody votes (`vote-none`), tie (`vote-ended`), everything rejected (`second-best-no`), time ends (`vote-ended`, `vote-none`) and undo after calling off (`plan-called-off` → Undo, F17) are all drawn and reachable. A late guest is not (12). Time ending with a clear winner before everyone voted has no own "It's on" (`decided` says "All 6 voted").
- **States (3):** empty (`plans-empty`, `takes-empty`, `search-empty`, `today-empty`), loading (`today-loading`), offline (`today-offline`, `explore-offline`, `vote-offline`) and guest states are drawn. `today-loading`, `today-offline` and `explore-offline` are reachable only from the board, which is fine for a prototype.
- **Consent (4):** contacts (`add-people` → `contacts-consent`), location (Near me, Right now, Late night) and health facts (sign-up and join) are each asked before use, and "Not now" carries on. Withdrawing them is not drawn (11).
- **Bookings (5):** "Live slot … checked 4 min ago" and "Few left … the ticket seller said so" name their source. The night screens assume a table (8). Nothing books without a tap: "Book with Tilly" is an entry point only.

## Tests

Run on the copy in `/tmp/v3` only, each wrapped in `timeout 900`.

`timeout 900 python3 /tmp/v3/design/prototype-v3/shoot.py`: exit 0.
```
…
tilly-entry-dark.png
226 shots for 113 screens
```

`timeout 900 python3 /tmp/v3/design/prototype-v3/check.py`: exit 0.
```
journey ok to tap: First open to Today with no account (6 screens)
journey ok to tap: Sign-up (keeps what was saved on the phone) (8 screens)
journey ok to tap: Sign-in (a returning person goes straight to Today) (4 screens)
journey ok to tap: Explore to place page to Add to plan (6 screens)
journey ok to tap: Simply decide, keep the first pick (7 screens)
journey ok to tap: Simply decide, a no, and the second best (the group answers) (4 screens)
journey ok to tap: Simply decide, the second best rejected too (5 screens)
journey ok to tap: Group of 1: Simply decide alone (4 screens)
journey ok to tap: Full vote: organiser sets up Join and pitch (9 screens)
journey ok to tap: Full vote: a friend joins, pitches and votes (10 screens)
journey ok to tap: Friend joins with a food need (health facts asked first) (8 screens)
journey ok to tap: Friend joins, food needs declined (nothing saved, joining goes on) (8 screens)
journey ok to tap: Group of 12: pitch your one spot (1 each, merged) (4 screens)
journey ok to tap: Time up with a tie: the organiser picks (4 screens)
journey ok to tap: Time up with no votes (3 screens)
journey ok to tap: Nobody has joined yet (2 screens)
journey ok to tap: Organiser calls the plan off, then undoes it (F17) (4 screens)
journey ok to tap: Guest join (no app, no account) (4 screens)
journey ok to tap: Leave a Take (6 screens)
journey ok to tap: Location asked first: Near me and Right now (7 screens)
journey ok to tap: Sign-up with a food need (health facts asked first) (9 screens)
journey ok to tap: Sign-up, food needs declined (nothing saved, sign-up goes on) (9 screens)
journey ok to tap: Health facts have their own yes (3 screens)
113 screens, 226 shots expected, 13 art files used
PASS
```

My own checks (scripts in my scratch folder, not committed): a Playwright dump of every link on all 113 screens, with whether it sits on top or under a sheet; and 57 click-through walks (46 in light, 11 repeated in dark), each tapping only what is on top.

# Review: prototype v3, round 1

Reviewer: a fresh session that did not build this. Model Opus 5.5, effort high. 8 Dec 2026.
Reviewed: branch `oracle/pv3` at fca25c17 against `main` (5da80a5e), `design/prototype-v3/` and `.handover/pv3-build.md`.

## In short

Prototype v3 is a big step. All 85 screens draw cleanly in light and dark. The Nairobi art is original, small and used everywhere. Today, Explore and the plan page answer most of Nilay's points, and the honest-design labels are mostly right. `check.py` passes.

It is not ready for Nilay yet. Three main paths end on the wrong screen:
- **Simply decide:** the second best is offered, then the result says the first choice won a vote that never happened.
- **Leave a Take:** you write about Moto Choma Garden and land on Mlima Rooftop's page.
- **Sign in:** a returning user is sent through sign-up again.

Pitches never show up after you pitch, and the pitch limit differs from screen to screen. The "Why it won" screen names one friend's travel limit and the group's food needs. Location and allergy consent are not drawn. Each fix is small and stays inside `design/prototype-v3/`.

Round: 1
Findings: 27
Blockers: 3
Majors: 4
1. [blocker] screens-plan.js:169 `decided` One fixed "It’s on" screen ends five paths. It always says "All 6 voted. Moto Choma Garden won with 5 yes". So Simply decide → second best → "Offer Mlima Rooftop" ends on Moto Choma Garden and a vote that never ran (seen in headless Chromium). Simply decide's "Keep Moto Choma Garden", `plan-solo` ("Go to Sauti Lounge") and `vote-ended` (5 of 6 voted, a tie at 3 yes) land on the same wrong text. Fix: draw "It’s on" for each path (Simply decide pick, second best, solo, tie picked by organiser, full vote). After "Offer Mlima Rooftop", add the step where the group answers, since the screen says "The 4 who said yes are asked again".
2. [blocker] screens-takes.js:42 `take-posted` "Leave a Take" for Moto Choma Garden ends on Mlima Rooftop's place page. Your new Take is not on it; Njeri's old Take is (seen in headless Chromium). Fix: show Moto Choma Garden's page with your Take first and Mbuzi choma counted in Popular here.
3. [blocker] screens-account.js:16-19,36-40 `signin` Sign in → "Send code" → the code screen goes on only to `signup-name` ("What do friends call you?"), then taste, three quick taps and "You’re set, Amani. We moved what you had…". A returning user is put through sign-up (seen in headless Chromium). Fix: after the code, send sign-in straight to Today, with a "Welcome back" note if anything kept on the phone was merged.
4. [major] screens-plan.js:115,135,221 and screens-explore.js:108 F13 (a must): pitching shows no result, and the limit differs between screens. New plan sets "2 for 6 people". Add to plan says "you have 2 of 3 pitches left". The plan page says "2 of 2 left" even after the organiser and the friend have pitched. Mlima Rooftop is "Already pitched by Zawadi", yet Add to plan offers to pitch it. The guest pitches Stage Nine Bar, but the guest vote lists only the three older places. Fix: use one limit everywhere and show each new pitch in the list with the count going down. On Add to plan, show "Already pitched by Zawadi" for a place that is already in.
5. [major] screens-plan.js:102,173 `why-won`, kit.js:128-129 Personal reasons appear on shared screens. "Why it won" can be opened from the shared "It’s on" screen. It says "Baraka can’t go past Westlands" and "1 halal, 1 no pork" (a religious food need). That breaks the promise on `join`: "Others see the filters, not who set them". It also breaks the honest-design rules (part 5): "Personal reasons never appear on shared screens; a sensitive fact is never the stated reason". Friends are also named in reasons with no sign they allowed it ("Zawadi went last week", "Amani and Kip love choma", "Zawadi is going"); part 5 allows names only when each friend allows it. Fix: use counts and no names on shared screens ("fits everyone’s food needs and travel"); name a friend only where their setting allows it.
6. [major] screens-today.js:81, screens-account.js:55, screens-explore.js:25 No location consent is drawn. "Near me", Right now ("within 15 minutes"), the map's locate button and "1.2 km from you" all use location, and `area-switch` jumps straight to Today. Allergies are health data, and the current app asks for them with a separate consent (plan/20, sign-up). Here "How we keep it" opens the contacts consent screen instead. Kenya DPA and repo rule 2 need explicit consent for both. Fix: draw a location consent sheet (on first use of Near me or Right now) and a health-facts consent. Point "How we keep it" at the health consent. Show area-only distances until location is allowed.
7. [major] screens-plan.js (no screen) Several plan-page states from plan/20 are not drawn: time runs out with no votes; the second best is rejected too; nobody has joined yet; the organiser calls the plan off and undoes it (F17). These are real cases in the F13 and F20 flows (both musts) with no outcome shown. The README does not list them as undrawn. Fix: draw them, or list them in the README with a safe default.
8. [minor] README.md:148 Groups of 1, 3 and 12: no group of 3 is drawn (that is the case with 3 pitches each). The README stands in a group of 6, and the group of 1 is a Simply decide pick, not Join and pitch. Fix: draw a 3-person Join and pitch plan, or say plainly it is not drawn.
9. [minor] screens-plan.js:150-160 `match`, `vote-list` The match overlay says "said yes to Moto Choma Garden" over a Mlima Rooftop card whose title is half hidden. The counter goes from "2 of 3" to "3 of 3" in one tap. `vote-list` says "4 of 6 voted", but every place has 5 votes. Fix: show the matched card, and make the counts add up.
10. [minor] kit.js:101-107, screens-explore.js:72 No-account mode is lost once you leave Today. From `today-guest` the tab bar opens the signed-in Plans and Me (Amani K, 12 visited). Explore says "You said: grills, rooftops", and the guest place page goes back to the signed-in Explore. Fix: give guest screens guest tab targets (`no-account-me`, a guest Explore and an empty Plans).
11. [minor] screens-plan.js:124, screens-takes.js:11 `join` The invitee's three quick taps open `taste-needs`, whose Done goes to "You’re set, Amani. We moved…". Activity says "Amani invited you", but the app's own user is Amani (Me, move-done). Fix: use an in-plan sheet for the three taps that goes back to `join`, and give the friend journey its own user.
12. [minor] kit.js:150 T23: event cards (Today "What’s on nearby", Explore rows, This weekend, Still on tonight) show a match score but no one-line reason. Fix: add the reason line to `eventCard`.
13. [minor] kit.js:127-133, screens-explore.js:76 T44: every place has a booking status in the data (`book`), but no card shows it; only Mlima Rooftop shows "Live slot" on the map card and place page. Yet the README maps T44 to cards. "Tables for 6 at 8pm and 9:30pm, checked 4 min ago" names no source, unlike "Few left", which names the ticket seller. Fix: show the status on cards and name the source of a live slot, or fix the README.
14. [minor] screens-today.js:75 `today-offline` says "Votes and saves wait until you’re back". `vote-offline` says "Your vote isn’t sent", and part 5 says nothing is kept to send later. Fix: one rule, as on `vote-offline`.
15. [minor] screens-plan.js:91,98,114,158 "Nudge", "Nudge 2", "Nudge 4" and "Offer Mlima Rooftop" message friends without showing the message first. Part 5 says you see the exact message before anything is sent. Fix: a preview sheet before sending.
16. [minor] screens-account.js:13,62 `signup-phone` always says "You have 2 saves and 1 plan on this phone", including on the first-open sign-up path (welcome → Create account), where nothing was saved. `move-done` lists the same items. Fix: draw the empty-phone version for that path.
17. [minor] screens-plan.js:173 "Square up later" (bill split) opens `still-coming`, and README journey 6 relies on that tap. Separately, T40 bill split is a must, and plan/19 puts T34 to T40 in P3, but the build brief's list left T40 out. That is a scope gap for Nilay or the orchestrator, not a build fault. Fix: point the row at a "coming soon" note or leave it without a link; decide where T40 is designed.
18. [minor] check.py:56-73 check.py passes with broken journeys. It checks only that a link to the next step exists, so the wrong endings in findings 1 to 3 pass. Every tabbed screen passes the dead-end check through its tab bar, and links under a dimmed sheet count as taps. The journeys are the builder's own list, so a missing one (sign-in, group of 3) is never checked. README line 137 says "check.py proves each one". Fix: check one key line of text at the end of each journey, leave tab-bar and dim-layer links out of the dead-end rule, and keep a fixed list of required journeys.
19. [minor] styles.css:4 The phone frame is fixed at 390 wide. plan/20 asks for designs at 393 and 320 wide, and nothing was checked below 390 (many budget Androids in Nairobi are 360). Fix: shoot the main screens at 320 or 360 and fix what breaks.
20. [minor] screens-explore.js, screens-account.js Explore has no loading or per-row error state and no "map with no pins" state. Sign-up does not draw "number already used" or deleting the account (T10). plan/20 lists all of these. Fix: draw them or list them as undrawn.
21. [minor] screens-plan.js:50 `new-plan` On first view the second way to decide ("Join and pitch, then vote") sits under the dock button. The screen's main choice shows only one of its two options (shots, light and dark). Fix: put the choice above the time and who rows, or make the dock shorter.
22. [minor] screens-plan.js:218 `guest-join` "Can’t go" leads to `guest-done`, which says "You’re in." Fix: a can’t-go confirmation with the optional Not tonight note.
23. [minor] screens-today.js:17, screens-explore.js:33-34 Trending tags ("Up 3× this week", "Up 60%", "4.6 · 80 Takes") and "34 open near you" are not marked as example numbers. The Talked about online row is. Fix: add "Example numbers" to the Trending row header.
24. [low] README.md:159, art/matatu-art.svg "TWENDE" and "SAWA SAWA · POLE POLE" are real Swahili phrases, not made-up words (fine to use, and not brands). The lettering is cut off at the top of cards. Fix: correct the README and move the lettering down.
25. [low] screens-explore.js:101-118 `place-alert` and `book-tilly` show two filled buttons: "Add to plan" under the dimmed sheet plus the sheet's own. Fix: tint the one under the sheet, or accept it as a sheet exception in KIT.md.
26. [low] screens-plan.js:56 `time-picker` The am/pm column does not line up with the wheel rows. Fix: line it up with the 8 / 00 row.
27. [low] screens-plan.js:18 `plans` The "Date night" card opens `simply-sent` for "Friday choma night". Fix: link it to a Date night state, or rename the card.
Tests: pass
Verdict: fix needed

## Was round 1 earned (decision 144 (6))

Yes. `.handover/pv3-build.md` has the builder's test results (check.py PASS with its eight journey lines, shoot.py, the changed-paths check), a self-check against the brief line by line, and known limits. It names its model and effort (opus, medium). The build brief itself is not in the repo, so its "Done when" was judged from the self-check, which pairs each claim with a test.

## Journeys (Look for 2)

How: read every `data-go` target in the code; `check.py` rendered each screen in headless Chromium and read its links; I clicked journeys 2, 4 and the sign-in path through in headless Chromium with Playwright; I looked at all 170 shots.

| Journey | Walked | Result |
| --- | --- | --- |
| First open to Today, no account | Walked (code, check.py) | Works. Guest mode is lost through the tab bar (10). |
| Sign-up | Walked (code, check.py) | Works. Says "2 saves and 1 plan" on a fresh phone (16). |
| Sign-in | Walked (code, Chromium click-through) | Broken: runs sign-up again (3). |
| Explore → place page → Add to plan | Walked (code, check.py, shots) | Reaches the plan, but the pitch does not land and the counts disagree (4). |
| Simply decide, a no, the second best | Walked (code, Chromium click-through) | Broken: ends on the wrong winner and a vote that never happened (1). |
| Full vote, Join and pitch, group of 1 | Walked (code) | `plan-solo` is a Simply decide pick; ends on the wrong "It’s on" (1, 8). |
| Full vote, Join and pitch, group of 3 | Not walked: not drawn (8) | — |
| Full vote, Join and pitch, group of 6 (organiser and friend) | Walked (code, check.py) | Taps through; pitches do not land (4); match card and counts wrong (9). |
| Full vote, Join and pitch, group of 12 | Walked (code, shots) | `plan-12` and `waitlist` are drawn; it ends in the shared vote list. |
| Guest join | Walked (code, check.py) | Works; the guest's pitch is missing from the vote (4); Can’t go says "You’re in" (22). |
| Leave a Take | Walked (code, Chromium click-through) | Broken: ends on the wrong place (2). |

## Rows

| Row | Met? | Note |
| --- | --- | --- |
| 3.1 Today | Met | All six rows (trending, social, what’s on, visited, want to go, picks), plus time chips, Right now, area switch, empty, loading, offline and guest states. Gaps: 12, 23. |
| 3.2 Explore | Met, with gaps | Trending, drawn map, tap a pin and the card rises, search as you type, full place page, Add to plan and Book with Tilly. Gaps: 4, 13, 20. |
| 3.3 Plan page | Not met | Slots, big picker, people and groups, Not tonight, Pitch a spot, list or swipe and Join and pitch are all drawn. But the Simply decide result is wrong (1), pitching shows no result (4), and key states are missing (7). |
| 3.6 Sign-up, sign-in, no account, taste | Not met | Sign-up, no-account mode and taste are good. Sign-in is broken (3); health consent is missing (6). |
| 3.7 Light and dark, Apple-like, Nairobi art | Met | Every screen in both themes; no unreadable text or wrong theme colours found in the shots. The art is original and used on cards, heroes, collections and empty states. Open question 1 (widen Brand v2’s art rule) has a safe default. |
| 3.8 Takes | Not met | Feed, new Take, dish tag, reactions and empty state are drawn; the posting path ends on the wrong place (2). |
| 3.4 and 3.5 | Entry points only, as asked | `why-won`, `vote-ended`, `decided`, `tilly-entry`, `book-tilly`. |

## Nilay’s points

| Point | Met? | Note |
| --- | --- | --- |
| F4 sign-up and no account | Not met | Kept on the phone, moved on sign-up: yes. The code is a labelled stand-in: yes. Sign-in broken (3); guest mode leaks (10). |
| F5 light and dark, follows the phone, switch in Me | Met | `me-theme`: System, Light, Dark. |
| F6 Nairobi and Plansy art, also collections | Met | 13 original SVGs, 0.6 to 3 KB each, no faces or brands. |
| F7 Today immersive | Met | Netflix-style rows that change with the time and the day. |
| F10 Explore not a boring list | Met | A pin opens the card, then the page; search as you type; Book with Tilly and Add to plan. |
| F12 make a plan easy | Met | Slots by kind of night, big picker, recents and groups, Not tonight as free text, cards to pitch from, chevrons instead of dropdowns. |
| F13 (must) 1 to 3 pitches each; Simply decide with second best | Not met | 1, 4, 7. |
| F16 saved groups, reuse, suggestions, contacts with consent | Met | `groups`, `add-people`, `contacts-consent`. |
| F18 list or swipe, matches as they form | Met, with a minor gap | 9. |
| F20 Join and pitch, then vote; decided when all voted or time ends | Met, with gaps | The rule is stated and drawn. Gaps: the no-votes state (7) and the tie result (1). |
| F22 the same ideas everywhere, Takes too | Met, with a gap | Vibe tags, dish, reactions and art in Takes; posting is broken (2). |

## Other checks

- **Research tasks:** T22, T24, T25, T26, T27, T28, T31, T34, T35, T36, T37, T38 and T50 are drawn. T23 is partly drawn (12). The first screen is about 172 KB with all art (under 300 KB); images load lazily; there is a Low data switch.
- **Not drawn, and whether that was in scope:** T33 (WhatsApp card): P1 and P4.4, not this brief. T39 (hide votes): spill and row 3.4, not this brief; the README's safe default is fine. T40 (bill split): in plan/19's P3 list but not in this brief (17). T42 to T47: row 3.5, entry only. Collections progress, follows, menu tab, group chat and occasion: next sprint, as the README says. Each of the README's nine open questions has a safe default.
- **Kit rules:** one filled button per screen holds, except the two sheets in 25. Three button styles; one tag per card (the match score is a kit part, and the README names that change).
- **Honest design:** buzz is labelled "Example numbers", rounded down, and every source has its own state (TikTok "No data yet", Instagram "Not connected yet"); "venues can’t pay" is on the Why and buzz sheets; Few left names the seller. Gaps: 5, 13, 14, 15, 23.
- **Made-up people only:** yes, initials on grey with no faces; numbers show as `07xx xxx xxx` or a made-up `0712 345 678`.
- **Repo rules:** the change touches only `design/prototype-v3/` and `.handover/pv3-build.md`; `main` is not touched; no secrets; no AI vendor name and no "tonightly" in any changed file (grep and check.py).
- **Shots:** re-shot `today`, `explore` and `new-plan` on a copy; they are pixel-identical to the committed shots, so the shots are current.

## Tests I ran

- `cp -r design/prototype-v3 /tmp/pv3-copy`
- `timeout 900 python3 /tmp/pv3-copy/check.py`: PASS (eight "journey ok to tap" lines, "85 screens, 170 shots expected, 13 art files used", PASS).
- `timeout 900 python3 /tmp/pv3-copy/shoot.py today explore new-plan`: "6 shots for 3 screens"; I looked at all six.
- `git diff --name-only origin/main...origin/oracle/pv3`: only `design/prototype-v3/` and `.handover/pv3-build.md`.
- My own checks on the copy: a Playwright click-through of three paths, a filled-button count on every rendered screen, a pixel comparison of shots, and a page-weight count.

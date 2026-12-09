# Review: prototype v3, round 2

Reviewer: a fresh session that did not build, fix or review round 1. Model opus, effort high. 9 Dec 2026.
Reviewed: the fix diff `1f007b2e..6c7ad077` on `oracle/pv3` (`design/prototype-v3/` and `.handover/pv3-fix1.md`), against round 1 (`.review/pv3-r1.md`).

## In short

The three blockers are fixed. Each decide path now ends on its own true "It's on". Leave a Take ends on Moto Choma Garden with your Take first. Sign-in goes code to Today and never through sign-up.

Three of the four majors are only partly fixed, each in a way you hit in normal use:
- **Location:** the "Late night" chip on Today opens the 11pm screen with distances in km, with no consent asked.
- **Health facts:** the consent screen exists, but sign-up and joining a plan save food needs (Halal is ticked by default) without ever showing it. "Not now" goes back to the same ticked screen.
- **Pitches:** the count is right only for the organiser in a group of 6. A friend who pitches once is told "You've used both". A group of 12 is told "2 pitches each for 6 people".

Shared screens (major 5) and the four plan states (major 7) are fixed.

Round: 2
Findings: 11
Blockers: 0
Majors: 3
1. [major] screens-today.js:3 `timeChips` (on `today`, `today-back`, `today-guest`, `today-weekend` and every Today screen) The "Late night" chip goes straight to `today-late`, which is drawn after consent (`asLocated`): "Open now, within 15 minutes", "Kona Late · 1.4 km", "Stage Nine Bar · 3.1 km". No consent sheet comes first, even in no-account mode. Walked in headless Chromium: `today` → "Late night" → `today-late`. So the rule "distances show by area only until location is allowed" can be got round with one chip. Fix: point "Late night" at `location-consent-now` (as "Right now" does), or draw an area-only late-night Today for it.
2. [major] screens-account.js:61-68 `taste-needs`, screens-plan.js:158 `join`, screens-account.js:70 `health-consent` Health-facts consent is drawn but is only behind a "How we keep it" link. Sign-up (`taste` → `taste-needs` → "Done" → `move-done`) saves food needs and allergies without ever showing it, and "Halal" (a religious fact) is ticked by default. An invitee's `join` shows "Food needs: Halal" filled in and "Join and pitch a spot" goes on with no consent. On `health-consent`, "Not now" returns to `taste-needs` with Halal still ticked and "Done" still saving, although the sheet says "Not now means we don't save them" (walked: `taste-needs` → `health-consent` → "Not now" → `taste-needs` → "Done" → `move-done`). Repo rule 2 and the Kenya DPA need explicit consent before these are kept. Fix: nothing ticked by default; show `health-consent` the first time a food need or allergy is ticked (or on "Done" when any is ticked); after "Not now", show the food needs cleared and off.
3. [major] screens-plan.js:168-172 `pitch-search`, :149 `plan-join-2`, :294 `plan-12` The one pitch limit is right only for the organiser in a group of 6. Friend: `join` → "Join and pitch a spot" → `pitch-search` says "You have 1 of 2 left" before the friend has pitched anything; "Pitch" → `plan-join-2` says "0 of 2 pitches left. You've used both" after one pitch. Group of 12: `plan-12` says "each person pitches 1 place"; "Pitch your one spot" → `pitch-search` says "2 pitches each for 6 people. You have 1 of 2 left"; "Pitch" lands on Friday choma night (6 people), not Choma Sundays. All three walked by clicks in headless Chromium. Round 1 major 4 asked for one limit everywhere; it still differs by screen on two of the three roles the brief names. (The fix hand-over lists the group of 12 as a known limit.) Fix: draw the friend's `pitch-search` (2 left) and after-pitch plan (1 of 2 left), and a group-of-12 `pitch-search` (1 each, 1 left) that returns to `plan-12` with the pitch merged and 0 left.
4. [minor] screens-plan.js:188 `match` "All 4 who voted said yes to Moto Choma Garden. Waiting for 2 more" and "2 of 3" in the header, while `vote-list` says "5 of 6 voted" and Moto Choma Garden "3 yes · 1 maybe · 1 no". The fix hand-over says round 1 minor 9 is closed; it is not. Fix: "3 of the 5 who voted said yes… waiting for 1 more", or show a match only when every voter said yes.
5. [minor] screens-plan.js:251 `decided` "All 6 voted. Moto Choma Garden won with 5 yes." cannot follow `vote-list`: with 5 of 6 voted and Moto at 3 yes, the last vote brings it to 4 at most. The fix changed the vote counts (3 yes, not 4) and left this line. Fix: "won with 4 yes", or make the counts on `vote-list` fit.
6. [minor] screens-plan.js:314-317 `guest-vote`, `vote-list`, `guest-pitch` The same plan at the same moment ("5 of 6 voted") lists different places: the guest sees Kona Late and not Stage Nine Bar; the organiser sees Stage Nine Bar and not Kona Late. `guest-pitch` offers Stage Nine Bar as not yet pitched. Fix: one list of places in play on all three.
7. [minor] screens-plan.js:218-224 `plan-calloff-ask`, `plan-called-off` Call off is drawn only over the Join and pitch plan. From the Simply decide plan (`second-best-no` "Call off the plan", `second-best-asked` "…") and from `vote-none`, the sheet shows "You have 1 of 2 pitches left" underneath, and "Keep the plan" and "Undo" land on `plan-join` (pitching open), not the plan you came from. `plan-called-off`'s "…" offers to call it off again. Fix: return to the calling plan, or say in the README that call-off is drawn for Join and pitch only.
8. [minor] screens-plan.js:206 `vote-none`, :216 `plan-nobody` The new states' main buttons land on screens that contradict them. "Add an hour to voting" (after 0 of 6 voted) opens `vote-list` showing "5 of 6 voted" and the tallies. "Send the nudge to all 5" taps back to `plan-nobody` with no sent state. Fix: a 0-votes `vote-list` with the new time; a "Nudge sent" toast on `plan-nobody`.
9. [minor] screens-explore.js:25 `explore-map`, `explore-map-pin` The map's locate button opens `location-consent`, which is drawn over Today; "Allow" goes to `today` and "Not now" to the area sheet, so you leave the map. Fix: a map version of the sheet that returns to `explore-map`.
10. [minor] check.py:61,147-151,170 `check.py` can pass with majors 1 to 3 still open. The distance check looks at 10 named screens and never asks which screens link into `today-late`. The health check only asks that a "How we keep it" link exists, not that sign-up or join pass the consent. Pitching is checked only on the organiser's 6-person screens. The required-journey test accepts the end screen anywhere in the list (`last in seq`), not only at the end. Text is read from the whole DOM, including the page under a sheet and the dim layer, so a `has()` can pass on hidden text. No earlier check was dropped (the diff only adds). Fix: fail if any screen other than a consent "Allow" links to a located screen; walk sign-up and join through `health-consent`; add friend and group-of-12 pitch checks; require `seq[-1] == last`; read text from the top layer only.
11. [low] screens-takes.js:42-43 `take-posted` Kip's older Take on Moto Choma Garden has the same words as your new Take ("Huge platters, fast service. Ask for the kachumbari on the side."). Fix: give Kip's Take its own text.
Tests: pass
Verdict: fix needed

## The seven round 1 findings

| # | Round 1 | Now | How I checked |
| --- | --- | --- | --- |
| 1 | Blocker: one "It's on" for five paths | **Fixed.** `decided`, `decided-pick`, `decided-second`, `decided-solo`, `decided-tie`, each with its own true line; `second-best-asked` adds the group's answer step. Count slips remain (minors 4, 5). | Clicked in headless Chromium: simply-decide → simply-sent → decided-pick; simply-decide → simply-sent → second-best → second-best-asked → decided-second; plans-empty → plan-solo → decided-solo; vote-list → vote-ended → decided-tie; vote-list → decided. Read each screen's text. |
| 2 | Blocker: Take lands on Mlima Rooftop | **Fixed.** `take-posted` is Moto Choma Garden's page, your Take first, Mbuzi choma 22 Takes (was 21 on `take-dish`), no Mlima Rooftop text. | Clicked activity → take-new; read take-new's links (take-dish, take-posted); read take-posted's text. |
| 3 | Blocker: sign-in runs sign-up | **Fixed.** `signin` → "Send code" → `signin-code` → `today-back` ("Welcome back… 2 saves and 1 plan from this phone"). The wrong-code screen goes back to `signin-code`. Sign-up still goes `signup-code` → `signup-name`. | Clicked welcome → signin → signin-code and welcome → signup-phone → signup-code; read links on signin-code and signin-code-error. |
| 4 | Major: pitches and the limit | **Partly fixed.** Organiser in a group of 6: right (1 of 2 → pitch → listed, 0 of 2); Add to plan says "Already pitched by Zawadi"; guest pitch shows and counts. Friend and group of 12: wrong (major 3). | Clicked plan-join → pitch-search → plan-join-2; join → pitch-search → plan-join-2; plan-12 → pitch-search → plan-join-2; guest-join → guest-pitch → guest-vote. |
| 5 | Major: personal reasons on shared screens | **Fixed.** No halal, pork, allergy, travel limit or "too far" text on any shared screen; reasons use counts ("2 friends went", "2 of you love choma"). Names appear only as plan members and on the organiser's answers (`simply-sent`, `second-best-asked`), not as reasons. | Read the rendered text of all 102 screens (not only check.py's nine) for food needs, travel limits and friends' names next to "went", "love", "going", "saved". |
| 6 | Major: no location or health consent | **Partly fixed.** Both consent sheets are drawn with "Not now", and "Not now" leaves a working app. Distances show only on `today-late`. But "Late night" reaches `today-late` with no consent (major 1), and health consent is not on any path that saves health facts (major 2). | Swept all 102 screens for "km", "near you", "from you", "within N min"; listed every link into `today-late`, `location-consent` and `health-consent`; clicked today → Right now → Not now, today → Late night, explore-map → locate, taste-needs → How we keep it → Not now → Done. |
| 7 | Major: four missing plan states | **Fixed.** `vote-none`, `second-best-no`, `plan-nobody`, `plan-calloff-ask` and `plan-called-off`, each with "What happens next" and a way out. Some of their buttons land on the wrong state (minors 7, 8). | Clicked second-best-asked → second-best-no → call off; plan-join → … → plan-calloff-ask → plan-called-off → Undo → plan-join; read each new screen's links. |

## Tests I ran

- `cp -r design/prototype-v3` into `mktemp -d` (`/tmp/tmp.faoPMMcEEc`), then `timeout 900 python3 <copy>/prototype-v3/check.py`: PASS (18 "journey ok to tap" lines, "102 screens, 204 shots expected, 13 art files used", PASS), 37 s.
- My own headless Chromium checks on the copy (Playwright): the visible text and every link of all 102 screens, with whether each link is on top or under a sheet; and 18 click-throughs.
- `timeout 900 python3 <copy>/prototype-v3/shoot.py today explore place`: "6 shots for 3 screens". `today` and `explore` (light and dark) and `place-light` are byte-identical to the committed shots. `place-dark` first came out with a half-painted Popular here row; a second run of `shoot.py place` matched the committed shot byte for byte, so that was a paint-timing slip in my run, not a fault. I looked at all six: no cut text, dark-theme contrast fine.
- I also looked at the committed shots of `location-consent-dark`, `health-consent-dark`, `second-best-asked-dark`, `decided-second-dark`, `vote-none-dark` and `plan-join-2-light`: readable, no cut text, one filled button each.
- `git diff --name-only 1f007b2e 6c7ad077`: only `design/prototype-v3/**` (9 code and doc files, 120 PNGs) and `.handover/pv3-fix1.md`.
- Scan of the added lines for the old product name, the AI vendor's name, keys, emails and phone numbers: none, except the made-up `0712 345 678` that round 1 already accepted.

## Other checks (Look for 2, 4, 5)

- **Did the fix break anything?** All 18 journeys still tap through, and my click-throughs agree. No new screen is a dead end. The only button that taps back to its own screen is "Send the nudge to all 5" (minor 8). The counts that disagree are minors 4 to 6.
- **Round 1 minors and lows left on purpose:** none got worse, except 9, which the fix hand-over calls closed (minor 4).
- **Rules:** only `design/prototype-v3/**` and the hand-over changed; people are made up; no secrets; no AI vendor name or old product name in anything a user sees (check.py and my scan).

## Severity notes

- Majors 1 and 2 are rated major, not blocker: no main path fails, but a promised consent rule can be got round in normal use (decision 144: major).
- Major 3 is rated major: a real case (a friend, or a group of 12) gets the wrong pitch limit. The fix hand-over lists the group of 12 as a known limit, but round 1 asked for one limit everywhere, and this is the last round.

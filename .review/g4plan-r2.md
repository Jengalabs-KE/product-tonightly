Round: 2
Findings: 19
Blockers: 0
Majors: 2
1. [major] vote-list, vote-cant (screens-plan.js:205, 233-247) The Can't result contradicts itself and spec 04 step 5 (lines 129-132). Kiko's Kitchen shows "1 can't" but stays on the list with live In, Maybe and Pass buttons, so it can still win. The sheet says "Removes it for everyone", and the same sheet's dock note says 'Shows as "1 can't" on this place'. The list has 3 places and the floor is 2, so spec 04 says a member's Can't removes Kiko. In a real case this is unsafe: the sheet's default reason is "Allergy or diet", Kiko has no allergen info, and a member has a severe peanut allergy. The vote-cant sheet also scores 8.5: a lock icon and the Cobalt privacy tone on a removal; an empty band of about 120px above the dock; the note field's label sits at a 16 inset while the group header above sits at 32. Fix: on Amani's vote list, show 2 vote cards and collapse Kiko into a dimmed row: "Removed · 1 can't", with a plain "Keep it" (the spec 04 line 131 override). Sheet: a neutral or warning callout with a minus-circle icon. Body: "It leaves the list for everyone. The organiser sees a count, never who or why." Dock note: "Kiko's Kitchen leaves the list." Put the note inside the reasons group so everything sits at one inset, and let the sheet size to its content.
2. [major] deciding (styles-plan.css:73, screens-plan.js:253-263) Scores 8.5. In light mode the whole screen is a flat mid-grey wash: #C1C0C0 measured at the top, middle and bottom. It reads as a disabled overlay, not a moment. "Counting 4 votes" measures 2.9:1 on that grey (13px text needs 4.5:1). The light look comes from `.theme-light .pl-amb{opacity:.32}`, which changes the kit's `.ambient` from the group stylesheet (the spirit of KIT rule 2). The bottom 30% of the screen (y 610 to 870) is still empty in both themes. Fix: drop the light override, so light keeps the kit's clean paper. Ask the kit for a light `ambient` variant that tints only behind the stage and keeps the page at paper brightness (KIT REQUEST). Use `.t-2` for "Counting 4 votes" and check that it reaches 4.5:1. Move the stage down about space-8, so the cards' centre sits near 45% and the "Checking a table" line near 70%.
3. [minor] suggest (screens-plan.js:142-146) The selected Lantern House card's Cobalt ring is hidden behind the flush photo. The ring shows only around the body, so the card looks half selected. Fix: KIT REQUEST for `.card.sel` to draw its ring above flush media (an `::after` overlay with an inset ring).
4. [minor] all plan screens with `nav({collapses:false})` (invite, availability, suggest, vote-list, booking-tracker, re-plan) When the page scrolls, the non-collapsing nav gets no glass. The title and buttons then sit on top of the content: "Vote" lands on the voters line, and "Invite" lands on "Amani's crew". The kit only glasses `.scrolled .nav.collapses` (styles.css:121). Fix: KIT REQUEST to glass every nav on `.scrolled`. Or use `collapses:true` where the screen has its own title.
5. [minor] suggest (screens-plan.js:153) "Voting opens when picks close" is wrong. On the same Thursday, the vote list already has 4 of 5 votes. Spec 04 line 117 runs suggestions and votes in one open vote, and both close Fri 6pm. Fix: "Each person suggests 1 place. Picks and votes close Fri 6pm."
6. [minor] private-needs (screens-plan.js:109, 118-122) The callout "Only Tilly sees this… then forgets it" sits over the allergy rows too. But booking-tracker sends "1 severe nut allergy" to the venue, and the allergy stays on the profile. The privacy copy is not exact. Fix: add a footer to the allergies group: "The venue gets the allergy as a note, never your name."
7. [minor] crews (screens-plan.js:365-371) The Past plans rows open `booked`, which is this Friday's Saffron Yard pass. So tapping "Lantern House · Sat 22 Nov" shows the wrong plan. The Other crews rows open `crews`, which shows Amani's crew again. The Past plans subs wrap and leave "up" and "each" alone on a line. Fix: give past plans a recap target (or a KIT/core request for one), and give other crews a crew target that shows that crew. Shorten the subs to "Sat 22 Nov · 5 went".
8. [minor] plan-chat vs suggest (screens-plan.js:131, 407-408) The story clashes. In chat, Tilly says "I picked 2 places": Saffron Yard and Lantern House. On suggest, Saffron Yard reads "Kamau suggested". Fix: Tilly's chat card shows Lantern House and Mercato Verde, or the suggest row reads "Tilly added".
9. [minor] vote-list-error (screens-plan.js:227-228) The offline bar and the error state say the same sentence twice. There are two retry controls (Retry and Try again). Fix: keep the offline bar, and give the error state no body, or drop one of the two retries.
10. [minor] invite (screens-plan.js:54-61), round 1 #7, still open. Achieng's remove badge sits about 10px from the screen edge. "8 people · last plan 28 Nov" still wraps and leaves "Nov" alone. Fix as in round 1: end padding on `.pl-faces`, and the sub "8 people · 28 Nov".
11. [minor] plan-chat vs availability (screens-plan.js:411-414), round 1 #10, still open. Kamau's chat poll has settled 8:00 with 5 votes, while availability at the same hour shows Wanjiru and 1 more still waiting. Fix as in round 1.
12. [minor] vote-list (screens-plan.js:193), round 1 #11, still open. "Nudge" gives no hint of what it sends or of the push cap (decision 11). Fix: after a tap, "Nudged 1 person. They get one reminder."
13. [minor] styles-plan.css:104, :108, :73, :94, round 1 #12, still open and grown. `.pl-msg .bub-in`, `.pl-sys .ok`, `.theme-light .pl-amb` (on the kit `.ambient`) and `.pl-sheet{top}` (on the kit `.sheet`) change kit parts from the group stylesheet. Fix: use own wrapper classes, or list the variants as a KIT REQUEST.
14. [minor] invite-error, crews-error, plan-chat-error (screens-plan.js:392, 439, 466), round 1 #13, still open. "Try again" and "Tap to retry" have no target, so a tap does nothing. Fix: `plRetry(…, 'invite')`, `plRetry(…, 'crews')`, and a `data-go="plan-chat"` on the retry line.
15. [low] screens-plan.js:430 and :142, round 1 #15, still open. There is an inline `style="width:…"` on the chat skeletons, and `style:'height:150px'` on the suggest photo. The guard misses both. Fix: size classes.
16. [low] availability, re-plan, round 1 #16, still open. The selected choice's icon tile disappears into the tint (the clock tile on primary-soft), unlike the unselected cards. Fix: KIT REQUEST for a `choice({below})` slot, and a raised tile on selected choices.
17. [low] plan-chat (screens-plan.js:400), round 1 #17, still open. The composer offers "Running late" on Thursday, a day before the plan. Fix: "Share place" or "Photo".
18. [low] booking-tracker:279, suggest:132 There are lone words on a line: "ago." under "You asked 11 min", and "only" under "walk-in". Fix: "You asked 11 min ago" on its own line as `.fn`, or shorter copy ("KSh 900 · walk-in").
19. [low] .handover/g4plan-fix1.md The fix part ran as sonnet, medium. Repo CLAUDE.md rule 4 asks for Opus for design and feature builds. Fix: launch the next fix part as opus, high.
Tests: pass   (shoot.py rendered all 32 plan screen ids, light and dark; the board rendered 224 frames with no script error)
Verdict: fix needed

## Scores (light and dark looked at for every shot, and scrolled shots for the long screens)

| Screen | Score | Why |
| --- | --- | --- |
| invite | 9 | Calm: faces, search, three grouped lists, one filled button. Only the edge badge and a wrapped sub are left (10) |
| availability | 9 | Fixed: 5 faces match "of 5", Tilly's line is whole, and the card clears the nav. The third choice sits under the dock fade, as a scroll should |
| private-needs | 9 | Quiet, honest sheet. The privacy copy needs one line for the venue note (6) |
| suggest | 9 | The order now matches the copy, and "Suggest 1 place" leads. The selected ring is hidden on the photo (3), and the footer copy is wrong (5) |
| vote-list | 9 as a design | In by name only, 44pt votes, a clear tally. But it shows a place that a Can't removed as still in the vote (1) |
| vote-cant | 8.5 | Copy contradicts itself and the screen (1). Lock tone on a removal, an empty band, and two insets |
| deciding | 8.5 | Dark is good now: the fan clears the gutter and there is no footnote. Light is a flat grey wash with 2.9:1 text, and the bottom 30% is still empty (2) |
| booking-tracker | 9 | Honest "Book" step, readable timeline, two calm fallbacks |
| re-plan | 9 | Fixed: a t2 headline, a quoted reply, one Tilly line, and the button names the choice. A smaller dead band is left |
| crews | 9 | Fixed: shelf type, the crew action and live rows. Two row targets show the wrong thing (7) |
| plan-chat | 9 | Reads like Messages. The story timing and the chip are still open (8, 11, 17) |
| 21 state screens | 8.5 to 9 | Real copy and kit parts in both themes. Three retries still do nothing (14), and vote-list-error repeats itself (9) |

## Round 1 majors: fixed or not

| Round 1 major | Now |
| --- | --- |
| 1 Can't is the wrong kind | Partly. It is now a per-place "Can't go here" with place reasons, a count and the 2-place floor. But the place it removes stays in the vote, and the sheet contradicts itself (new major 1) |
| 2 deciding 7.5 | Partly. The fan clears the gutter, the footnote is gone and there is one line under the cards. Light mode is now a grey wash with failing contrast, and the bottom band is still empty (major 2) |
| 3 availability 8 | Fixed |
| 4 re-plan 8.5 | Fixed |
| 5 suggest 8.5 | Fixed |
| 6 crews 8.5 | Fixed as asked. The new row targets are imperfect (minor 7) |

## Audit 03 (plan part): blockers and majors

Every audit 03 blocker and major for these screens is fixed, except two. The Can't now exists but gives the wrong result (1). The deciding screen's "flat" and "empty" issues moved into light mode (2). The plan-chat header and pinned bar are still local glass (listed as KIT REQUEST by the builder).

## Checks run

- `CHROME=<wrapper adding --no-sandbox> python3 design/prototype-v2/shoot.py` with the 10 brief ids plus vote-cant, then the 21 state ids: 64 shots, all rendered with photos. I looked at every shot, light and dark. I also took scrolled shots of vote-list, suggest, crews, availability, invite and booking-tracker. Shots are not committed (restored with git checkout).
- Board: index.html loaded in headless Playwright Chromium. 224 frames, 0 page errors, 0 console errors.
- Links: every `go`, `back`, `data-go`, `gb` and `plRetry` target in screens-plan.js is one of the 112 screen ids. None is missing.
- `bash design/prototype-v2/check-kit.sh --list`: 0 hits for screens-plan.js and styles-plan.css on all 8 rules.
- Contrast on deciding-light, measured from the shot: "Counting 4 votes" is 2.94:1, and "Checking a table for 5…" is 5.2:1.
- Scope: `git diff --stat origin/main...oracle/g4plan` changes only screens-plan.js and styles-plan.css, plus the hand-overs and the round 1 report.
- Round earned (decision 144 (6)): the fix part quotes its Done-when, pastes its checks (shoot, guard, board, links) and gives a self-check with known limits. Yes.

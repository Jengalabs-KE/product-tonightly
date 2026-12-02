# Review: g6play, round 1

Reviewer: a fresh session that did not build this (opus, effort high). Branch reviewed: `oracle/g6play` at fb2f4bd, against `main` at 3b27c12 (the G0 kit commit 95f26ff is in its history).

Round: 1
Findings: 16
Blockers: 0
Majors: 5
1. [major] crew-board, screens-game.js:124-127 The no-shame rule can still be got round. The "Also out this month" rows show each person's counts ("2 nights out · 2 Takes", "2 nights out · 1 Take"), so the crew can rank the people off the podium. A to Z also puts Brian at the bottom with the fewest Takes. That is the exact "Brian is last" case MOTION-AND-PLAY.md:111 forbids. Fix: show no counts on these rows (name and face only, or one shared line such as "Out with the crew this month"). Keep numbers on the podium and in the crew total only.
2. [major] crew-board scores 8/10. Besides finding 1: "Together in December" and "Your crew's best month yet." sit on the 16px page edge (screens-game.js:128, inside `.pad`), while every group head above them sits at 32px, so the screen has two left edges. The stats block is styled unlike the groups around it, and the podium card has an empty band under "Up 2". Fix: put the stats inside `grp({head:'Together in December', foot:"Your crew's best month yet."})` so the heads line up, and tighten the podium card's bottom padding.
3. [major] stamp-earned scores 8/10. (a) The confetti is drawn frozen in shots: the CSS only hides its animation under `.shoot`, not the pieces themselves (styles-game.css:54-60; screens-game.js:16 says "frozen mid-fall in shots"). MOTION-AND-PLAY.md:75 says "Shots and Reduce Motion show the rest state", and confetti at rest has cleared. So the founder's preview shows loose debris, and when you scroll it slides under the X and Share buttons. This is the same fault the audit raised on the reactions burst. (b) The medal is a flat Cobalt disc with a stock building glyph and a dotted ring. It reads as an icon, not something earned, on the one screen meant to feel most valuable. (c) Share appears twice, in the nav and as the dock's filled button. Fix: add `body.shoot .gm-confetti{display:none}`. Give the medal a crafted rim and face using kit tokens (a two-tone ring and an engraved icon, not a glow), and wait for the kit's `stamp({size:'xl',shine:true})`. Drop the nav Share.
4. [major] challenges scores 8/10. The hero photo (`lantern2` under `scrim:'strong'`, screens-game.js:104) is about 60% empty dusk sky. In both themes the month's headline challenge reads as a murky grey-blue block. Tapping a challenge row does nothing (no `go`, no detail screen), though the audit moved "joined" "to the detail". "Done this year · 5 of 12" lists 2 Stamps and has no "See all". Fix: use a lit rooftop stand-in from photos.js with a lighter scrim at the top, link each row to a detail screen (or to Explore filtered for that challenge), and add "See all 5".
5. [major] feed-live scores 8/10. The main social feed prints "Counts are live and real" but its own numbers disagree. "12 friends out tonight" shows a face pile of 3 plus "+2" (`avStack` of 5 names with max 3, screens-game.js:183), which counts 5. The challenge card says "Kanzi Rooftop is 12 min away and new to you" (screens-game.js:192), but on stamp-earned you visited Kanzi Rooftop on 22 Nov (screens-game.js:82). This is the "buzz from real counts only" rule. Fix: show "+9", or pass the real count to the face pile. Name a rooftop the user has not visited in the challenge card.
6. [minor] drop, stamp-earned: The photos contradict the names. "Jazz on the Terrace" sits over an indoor lounge doorway with a "LOUNGE" sign, and "Skyline Terrace" (one of 3 rooftops) shows an indoor dining room with tablecloths. Fix: choose matching stand-ins from photos.js.
7. [minor] drop, feed-live, drop-wrapped: The times do not fit together. The status bar says 6:42, but the drop says "opened 5:02pm" and "Next drop … in 23h 58m" (that is the time from 5:02, not 6:42). Feed-live says the drop "Opens at 5pm · in 1h 12m" while the status bar says 6:42. Fix: make the copy agree with the status bar (for example "in 22h 18m"), or set the screen's status-bar time if the kit allows it.
8. [minor] motion.html:347-352 Stage 14 "Rank up" animates two ranked list rows, with Wanjiru visibly dropping from 1 to 2. The crew board has no ranked rows (it has a podium), and MOTION-AND-PLAY row 14 says "450 ms podium swap". Fix: animate the podium faces as the spec says.
9. [minor] process: Commit 889bc9d added 38 PNGs under design/prototype-v2/shots/ against the brief ("Do not commit shots/"). 4a15068 untracked them, but the blobs stay in history and reach main on a normal merge. Fix: squash-merge the group into main.
10. [minor] round-1 gate: The design brief and its "Done when" are not in the repo (no briefs/ file for g6play). GROUPS.md gives an exit rule (every screen 9 or above, no blocker or major) but no test per edge case, so I could not check this gate. The builder's checks with pasted output, and its self-check with known limits, are both in .handover/g6play-design.md. Fix: the orchestrator confirms that the launch brief had "Done when".
11. [minor] level, screens-game.js:216: "Write a Take +60" with the sub "+40 with a photo · double when Visited or Booked" does not say what the base is. Fix: "+20, or +60 with a photo; double when Visited or Booked" (or whatever the rule is), matching the chip.
12. [minor] reactions: The stars show 4.5, but the sub-scores are Drinks 5 · Vibe 5 · Value 3 (an average of 4.3). The "Reply" and heart count under comments are text actions under 44pt (the builder noted this). Fix: show 4.5 only if the overall rating is separate and say so, or show 4. Give Reply and the heart a 44pt hit area.
13. [minor] crew-board-empty: The empty state drops the This month / Last month / All time control, while the loading state shows it, so the layout jumps between states. Fix: keep the segment in all three states.
14. [low] streak: "3 Fridays in a row" sits beside "Any day counts, once a week". Fix: "3 weeks in a row", or keep Fridays and say once that Saturday counts.
15. [low] feed-live: "See all" (kit `shelfHead`) has a 50×22 hit area. This is kit-owned; listed under KIT REQUEST.
16. [low] drop: "Free · 14 min" does not say what the 14 min is. Fix: "14 min away".
Tests: pass   (shoot.py rendered all 16 shots of the 8 ids; I also rendered the 19 state ids and scrolled every main screen to its end, light and dark: no page errors; the board has 218 frames and no script error; the motion board has 14 stages and no script error)
Verdict: fix needed

## Scores

| Screen | Score | Why |
| --- | --- | --- |
| streak | 9 | Calm hero with one big number, week dots and a flame; one Cobalt next step; plain rules list; push cap stated. Only the Fridays/any-day wording. |
| stamp-earned | 8 | Good structure (proof trio, next Stamp, one filled button), but confetti is frozen in shots, the medal is a flat icon disc, and Share appears twice. |
| challenges | 8 | Rows are clean now (photo, title, one sub, bar), but the hero photo is murky and empty, rows lead nowhere, and "5 of 12" shows 2. |
| crew-board | 8 | The podium on one card is a big step up, but per-person counts rank the rest (Brian last), and the bottom section breaks the left edge. |
| drop | 9 | One hero card, Tilly's reason, one status line, one filled button, ambient photo in dark. Photo and times disagree with the copy (minors). |
| reactions | 9 | Instagram-grade Take: photo, sub-scores, kit reaction chips, honest social line, threaded comments, kit composer. |
| feed-live | 8 | One card style, one countdown line, full privacy line; but the live face pile and the challenge card contradict the "real counts" promise. |
| level | 9 | One scale (ring and band names), clear 7-day bars, one-colour earn list, honest limits. Base XP wording is unclear (minor). |
| states (19) | 9 | Kit skeletons, errors and empties; kind copy ("Your flame is safe"); a single filled primary where there is a next step. |

## Audit 03 (play part): blockers and majors

| Audit finding | Status |
| --- | --- |
| crew-board blocker: everyone ranked, Brian last, down arrows | Ranks and down arrows fixed; counts on the unranked rows still let you rank them (finding 1) |
| crew-board: grey slabs; top 3 twice | Fixed |
| streak: "2 of 3" vs 4 stages; Jacaranda snowflake, rainbow tiles | Fixed |
| challenges: 9 elements a row; Jacaranda reward; hero says progress twice | Fixed |
| drop: peel corner; 3 dock buttons; Jacaranda streak and card | Fixed |
| reactions: frozen burst | Fixed (hidden at rest and in shots). The same fault remains for confetti on stamp-earned (finding 3) |
| feed-live: four surfaces; countdown twice; privacy line cut | Fixed |
| level: two scales | Fixed |
| across: touch targets, type under 12px, Jacaranda as decoration, infinite loops | Fixed in the group's files (the 10px tab labels are the kit's) |

## Kit consistency

`bash design/prototype-v2/check-kit.sh --list`: 0 hits for screens-game.js and styles-game.css on all 8 rules. The only changed files are the group's 4 plus its hand-over. Inline styles left are data-driven only (confetti positions, bar heights, list Stamp size; that last one is a kit request). The KIT REQUESTs in the design hand-over are fair; add `.shelfHead .see` hit area (finding 15).

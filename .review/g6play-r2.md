# Review: g6play, round 2

Reviewer: a fresh session that did not build or fix this (opus, effort high). Branch reviewed: `oracle/g6play` at dbc87af, against `main` at 3b27c12 (the G0 kit commit 95f26ff is in its history).

Round: 2
Findings: 14
Blockers: 0
Majors: 1
1. [major] drop, screens-game.js:136 and :141 The drop scores 8/10 because its hero picture is wrong. The hero now uses the `sundowner` photo, which is the Afro House Sundowner at Lantern House everywhere else in the app (screens-ios.js:21 and :57, screens-discover.js:229, screens-web.js:17). The same event, "Jazz on the Terrace", uses `jazz` on Today (screens-ios.js:58), in Explore (screens-discover.js:226) and in this group's own "Live music, twice" row (screens-game.js:97). So one event has two pictures, and the drop shows another event's picture. The image itself (two speaker stacks glowing red against a sunset) does not read as jazz. The ambient behind it uses a third photo, `kanzi`, so in dark mode an orange hero card sits on a purple-magenta wash. The fix-1 hand-over agrees that it is "not a jazz band". Fix: use one photo key for both the hero and the ambient, and make it the event's own key (`jazz`), so the drop matches Today and Explore. If the `jazz` stand-in itself is wrong (round 1 found a "LOUNGE" sign in it), change that entry in photos.js through the orchestrator, so every screen updates together.
2. [minor] feed-live screens-game.js:188 vs reactions screens-game.js:162 Zara's Take shows "12m" with a New tag on Today. Tapping it opens the Take, which says "Yesterday", with comments from 20h and 19h ago. Fix: say "Yesterday" on the feed card and drop the New tag, or move the Take and its comments to minutes ago.
3. [minor] drop vs the shared data The drop says Jazz on the Terrace is tonight (Tue 2 Dec, 7:30pm) with "no booking needed". Explore lists the same event on "Fri 7:30pm" with "Free · book a table" (screens-discover.js:226), and ops lists it on Fri 5 Dec (screens-ops.js:311). Fix: make the copy agree with the shared event (for example a drop that is on tonight), or ask the orchestrator to align the Explore entry.
4. [minor] stamp-earned dark, styles-game.css:48 The medal's 6px `--bg` ring reads as a black cut-out on the warm ambient. Fix: keep only the hair ring in dark, or use a surface tone that sits on the ambient.
5. [minor] feed-live-error, screens-game.js:252 The copy says "Showing what was saved at 3:12pm", but the screen shows nothing saved, only the error. Fix: render the saved feed under an inline error banner, or change the copy to "Pull down to try again."
6. [minor] challenges-empty The empty state says "Four a month", but the loaded screen shows five this month (the big one plus 4 rows). Fix: "A big one and four more each month", or match the counts.
7. [minor] styles-game.css:84-86 `.gm-pod .a .av` writes box-shadow rules for the kit's `.av`. KIT.md rule 2 says local sheets never restyle a kit class. check-kit rule 6 misses it only because the selector starts with a local class. Fix: draw the rank ring on the local `.a` wrapper, or add a ring-tone option to the kit's `ringAv` (KIT REQUEST).
8. [minor] process, .handover/g6play-fix1.md The fixer looked at 4 of the 16 shots ("I looked at stamp-earned, crew-board, challenges-dark, drop-light"). The brief asks for every shot, light and dark. The drop hero problem (finding 1) shows in drop-dark, which was not looked at. Fix: the next fixer looks at every shot and every state, light and dark, and says so.
9. [minor] level, screens-game.js:217 (still open from round 1, #11) "Write a Take +60" with "+40 with a photo · double when Visited or Booked" still does not give the base XP. Fix: "+20, or +60 with a photo; double when Visited or Booked".
10. [minor] reactions (still open from round 1, #12) The stars show 4.5, but Drinks 5 · Vibe 5 · Value 3 averages 4.3. "Reply" and the comment heart are still text actions under 44pt. Fix: show the overall as separate and label it, or show 4. Give Reply and the heart a 44pt hit area.
11. [minor] crew-board-empty (still open from round 1, #13) The empty state drops the This month / Last month / All time control that the loaded and loading states show, so the layout jumps. Fix: keep the segment in all three states.
12. [low] styles-game.css:58 The comment still says confetti is "frozen in shots". Line 64 now hides it. Fix: "hidden at rest and in shots".
13. [low] streak (still open from round 1, #14) "3 Fridays in a row" sits next to "Any day counts, once a week". The sub "Saturday brunch keeps it too" helps, but the headline still counts Fridays. Fix: "3 weeks in a row".
14. [low] feed-live (kit-owned, still open from round 1, #15) The `shelfHead` "See all" hit area is 50×22. Fix: a kit hit area of 44pt (KIT REQUEST).
Tests: pass   (shoot.py rendered all 16 shots of the 8 ids. With Playwright I also scrolled every main screen to its end and rendered the 19 state ids and drop-wrapped, light and dark: no page errors and no console errors. The board has 218 frames and no script error, and the motion board has 14 stages and no script error.)
Verdict: fix needed

## Scores

| Screen | Score | Why |
| --- | --- | --- |
| streak | 9 | Large title, one hero number with week dots and a warm flame, one Cobalt next step, plain rule rows, a link to the board, push cap stated. Only the Fridays wording (low). |
| stamp-earned | 9 | The medal now has a two-tone rim and a recessed face, there is one XP tag and no frozen confetti, Share appears once, and the proof trio matches the names. The dark ring around the medal is heavy (minor 4). |
| challenges | 9 | A lit skyline hero with one line and a ring, rows with a chevron that lead to Explore, and "See all 5". Clean in both themes. |
| crew-board | 9 | Podium on one card, the rest A to Z with no counts, the crew total in a matching group, one left edge. The no-shame rule now holds. |
| drop | 8 | Structure is right (one hero card, Tilly's reason, one status line, one filled button, honest footer). But the hero shows another event's photo, which does not read as jazz, and the dark ambient comes from a third photo (major 1). |
| reactions | 9 | Instagram-grade Take: photo, sub-scores, kit reaction chips, a correct social count, one proof callout, threaded comments, kit composer. |
| feed-live | 9 | "12 friends out" now adds up (3 faces + 9), the challenge names an unvisited rooftop, the times fit 3:48, one card style, one countdown line. Only the Take's time differs from its detail (minor 2). |
| level | 9 | One scale (ring and band names), bars with the value on the tallest, a one-colour earn list, perks with honest limits. |
| states (19) and drop-wrapped | 9 | Kit skeletons shaped like each screen, kind error copy ("Your flame is safe"), one filled primary where there is a next step. The wrapped drop is calm, with an honest alert toggle. |

## Audit 03 (play part): blockers and majors

| Audit finding | Status |
| --- | --- |
| crew-board blocker: everyone ranked, Brian last, down arrows | Fixed. The rest show no counts, A to Z, and an up arrow only on your own place. |
| crew-board: grey slabs; top 3 twice | Fixed |
| streak: "2 of 3" vs 4 stages; Jacaranda snowflake, rainbow tiles | Fixed |
| challenges: 9 elements a row; Jacaranda reward; hero says progress twice | Fixed |
| drop: peel corner; 3 dock buttons; Jacaranda streak and card | Fixed |
| reactions: frozen burst | Fixed, and the same fault on stamp-earned's confetti is now fixed too |
| feed-live: four surfaces; countdown twice; privacy line cut | Fixed |
| level: two scales | Fixed |
| across: touch targets, type under 12px, Jacaranda as decoration, infinite loops | Fixed in the group's files. Reply and the comment heart are still text actions (minor 10). |

## Round-1 majors (from .review/g6play-r1.md)

| Round-1 major | Status |
| --- | --- |
| 1 crew-board counts rank the rest | Fixed |
| 2 crew-board two left edges | Fixed |
| 3 stamp-earned confetti, flat medal, Share twice | Fixed |
| 4 challenges murky hero, dead rows, no See all | Fixed |
| 5 feed-live counts disagree | Fixed |

## Kit consistency and rules

- `bash design/prototype-v2/check-kit.sh --list`: 0 hits for screens-game.js and styles-game.css on all 8 rules. One descendant rule on the kit's `.av` gets past the checker (minor 7).
- Files changed against main: only the group's 4 files (screens-game.js, styles-game.css, motion.html, MOTION-AND-PLAY.md) plus hand-overs and the round-1 report.
- Every `go`, `data-go` and `back` target in screens-game.js exists as a screen.
- Product rules: no Jacaranda outside `tillyLine`. Push copy matches MOTION-AND-PLAY #11 (1 alert a day, shared by the drop and the streak reminder). Counts on the feed now add up. No Maybe, Pass or Can't names appear. The privacy line reads "by area, never an exact spot".
- No anti-slop failures: no emoji as icons, no glows, no infinite loops, and the cards vary.

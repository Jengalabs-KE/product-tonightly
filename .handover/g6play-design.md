Status: finished
Model and effort I ran as: opus, medium

What I did: Rebuilt the 8 play and rewards screens on the shared kit (kitCard, callout, tag, statusText, reaction chips, ringProgress, stepBar, countdown, composer, li, grp, states), fixed every blocker and major in audit 03 (play part), and added 19 state screens (empty, loading and error for 6 main screens, plus the wrapped drop before 5pm).
The crew board no longer shames anyone: a podium of 3 on one card, everyone else unranked A to Z, an up arrow only on your own place. No Jacaranda outside Tilly, no glows, no infinite loops, captions 12px or larger, chips and buttons with 44pt hit areas.
The motion board now reads its easings from the tokens and uses the screens' own parts. MOTION-AND-PLAY.md is updated for the board, the drop and the states.

Files changed: design/prototype-v2/screens-game.js, design/prototype-v2/styles-game.css, design/prototype-v2/motion.html, design/prototype-v2/MOTION-AND-PLAY.md, .handover/g6play-design.md

Tests run and result:
- `python3 design/prototype-v2/shoot.py streak stamp-earned challenges crew-board drop reactions feed-live level` plus the 19 state ids: pass. 54 shots (27 screens, light and dark). I looked at every one, and at scrolled shots (scroll 560 and 1400) of the 8 main screens. Shots are not committed (see "What is left").
- `bash design/prototype-v2/check-kit.sh --list`, counts for my files:
  - Before (G0 main, 3b27c12): rule 1 px font 39 (styles-game.css) · rule 2 hex 1 (screens-game.js) + 5 (css) · rule 3 px radius 16 · rule 4 raw palette 6 (js) + 14 (css) · rule 5 inline style 61 (js) · rule 6 restyles a kit class 0 · rule 7 under 12px 6 · rule 8 0. Total 147.
  - After: 0 on every rule for screens-game.js and styles-game.css. Repo totals went from 152 · 17 · 95 · 65 · 540 · 31 · 27 · 0 to 113 · 11 · 79 · 45 · 479 · 31 · 21 · 0. The drop on each rule equals my files' old count, so nothing else moved.
- Board render: `chromium` is not installed in this container, so I ran the same command with `google-chrome` (the browser shoot.py picks): `google-chrome --headless=new --disable-gpu --virtual-time-budget=15000 --dump-dom file://$PWD/design/prototype-v2/index.html | grep -o 'class="fr ' | wc -l` gave **218** (109 screens × 2: 90 before + 19 new). I also checked with Playwright: board 218 frames, motion board 14 stages, no page errors.
- `git diff --stat origin/main HEAD` (main is still 3b27c12):
  ```
  .handover/g6play-design.md             |   5 +
  design/prototype-v2/MOTION-AND-PLAY.md |  30 ++-
  design/prototype-v2/motion.html        | 101 ++++----
  design/prototype-v2/screens-game.js    | 441 ++++++++++++++++++---------------
  design/prototype-v2/styles-game.css    | 321 ++++++++++--------------
  ```
  (This hand-over makes the first line longer.)

Self-check against the brief:
- Blockers and majors in 03 (play part), finding → change → screen id:
  | Finding | Change | Screen |
  | --- | --- | --- |
  | Blocker: everyone ranked, Brian last, down arrows | Podium of 3 on one card; "Also out this month" A to Z with no rank or XP; "Up 2" only on your own place; foot: "Only the top 3 get a place, so nobody comes last" | crew-board |
  | Major: grey podium slabs | Slabs removed: three faces with rank rings (gold, Cobalt, neutral) on one hero card | crew-board |
  | Major: top 3 shown twice | List holds only people outside the podium | crew-board |
  | Major: "2 of 3" against 4 stages | Tip rewritten: "Friday dinner is booked … when you go, the flame grows to 4", no stage counter | streak |
  | Major: Jacaranda snowflake, rainbow tiles | One-colour plainIcon rows; pause icon instead of snowflake | streak |
  | Major: 9 elements per challenge row | Photo, title, one sub ("2 of 3 · Explorer flair"), bar | challenges |
  | Major: reward text in Jacaranda | Reward folded into the sub in --text-2 | challenges |
  | Major: hero says progress twice, small text on photo | Title, one line ("Wanjiru, Kamau and 4,812 in Nairobi joined"), ring; strong scrim | challenges |
  | Major: peel corner | Removed; the reveal is motion #7 on the board | drop |
  | Major: 3 dock buttons | Filled "Add to a plan" + plain "Send to crew"; "Not for me" is in the ••• menu (noted in the footer) | drop |
  | Major: Jacaranda drop streak and drop card | Neutral tag "6 days in a row"; drop card is a kit card; wrapped tile Cobalt with white ribbon | drop, feed-live |
  | Major: frozen burst debris | Burst is hidden at rest and in shots; it plays once, live only | reactions |
  | Major: four surface treatments | One kit card style; colour only in small marks (Live tag, New tag, flame) | feed-live |
  | Major: countdown twice, boxed digits | One line: countdown("Opens at 5pm", "in 1h 12m") | feed-live, drop-wrapped |
  | Major: privacy line truncated | "Westlands 7 · Kilimani 3 · CBD 2" in full; the promise moved to the footer ("by area, never an exact spot") | feed-live |
  | Major: two level scales | Ladder by band name only (kit stepBar with locked steps); ring shows level 7, "1,240 of 1,500 XP", "260 XP to level 8" | level |
  | Major (across): touch targets under 44pt | gm-cheer and reaction pills are now kit chips (44 hit); buttons are kit btn (sm has a 44 hit); no 24px icon buttons | all |
  | Major (across): type under 12px | All 10 and 11px rules removed; week labels, bars and ladder use .cp (12) | streak, level, drop |
  | Major (across): Jacaranda as decoration | Only tillyLine (Tilly) uses it; confetti and bursts are Cobalt, green and amber | all |
  | Major (across): infinite loops | Flame flickers twice, Stamp shines once, confetti falls once and clears, drop wiggles twice; ring spin and pulse loop removed | streak, stamp-earned, feed-live, drop-wrapped |
  Minors also fixed: large title on streak; dead .gm-flame-n gone; confetti clipped to the Stamp area under the nav; one XP tag on the Stamp moment; faces as the lead of the "have it too" row; unlabeled 5/12 ring now "Done this year · 5 of 12"; corner badges gone; "5-week streak" gone; filter chips that were cut off removed (the segment is enough); "You" row fill gone; 3 coloured badges → one statusText line; stray 2% ring gone; trust markers down to one tag (Visited); "You, Wanjiru and 11 others" (13 counted right); heart icon for Yummy; "3 new" pill spaced 20px from the first card; level chip in the nav → flame count only; .gm-count gone; no bar on zero days, value on the tallest; one icon colour in "How you earn".
- check-kit counts lower, no local rule restyles a kit class: true (147 → 0 for my files; rule 6 was 0 and stays 0). Pasted above.
- Every screen renders in light and dark with no clipping or overlap: I looked at all 54 shots plus scrolled shots. Three bugs found that way and fixed: the comments list rendered empty (the kit's `li({top:true})` adds class `top`, and index.html hides `.top` in solo view); the dock covered the last rows on drop and Stamp earned; and `.layer` stopped those two screens scrolling.
- Empty, loading and error states: streak-empty, streak-loading, streak-error; challenges-empty, challenges-loading, challenges-error; crew-board-empty, crew-board-loading, crew-board-error; drop-empty ("No drop tonight", nothing passed the hours check), drop-loading, drop-error; feed-live-empty, feed-live-loading, feed-live-error; level-empty ("New to Kilimani"), level-loading, level-error; plus drop-wrapped (before 5pm). Loading screens use the kit skeleton; error screens use errorState, and tapping one goes back to the loaded screen.
- No dead links: I checked every data-go, go and back target in screens-game.js against the screen ids, and all of them exist: booked, challenges, crew-board, crews, drop, drop-wrapped, event, explore, feed-live, invite, level, me, new-plan, plan-chat, profile, reactions, seen, streak, take, tonight. The flows: Today feed → streak (flame chip) → crew board → Take; Today → wrapped drop → drop at 5pm → new plan or plan chat; Today → challenges → explore; Today → Zara's Take.
- Scores (my own, against the 9/10 bar):
  | Screen | Score | Why |
  | --- | --- | --- |
  | streak | 9 | Large title, one hero with the warm flame and 7 week dots, one Cobalt note with a real next step, calm one-colour rules, a link to the board |
  | stamp-earned | 9 | One medal (shines once), one XP tag, three places as proof, the next Stamp with a bar; confetti stays behind the medal |
  | challenges | 9 | Hero with one line and a ring, rows down to 4 elements, done Stamps in kit style, honest footer |
  | crew-board | 9 | Podium on one card, nobody ranked last, only your own up arrow, crew total "14 nights out" turns it collective |
  | drop | 9 | Hero card with Tilly's reason, one status line, one next-drop row, one filled button, ambient photo |
  | reactions | 9 | Clean Take, three kit reaction chips, correct social count, one proof callout, threaded comments, kit composer |
  | feed-live | 9 | One card style, the drop countdown once, a full privacy line, flame count in the nav, varied card content |
  | level | 9 | One scale (ring and band names), 7-day bars with the value on the tallest, one-colour earn list with XP tags |
- No file outside the list changed: true (diff above).
- Hand-over says Status: finished and is pushed: yes, this file.

KIT REQUEST:
- `.stamp` needs a `size` option (I draw list Stamps at 40 with an inline width and height) and a `shine` option. `gmMedal` (the 132px Stamp on its moment) is local and should become `stamp({size:'xl', shine:true})`.
- `li({top:true})` adds the class `top`, and index.html (`body.solo .top{display:none}`) hides it in solo view and in shots. Rename the class (for example `.li.at-top`). I used a local `gm-ctop`.
- `.chip.react.on b` (the count) stays muted on the soft Cobalt fill and nearly disappears. Give it `color:inherit`. Until then I put the count inside the label.
- `.gb.pill` lays its icon and label out as a grid, so the label drops under the icon. I used a glass chip for the flame count instead.
- `.layer` sets `position:relative` on `.main`, so a `.main.layer` screen cannot scroll. I dropped `layer` on drop and stamp-earned; the ambient photo still sits behind.
- `.gb.sm` (36) has no 44pt hit area, unlike `.chip` and `.btn.sm`.
- Play-only parts to move into the kit's play section when the kit is ready: gmFlame, gmWeeks, gmWrapped, gmMedal, gmConfetti, the podium (.gm-pod), the 7-day bars (.gm-bars), and the reaction burst (.gm-rx / .gm-burst).

Known limits:
- The light flame colour is lifted from --warning with oklch relative colour (`oklch(from var(--warning) …)`). It works in current Chrome and Safari 16.4+. Behind `@supports`, older engines fall back to plain --warning (a darker amber).
- Stamp earned is not linked from inside the group: it is the moment shown on the next app open (MOTION-AND-PLAY). Reach it from the board or from profile.
- "Reply" and the heart count under a comment are text actions inside the row, not 44pt buttons.

What is left or risky:
- My third commit added the 38 new state shots by mistake. The next commit untracked them, so the final diff carries no shots, but the PNGs sit in that one commit's history. The Mac re-shoots after merge.
- The 19 new screens appear in the Play and rewards group on the board, so the board count grows from 90 to 109 screens.

## Founder said
nothing

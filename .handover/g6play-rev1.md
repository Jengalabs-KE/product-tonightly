# Hand-over: g6play rev1 (review round 1)

Status: finished
Model and effort I ran as: opus, high
Branch: claude/g6play-rev1-a1-wk8bl6 (review only; no prototype file changed)

## Result

Verdict: **fix needed**. 16 findings: 0 blockers, 5 majors, 8 minors, 3 lows. Tests: pass. The full report is `.review/g6play-r1.md`.

Scores: streak 9, stamp-earned 8, challenges 8, crew-board 8, drop 9, reactions 9, feed-live 8, level 9; the 19 state screens 9.

The majors, in short:
1. crew-board: the "Also out this month" rows still carry per-person counts, so the crew can rank them, and Brian ends up at the bottom with the fewest Takes. That breaks the no-shame rule.
2. crew-board at 8: the bottom section breaks the page's left edge.
3. stamp-earned at 8: the confetti is frozen in shots, against the spec's own "shots show the rest state" rule. The medal is a flat icon disc, and Share appears twice.
4. challenges at 8: the hero photo is murky and mostly empty sky, the rows lead nowhere, and "5 of 12" lists only 2.
5. feed-live at 8: "12 friends out" shows a face pile that adds up to 5, and "Kanzi is new to you" contradicts your Kanzi visit on stamp-earned.

Every blocker and major from audit 03 (play part) is fixed, except the crew-board count leak and the confetti that is still drawn in shots.

## What I ran

- `python3 design/prototype-v2/shoot.py streak stamp-earned challenges crew-board drop reactions feed-live level`: 16 shots, all rendered. I looked at every one.
- Playwright: all 8 main screens scrolled to the end, plus the 19 state ids, light and dark. No page errors and no console errors.
- The board (index.html) has 218 frames and no script error. The motion board (motion.html) has 14 stages and no script error.
- `bash design/prototype-v2/check-kit.sh --list`: 0 hits for screens-game.js and styles-game.css.
- `git diff --name-only main...oracle/g6play`: only the group's 4 files and its hand-over changed.

## Round-1 gate (decision 144 (6))

- The builder's checks, with output, are in its hand-over: yes.
- The builder's self-check against the brief, with known limits: yes.
- A "Done when" brief with a test per edge case: not in the repo, so I could not check it (finding 10). The orchestrator should confirm it from the launch brief.

## KIT REQUEST (from this review)

- `shelfHead` "See all" needs a 44pt hit area (it measures 50×22 now).
- I support the design hand-over's requests, especially `stamp({size, shine})`, `li({top})` being hidden in solo view, and `.chip.react.on b`.

## Founder said

nothing

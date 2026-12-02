# Review: g6play, round 3

Reviewer: a fresh session that did not build or fix this (opus, effort high). Branch reviewed: `oracle/g6play` at 9106a2d, against `main` at 3b27c12. Round 3 reads only the fix since round 2: fix 2 (66be184, 71c7a6f, merge 9106a2d).

Round: 3
Findings: 3
Blockers: 0
Majors: 1
1. [major] .handover/g6play-fix2.md:12-17 Round 3 was not earned on the tests gate (decision 144 (6)). Fix 2 added a TypeScript file to the `@tonightly/tests` package, but ran only that one vitest file. It ran no lint and no typecheck, and pasted none. It also says "vitest not installed in this repo yet". That is wrong: vitest is a root devDependency and the package runs `vitest run` as its `test` script. And fix 2 looked at only the 2 drop shots, not all 16, though Done when asks for every shot. Round 2 raised the same gap for fix 1 (r2 #8). The code itself is fine: I ran lint, typecheck and tests for that package, and all three pass (output below). Fix: the hand-over only. Run `pnpm --filter @tonightly/tests run lint`, `run typecheck` and `run test` (or the CLAUDE.md turbo filter, where it runs). Paste the output. Look at every shot, light and dark, and say so. Correct the vitest line.
2. [minor] drop, screens-game.js:141 The r2 major is fixed as asked. The hero and the ambient both use `jazz`, so Jazz on the Terrace now has one picture across Today, Explore, Android, web and this group. But that stand-in now fills the 240px hero, so a red "LOUNGE" sign and an indoor doorway sit right under the title "Jazz on the Terrace". This is round 1's #6, now on the hero. Fix: swap the `jazz` entry in photos.js for a terrace music photo. Do it through the orchestrator, because photos.js is outside this group's files. Every screen then updates together.
3. [minor] tests/unit/drop-photo.test.ts The file is outside the group's file list in GROUPS.md (the 4 prototype files). Fix 2 says "tests/** is allowed", but nothing in the repo says so. The test also checks the source text, in a fixed 2,500-character slice after `screen('drop'`, so it breaks if the drop grows. Fix: the orchestrator confirms that fix briefs allow tests/**. Otherwise drop the file at merge. Later checks should render the screen, not grep its source.
Tests: pass   (`pnpm --filter @tonightly/tests run lint`: exit 0. `run typecheck`: exit 0. `run test`: 3 files, 24 of 24 passed. drop-photo.test.ts fails on the round-2 code (1 failed) and passes on the fix. Playwright rendered all 27 group ids, light and dark: 54 shots, plus the scrolled end of all 8 main screens. 0 page errors and 0 console errors. The board has 218 frames and no script error, and motion.html has no script error. `pnpm turbo run ... --filter='...[origin/main]'` could not spawn tasks in this container ("Exec format error"), so I ran the package scripts directly.)
Verdict: fix needed

## Earlier blockers and majors

| Finding | Status | Test |
| --- | --- | --- |
| r1 majors 1-5 (crew board counts and edges, stamp confetti and medal, challenges, feed counts) | Fixed (checked in round 2). Unchanged by fix 2, and the shots still match. | Shots of crew-board, stamp-earned, challenges and feed-live, light and dark, at rest and scrolled to the end |
| r2 major 1: drop hero is another event's photo; ambient is a third photo | Fixed. Line 136 (ambient) and line 141 (hero) both use `jazz`. Dark mode puts a warm hero on a warm wash. | drop-photo.test.ts fails before the fix and passes after. drop-light and drop-dark shots, at rest and scrolled |

Fix 2 broke nothing. It changed two photo keys and nothing else in the prototype. The feed-live drop card and drop-wrapped are unchanged.

## Round gate (decision 144 (6))

- Done when with a test per item: the brief now gives it (handover table, check-kit before and after, shoot.py, states, data-go list, scores, diff stat). Met.
- Builder ran the full tests and lint and pasted the output: not met (finding 1).
- Builder's self-check against the brief, with known limits: met (.handover/g6play-fix2.md).

## Done when, checked on the branch

| Item | Result |
| --- | --- |
| Audit 03 (play part) blockers and majors fixed | All fixed (see the round-2 table; nothing reopened) |
| check-kit counts lower, no local rule restyles a kit class | Hits in the group's files: before (main 3b27c12) 148 (styles-game.css 39+5+16+14+6, screens-game.js 1+6+61); after 0. The `.gm-pod .a .av` rule (r2 #7) still restyles the kit's `.av` and slips past the checker. It stays open as a minor. |
| Every screen renders, light and dark, no clipping or overlap | 54 shots plus 16 scrolled shots. I looked at every one. One dark loading shot drew the tab icons late at 1.5 s; at 4 s they render, so it was a timing artefact, not a defect. |
| Empty, loading and error states | streak, challenges, crew-board, drop, feed-live and level each have -empty, -loading and -error. drop-wrapped is the drop's before-5pm state. |
| No dead links | Every target is a screen: booked, challenges, crew-board, crews, drop, drop-wrapped, event, explore, feed-live, invite, level, me, new-plan, plan-chat, profile, reactions, streak, take, tonight |
| Every screen 9 or more | Yes (table below) |
| No file outside the list changed | The 4 group files, hand-overs and reviews, plus tests/unit/drop-photo.test.ts (finding 3) |

## Scores

| Screen | Score | Why |
| --- | --- | --- |
| streak | 9 | One hero number with week dots and a warm flame, one Cobalt next step, plain rule rows, push cap stated |
| stamp-earned | 9 | Crafted two-tone medal, one XP tag, proof trio, one filled Share, no frozen confetti |
| challenges | 9 | Lit skyline hero, clean rows with chevrons to Explore, "See all 5", honest rewards line |
| crew-board | 9 | Podium on one card, the rest A to Z with no counts, one left edge; the no-shame rule holds |
| drop | 9 | One picture for the event across the app, warm hero on a warm wash, Tilly's reason, one status line, one filled button. The stand-in's "LOUNGE" sign is a shared-photo minor (finding 2) |
| reactions | 9 | Photo, sub-scores, kit reaction chips, a correct social count, threaded comments, kit composer |
| feed-live | 9 | Counts add up, one card style, one countdown line, full privacy line |
| level | 9 | One scale, clear 7-day bars, one-colour earn list, perks with honest limits |
| 18 state ids and drop-wrapped | 9 | Kit skeletons shaped like each screen, kind error copy, one filled primary where there is a next step |

## Carried open from round 2 (not counted again; for OPEN-ITEMS.md)

Fix 2 left these alone, as its brief said. Minors: r2 #2 (Take "12m · New" vs "Yesterday"), #3 (drop date and booking vs Explore), #4 (dark medal ring), #5 (feed-live-error promises a saved feed), #6 (challenges-empty "Four a month"), #7 (`.gm-pod .a .av` restyles kit `.av`), #8 (shots looked at, now repeated in finding 1), #9 (level base XP wording), #10 (4.5 stars vs a 4.3 average; Reply and heart under 44pt), #11 (crew-board-empty drops the segment). Lows: #12 (confetti comment), #13 ("3 Fridays in a row"), #14 (shelfHead See all hit area, kit).

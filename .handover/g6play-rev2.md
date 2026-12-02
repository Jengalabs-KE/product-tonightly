# Hand-over: g6play rev2 (review round 2)

Status: finished
Model and effort I ran as: opus, high
Branch: claude/g6play-rev2-a1-0mzggt (review only; no prototype file changed)

## Result

Verdict: **fix needed**. 14 findings: 0 blockers, 1 major, 10 minors, 3 lows. Tests: pass. The full report is `.review/g6play-r2.md`.

Scores: streak 9, stamp-earned 9, challenges 9, crew-board 9, drop 8, reactions 9, feed-live 9, level 9. The 19 state screens and drop-wrapped score 9.

All 5 round-1 majors are fixed, and every blocker and major from audit 03 (play part) is fixed.

The one major:
1. drop scores 8. The hero uses the Afro House Sundowner photo (`sundowner`), while the same event, "Jazz on the Terrace", uses `jazz` on Today, in Explore and in this group's own challenge row. The picture of two speaker stacks does not read as jazz. The ambient behind it is a third photo (`kanzi`), so dark mode puts an orange hero on a purple wash. Fix: one photo key for both the hero and the ambient, the event's own `jazz`. If that stand-in is wrong, fix it in photos.js through the orchestrator.

The notable minors: the same Take reads "12m · New" on Today and "Yesterday" on its detail; the drop's date and booking copy disagree with Explore; the error state on Today promises a saved feed it does not show; one descendant rule restyles the kit's `.av` and gets past check-kit; and the fix-1 pass looked at only 4 of the 16 shots.

## What I ran

- `python3 design/prototype-v2/shoot.py streak stamp-earned challenges crew-board drop reactions feed-live level`: 16 shots, all rendered. I looked at every one, light and dark. Afterwards I restored shots/ with `git checkout`; no shots are committed.
- Playwright: I scrolled all 8 main screens to their end and rendered the 19 state ids plus drop-wrapped, light and dark, and looked at each one. No page errors and no console errors. I also took 2x close-ups of the Stamp medal and the drop hero.
- The board (index.html) has 218 frames and no script error. The motion board (motion.html) has 14 stages and no script error.
- `bash design/prototype-v2/check-kit.sh --list`: 0 hits for screens-game.js and styles-game.css.
- Every `go`, `data-go` and `back` target in screens-game.js exists as a screen.
- `git diff --name-only main...oracle/g6play`: only the group's 4 files, its hand-overs and the round-1 report changed.

## Round gate (decision 144 (6))

- Fix 1 pasted its checks with output and a self-check table with known limits: yes.
- Fix 1 looked at only 4 of the 16 shots, against the brief (finding 8).
- The "Done when" gate was raised in round 1 (#10) for the orchestrator to confirm. It is not in the repo, so I did not re-raise it.

## KIT REQUEST (from this review)

- A ring-tone option on `ringAv` (gold, Cobalt, neutral), so the podium can stop restyling `.av` (finding 7).
- Still open from earlier rounds: `stamp({size, shine})`; a 44pt hit area for `shelfHead` "See all"; the `li({top})` class being hidden in solo view; `.chip.react.on b`.

## Founder said

nothing

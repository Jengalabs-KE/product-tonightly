# pex40 chkz: hand-over

Status: finished
Model: opus (Opus 5.5), effort high
Kind: review (check 2, targeted check of fix2)

## What I did

- Read the fix (`git diff 32f8029b 3ce0c1e4`) and checked that the copy commit brought nothing beyond the fix1 tip (`git diff --stat 3b9fa2a 32f8029b -- packages` is empty).
- Ran the five tests the brief lists: all pass (78 and 78 tests, both typechecks clean, `cmp` silent).
- Attacked the new `locationOn` setting with a temporary test (deleted). I also took the fix out: the 4 new tests fail in each kit without it. I put the fix back, and `git status` was clean.
- Report: `.review/pex40-c2.md`.

## Result

- Round 2's major: Fixed. Ask 7 draws "Open till 02:00" then "9 minutes from you". The why sheet switch does not hide the distance reason.
- New: 1 minor (a forged or odd-case distance code gets past the location gate when personalisation is on), 2 lows (a prop note, and no story for the Ask 7 state).
- Check: 2, Fixed: 1, Still open: 0, Tests: pass.

## Founder said

(nothing)

# pfw2-rev: first review of PFW2 (motion and reduced motion)

Status: finished

Ran as: the model set in the brief, effort as set for the session. No helpers or sub-sessions.

## What changed
- `.review/pfw2-r1.md`: the review. 0 blockers, 0 majors, 8 minors. Tests: pass.
- This hand-over. No product code was changed, and the local merge was not pushed.

## Tests run
On the pfw2 branch (3b6e8417a) merged with `origin/main` (ee710824f):

```
 Test Files  64 passed (64)
      Tests  1100 passed (1100)
 Test Files  63 passed (63)
      Tests  1004 passed (1004)
```

- Type check and lint in `apps/web`: clean.
- First-screen check: `Budget kept.` 61 pages measured, 0 over 300.0 KB.

## Done when
- Branch merged locally with `origin/main`, not pushed: yes.
- Reviewed against group W2 and `design/MOTION.md`: yes.
- Looked for behaviour that changed or got worse: yes. Two small things did (findings 1 and 2).
- Diff tests, type check, lint and first-screen check run: yes.
- Report in `.review/pfw2-r1.md` with counts and "Tests: pass/fail" at the top: yes.

## Known limits
- Browser checks used Chromium and made-up data. No real phone, Safari, Firefox or real map tiles.
- `main` moved during the review. The tests, type check, lint and first-screen check were run again on the new merge. The browser checks were not.
- Today and collections were not seen with cards on them.

## What is left
- Decide whether to fix findings 1 (slow photo is a blank box) and 2 (pins on made-up streets when the map fails) before landing. Both are small.
- `/plans/<id>` is at 300.0 of 300.0 KB because of `main`, not this branch.
- This branch's own name also breaks decision 146.

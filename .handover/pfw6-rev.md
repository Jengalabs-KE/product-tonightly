# pfw6-rev hand-over: independent review of the venue pages motion work (group W6)

Status: finished

23 Dec 2026. Ran as: the model set in the brief, effort high. (Model names are left out of committed files; the model is given in the session's reply.) No helpers were started. Nilay typed nothing apart from the brief.

## What changed

- `.review/pfw6-r1.md`: the report. No blocker, no major, 5 minor. Verdict: fit to land.
- This file. No code was changed.

## Tests run

On a local merge of `main` (`f086470a8`) and the branch (`23196c3d6`), not pushed:

```
typecheck (apps/web)     exit 0
eslint (apps/web)        exit 0
Test Files  60 passed (60)    Tests  1052 passed (1052)    (web tests, part 1 of 2)
Test Files  59 passed (59)    Tests  953 passed (953)      (web tests, part 2 of 2)
Test Files  6 passed (6)      Tests  77 passed (77)        (venue pages only)
first-screen check       exit 0, Budget kept, 61 screens under 300 KB
```

Also in a real browser, next to a build of plain `main`: press, Reduce Motion, double tap, leaving a page, keyboard, the accessibility tree and how far the page moves.

## Done when

- **Pages it changes work:** yes, played. Nothing lost or sent twice.
- **Reduce Motion, keyboard, screen reader:** yes; the screen reader part from the accessibility tree, not a real reader.
- **Tests, typecheck, lint, first screen:** yes, above.
- **Merge conflicts:** none with `main`; none new with seven other branches.
- **Report written in the asked form:** yes.

## Known limits

- Chromium only. No Safari, no real phone, no real screen reader.
- The API was a stand-in with made-up answers.
- Findings 3 and 5 are by reading.
- The long checks were split into parts that ran side by side; the checks themselves ran one after another.
- The first commit of this file named the reviewed branch in full, and that name breaks the branch-name rule. It is gone from the file but stays in this branch's history. Land as a squash.

## What is left

- Finding 1 (the WhatsApp card's jump) is a one-line fix worth making before landing. The others can wait.
- The real-phone list in `pfw6.md` still stands. Add: tap "Photos" in the checklist on a slow line on an iPhone, and see where the page ends up.

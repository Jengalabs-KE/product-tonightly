Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the two majors in .review/p5kit-r1.md. Web Sheet now keeps onClose in a ref and runs its focus/Esc effect on [open] only. Take card (web and native) no longer overrides the button name, so the name is its content: author, place, time, stars, criteria, review text.
Files changed: packages/ui-web/src/v2/{cards,structure}.tsx, packages/ui-native/src/v2/cards.tsx, packages/ui-web/test/v2.test.tsx, packages/ui-native/test/v2.test.tsx, both v2 snapshot files (Take/Today stories lost the aria-label), .handover/p5kit-fix1.md

| Finding | Change | Test |
|---|---|---|
| Major 1 web Sheet focus | onCloseRef; effect deps `[open]` | "keeps focus in a field when the parent re-renders" and "Esc calls the latest onClose" (web). Failed before, pass after. |
| Major 2 Take card name | removed aria-label on the button (web, native) | "Take card accessible name" (web and native): button name contains author, place, time, "4.5 out of 5 stars", criteria, text. Failed before, pass after. |

Tests run and result (all pass):
- tokens: typecheck ok; test 2 files, 9 passed
- ui-native: typecheck ok, lint ok; test 7 files, 495 passed
- ui-web: typecheck ok, lint ok; test 6 files, 444 passed
No new dependency.

Self-check against the brief:
- Each major has a fix and a test: table above; tests shown failing with src reverted, passing with it.
- No file outside the list changed: only packages/ui-web, packages/ui-native and .handover touched.
- Hand-over says finished and is pushed.

Known limits: Plan card and photo card labels (the "smaller" part of major 2) and all minors/lows were left alone, as the brief says majors only. Native Sheet has no web-style effect, so not changed. Native test runs on react-native stubs in jsdom, not a real screen reader.
What is left or risky: the plan card still hides "Saffron Yard is leading" from its label; the minors 3 to 13 remain.

## Founder said
nothing

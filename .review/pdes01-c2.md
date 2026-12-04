# pdes01: targeted check 2 (fix2b, after review round 2)

Check: 2
Fixed: 1
Still open: 0
Tests: pending

Scope: round 2, finding 1 (major), the v1 button spinner hidden for good under Reduce Motion.
Read: `git diff 39d2a598 b0ced295 -- packages/` (kit.css +2 lines, systemRules.test.tsx +10 lines).
This first version is from reading the code. Test run and Chromium check follow.

## Answers

1. Cascade under Reduce Motion: two `!important` animation rules match the v1 spinner, `.tn-root *` (0,1,0)
   and the new `.tn-root .tn-btn .tn-spinner` (0,3,0). Same origin and importance, so the new one wins on
   specificity, whatever the order. The base rule `.tn-btn .tn-spinner` is not important and loses. v2.css and
   apps/web globals.css hold no `!important` and no rule for `.tn-spinner`. Result: only `tn-show`, so opacity
   goes 0 to 1 at 300 ms and the ring does not spin. (Chromium check: pending.)
2. Without Reduce Motion: the new rule sits inside `@media (prefers-reduced-motion: reduce)`, so nothing changes;
   `.tn-btn .tn-spinner` still has opacity 0, `tn-spin` and `tn-show` at 300 ms.
3. Side effects: the selector needs `.tn-btn` and `.tn-spinner`. The v2 spinner is `.p2 .btn .spinner`, so it is
   not touched. Button.tsx renders `.tn-spinner` only while loading; Buzz's `.tn-btn` link has no spinner. Every
   other animation under `.tn-root` keeps `animation: none !important`.
4. Test without the CSS line: the block regex still finds the reduce block, but the inner rule match returns "",
   so `toMatch(/animation: tn-show .../)` fails. (Scratch run: pending.)
5. Build: `scripts/copy-css.mjs` writes `dist/styles.css` as tokens.css + kit.css verbatim, so the rule ships.

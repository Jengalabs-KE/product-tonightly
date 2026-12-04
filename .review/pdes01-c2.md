# pdes01: targeted check 2 (fix2b, after review round 2)

Check: 2
Fixed: 1
Still open: 0
Tests: pass

Scope: round 2, finding 1 (major), the v1 button spinner hidden for good under Reduce Motion.
Read: `git diff 39d2a598 b0ced295 -- packages/` (kit.css +2 lines, systemRules.test.tsx +10 lines).
Tests: `vitest run test/systemRules.test.tsx test/play.test.tsx test/snapshots.test.tsx` in packages/ui-web:
3 files, 136 tests passed. Nothing had to be built first.
Chromium: a scratch page (script outside the repo) with tokens.css + kit.css + v2.css, a `.tn-root` holding a
`.tn-btn` with a `.tn-spinner`, a loose `.tn-spinner`, a `.tn-scrim` and a v2 `.p2 .btn .spinner`. Read at 0 ms,
700 ms and 950 ms, with `reducedMotion` set to `reduce` and to `no-preference`, on the fixed CSS and on the same CSS
with the two fix lines taken out.

## Answers

1. Fixed in the real cascade. Two `!important` rules match the v1 spinner under Reduce Motion: `.tn-root *` (0,1,0)
   and the new `.tn-root .tn-btn .tn-spinner` (0,3,0). The new one wins on specificity. v2.css and apps/web
   globals.css have no `!important`. Chromium, reduce: animation-name `tn-show`, opacity 0 at start, 1 at 700 ms,
   transform `none` at 700 ms and 950 ms (still ring). Without the fix lines: opacity 0 at 700 ms, name `none`.
2. Unchanged without Reduce Motion. The new rule sits inside the reduce block. Chromium, no-preference: name
   `tn-spin, tn-show`, delays `0s, 0.3s`, opacity 0 then 1, transform changes between 700 and 950 ms (spinning).
   This is the same with and without the fix lines.
3. No side effects. The selector needs `.tn-btn .tn-spinner`, so the v2 `.spinner` is not matched. Button.tsx
   renders the spinner only while loading. Buzz's `.tn-btn` link has no spinner. The loose spinner and the scrim
   keep `animation: none` under reduce, the same as before the fix.
4. The test catches it. With the fix lines taken out, the inner rule match is "", so
   `toMatch(/animation: tn-show 0s linear 300ms forwards !important/)` fails (shown in a scratch run of the same
   regexes). The builder also says the case failed on the old CSS.
5. The built stylesheet carries it. `scripts/copy-css.mjs` writes `dist/styles.css` as tokens.css + kit.css,
   unchanged, so the new rule ships.

## Note (not caused by this fix, not counted)

A v2 button spinner placed inside `.tn-root` stays at opacity 0 under Reduce Motion: `.tn-root *` with
`!important` cancels v2's `p2-show`. Chromium shows this with and without the fix lines, so the fix did not cause it.
No apps/web page loads v2.css today, so no user sees it now. If the v2 kit ever renders inside `.tn-root`, give
`.tn-root .p2 .btn .spinner` its own `animation: p2-show 0s linear 300ms forwards !important` in the same
reduce block.

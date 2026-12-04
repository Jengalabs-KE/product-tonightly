# Hand-over: pdes02 chkm (targeted check 3 of the fixm merge fix)

Status: finished
Model and effort: opus, high.
Branch: claude/pdes02-chkm-a1, from origin/oracle/pdes02 at c17e87fb.
Report: `.review/pdes02-c3.md` (Check: 3, Fixed: 3, Still open: 0, Tests: pass).

## What I found

- The fixm part resolved all three app.json conflicts correctly: `com.jengalabs.plansy` on iOS and Android, main's B36
  adaptive icon (`adaptive-icon.png` on `#2457F5`), main's Cobalt light splash. pdes02's iOS dark icon and splash
  `dark` block survived. Nothing else main had in app.json was lost.
- The four B36 PNGs (`icon.png`, `adaptive-icon.png`, `favicon.png`, `splash-icon.png`) are byte for byte main's.
- The test change keeps testing the change; the only loosening (8 to 7 paths) is the exact merged count.
- `apps/web/app/icon.svg` renders to the same picture as B36 `icon.png` (96 edge pixels differ). `icon-dark.png` has the
  same glyph geometry.
- B36 fit points, none a blocker or major:
  1. minor: light splash now shows B36 art at `imageWidth` 120, not main's 160 (about 25% smaller). Nilay picks.
  2. low: dark splash mark is 480 px with less padding than B36's 512 px light mark, so it is about 5% bigger.
  3. low: `adaptive-icon-foreground.png` and `-background.png` are unused, differ from B36, and are still tested.
  4. low: wordmark p hole r15 against icon r13. True, but it is the brand v2 wordmark itself, not drift.
  5. minor: `scripts/render-icons.mjs` would overwrite B36 art and put a Cobalt mark on the Cobalt splash. main's copy
     is no safer. Do not run it until it is updated or retired.

## Tests

Mobile test 45 files / 690 tests pass; mobile typecheck and lint pass; web `brand-assets.test.ts` 25 tests pass.
Full suite, CI and the render script were not run.

## Files I changed

`.review/pdes02-c3.md` (new), `.handover/pdes02-chkm.md` (new). Nothing else. Report only; nothing fixed.

## Founder said

Nothing.

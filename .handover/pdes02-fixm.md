Status: finished
Model and effort I ran as: sonnet, medium
What I did: Resolved the three conflicts in apps/mobile/app.json (main's bundle ID, adaptive icon and Cobalt splash colour; kept pdes02's iOS dark icon and splash dark block).
Updated brand-assets.test.ts to the merged values and added the conflict-marker and bundle-ID case. No image was touched; main was not merged.
Files changed: apps/mobile/app.json, apps/web/src/consumer/test/brand-assets.test.ts, .handover/pdes02-fixm.md
Wiring files touched: none
Tests run and result:
- app.json JSON check: pass ("app.json ok")
- pnpm --filter @tonightly/mobile test: pass, "Test Files 45 passed (45), Tests 690 passed (690)" (after building workspace packages and contracts; before that, 3 files failed only because `@tonightly/contracts` was not built)
- pnpm --filter @tonightly/mobile typecheck: pass (no errors)
- pnpm --filter @tonightly/mobile lint: pass (eslint, exit 0)
- pnpm --filter @tonightly/web exec vitest run src/consumer/test/brand-assets.test.ts: pass, "Tests 25 passed (25)"
- pnpm --filter @tonightly/web typecheck: pass
- expo config --type public --json: resolves, no error. icon ./assets/icon.png; ios {bundleIdentifier com.jengalabs.plansy, supportsTablet true, icon light ./assets/icon.png / dark ./assets/icon-dark.png}; android {package com.jengalabs.plansy, adaptiveIcon {foregroundImage ./assets/adaptive-icon.png, backgroundColor #2457F5}}; web.favicon ./assets/favicon.png; splash {backgroundColor #2457F5, image ./assets/splash-icon.png, imageWidth 120, dark {#17181C, ./assets/splash-icon-dark.png}}
- git diff --stat 5e3a041b..HEAD: only app.json, brand-assets.test.ts and this hand-over; no PNG changed.
Assets compared with B36:
- icon-dark.png: matches the B36 glyph shape (same P and hole, same position); differs only in colour by design: night gradient #17181C-ish with a #6690FF mark. Kept as ios.icon.dark.
- splash-icon-dark.png: matches the glyph (480 x 480, #6690FF P on transparency); right for the dark #17181C splash. Kept.
- adaptive-icon-foreground.png: white P on transparency, same glyph; no longer named in app.json (main's adaptive-icon.png is used). Stale, left in place.
- adaptive-icon-background.png: Cobalt gradient (4F7DFF to 1E4FE6), no longer named; app.json uses flat #2457F5. Stale, left in place.
- apps/web/app/icon.svg: matches the B36 icon: same gradient #4F7DFF to #1E4FE6, sheen, white P, hole r13 centred at the same spot as icon.png.
- Share cards (logo.ts, card.tsx; drew the site card with CARD_OUT outside the repo): the P glyph and the "plansy" name match, #6690FF on night. One difference: the wordmark P hole in logo.ts is r15 at y27 (centre 42), the icon hole is r13; a tiny size difference, not changed (off my list).
- Page titles (apps/web/app/layout.tsx): "Plansy: plans with your people", template "%s · Plansy", name Plansy. Matches.
What scripts/render-icons.mjs would now do: it would overwrite icon.png, favicon.png and splash-icon.png (main's B36 art, and splash-icon.png would go back to 480 x 480 with a Cobalt-on-paper mark) plus icon-dark.png, splash-icon-dark.png, adaptive-icon-foreground.png and -background.png. It does not list adaptive-icon.png, so that file would stay main's and become the odd one out. Do not run it until it is updated.
Splash #2457F5 and the Android adaptive icon (adaptive-icon.png on flat #2457F5) now differ from the earlier pdes02 spec ("paper #F5F6F8 in light", separate foreground and background layers). I kept pdes02's top-level backgroundColor #F5F6F8, imageWidth 120 and dark splash block.
Self-check against the brief:
- app.json parses, no markers: JSON check pass, and the new test case passes.
- Bundle ID and package com.jengalabs.plansy: expo config output and the new case; plansy-build test is in the 45 passing mobile files.
- icon, adaptiveIcon, favicon, light splash colour and image are main's: brand-assets.test.ts cases pass.
- Every asset path exists: that case passes (7 path matches, count lowered from 8 because the two adaptive layers are gone).
- expo config resolves: output above.
- Three B36 PNGs and all images unchanged: diff stat above.
- Differences listed: see Assets compared.
- Mobile tests, typecheck, lint pass: output above.
Known limits: The test for splash-icon.png checks size 512 x 512 and alpha only, not the pixel colours. I changed the "at least 8 asset paths" count to 7 on purpose.
What is left or risky: Stale unused files (adaptive-icon-foreground.png, adaptive-icon-background.png) and render-icons.mjs, which needs updating before anyone runs it (outside my file list; change needed: add adaptive-icon.png and splash-icon.png 512 size to it, drop the two adaptive layers, or delete it). The wordmark hole r15 versus icon hole r13 in logo.ts is a minor mismatch.

## Founder said
nothing

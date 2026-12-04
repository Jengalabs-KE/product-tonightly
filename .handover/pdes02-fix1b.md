Status: finished
Model and effort I ran as: sonnet, medium
What I did: Built the web and mobile web apps, shot the five card routes, seven drawn cards, web `/` at six sizes, the phone web build at three sizes, and five asset previews.
Saved all as JPEG under 150 KB in `docs/design/fix-2026-12-04/pdes02/` with a README that lists each file and every NOT SHOT item.
No source file changed.
Files changed: docs/design/fix-2026-12-04/pdes02/** (29 files: 12 card JPEGs, 6 web, 3 phone, 5 asset-preview, 1 icon render, README.md, shoot.mjs), .handover/pdes02-fix1b.md
Wiring files touched: none
Tests run and result:
- pnpm --filter @tonightly/web exec vitest run src/consumer/test/brand-assets.test.ts: pass. "Test Files 1 passed (1)", "Tests 24 passed (24)"
- pnpm --filter @tonightly/web typecheck: pass (tsc --noEmit, no output)
- pnpm --filter @tonightly/web build: pass (ran in step 3; no source changed after)
- Mobile and web lint/test: not run, no source or mobile file changed.
Self-check against the brief:
- Five card routes: curl gave 200 image/png 1200 x 630 for all five; I looked at each JPEG: v2 wordmark, no moon, no orange, no "tonightly", no all-caps.
- Drawn cards: CARD_OUT run saved real-data, no-photo, 60-character name and photo cards (drawn-*.jpg), all viewed.
- Web `/` shots: 1440 light/dark, 393 light/dark, 390 light, 320 light exist. shoot.mjs printed title "Plansy: plans with your people" for all six.
- Phone shots: 393 light, 393 dark, 320 light exist and were viewed.
- Icon and splash: previews are named asset-preview-*; real device shots are listed NOT SHOT in the README.
- Sizes: `find ... -name '*.jpg' -size +150k` printed nothing (largest is about 108 KB).
- Hand-over pushed with Status: finished.
Known limits:
- NOT SHOT: iOS home-screen icon light; iOS home-screen icon dark; Android home-screen adaptive icon; native splash light; native splash dark; simulator phone shots at 393 and 320. Reason: no simulator or emulator in this Linux container; the Expo web build has no native splash or home screen.
- NOT SHOT: browser tab strip. Title and icon href recorded as text; the served icon.svg is rendered as a picture.
- The dark splash and iOS dark icon are still only seen as composites of the asset files, not on a device.
What is left or risky:
- Defect outside my file list (not changed): web `/` still shows the old brand in the header (`apps/web/src/consumer/components/Logo.tsx`, `Nav.tsx`): "tonightly" wordmark with moon bubble, orange hero moon-bubble illustration, all-caps orange date line, "Ask Tilly". The spec's acceptance for cards, icon and title still holds. A reviewer should decide whether the home page is another group's work.
- Phone welcome screen still says "Tonight, sorted." with the old sunset illustration (mobile screens, not in my list).
- Mobile build logs "Release build is missing EXPO_PUBLIC_PRIVACY_URL, EXPO_PUBLIC_WEB_URL" (build setting, not a screen defect).
- The 8 minors and lows from review round 1 were not touched, as instructed.

## Founder said
nothing

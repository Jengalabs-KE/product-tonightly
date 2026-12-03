Round: 1
Findings: 7
Blockers: 0
Majors: 0
1. [minor] apps/mobile/app.json:11 The root `backgroundColor` is still the v1 Night purple `#2A2140`. It is the window colour behind the app on Android and the root view on iOS, so it can flash purple between the Cobalt splash and the first screen, and it is not a brand v2 colour. Suggested fix: set it to a v2 value (Paper/white, or `#2457F5` to match the splash) in a follow-up; this commit did not change it.
2. [minor] apps/mobile/app.json:26 The Android adaptive icon background is flat Cobalt `#2457F5`, while the iOS icon and `brand/v2/logo/LOGO.md:44` use the Cobalt gradient `#4F7DFF` to `#1E4FE6` as the background layer. Android and iOS icons will look slightly different. Suggested fix: add `adaptiveIcon.backgroundImage` with a 1024 gradient PNG, or record in LOGO.md that Android uses flat Cobalt.
3. [minor] apps/mobile/assets/adaptive-icon.png (used at apps/mobile/app.json:25) The glyph is 44% of the canvas height; `brand/v2/logo/LOGO.md:44` says about 52%. It is safely inside the 66 dp safe zone (furthest pixel 28.2 dp from centre, limit 33 dp), so this is a size and doc mismatch, not a clipping risk. Suggested fix: either scale to about 52% (furthest point would be about 31 dp, still inside) or change LOGO.md to 44%.
4. [minor] apps/mobile/app.json:32 The web favicon is the full icon tile (gradient square with the white p). `brand/v2/logo/LOGO.md:37` and `:57` say the favicon is the bubble p alone (`plansy-mark.svg`). Suggested fix: export `plansy-mark.svg` at 48 px on transparent, or note in LOGO.md that the tile is the favicon.
5. [low] apps/mobile/app.json:10 Brand v2 ships an iOS dark-appearance icon (`brand/v2/logo/plansy-icon-dark.svg`, LOGO.md:40), but `ios.icon` has no dark variant and Android has no `monochromeImage` for themed icons. Suggested fix: wire both in a later step.
6. [low] apps/mobile/app.json:40 The splash has no `dark` variant although `userInterfaceStyle` is `automatic` and tokens.json names Night `#17181C` for "splash at night". Suggested fix: add `dark: { backgroundColor: "#17181C" }` (with the Cobalt 400 or white mark) if the dark splash is wanted.
7. [low] apps/mobile/src/shell/__tests__/plansy-build.test.tsx:1 No test covers the new asset wiring (files exist, adaptive foreground set, icon has no transparency). Suggested fix: add one small test that reads app.json and checks each referenced asset exists.

Step 2 answers:
- Scope: `git diff origin/main...7eec42b` touches exactly `apps/mobile/app.json` and the four images under `apps/mobile/assets` (icon.png, adaptive-icon.png new, splash-icon.png, favicon.png). Nothing outside scope changed.
- App ID: `ios.bundleIdentifier` (app.json:13) and `android.package` (app.json:17) are still `app.tonightly.dev`. The app.json diff only adds `adaptiveIcon.foregroundImage` and changes two background colours from `#2A2140` to Cobalt `#2457F5`; no permission, plugin, scheme or ID changes behaviour.
- Image slots:
  - icon.png: 1024 x 1024 PNG, RGB with no alpha, full bleed, square corners. Suits the iOS App Store (no transparency allowed) and Expo's icon. Pixel match against `brand/v2/logo/plansy-icon.svg` rendered at 1024: mean difference under 0.5 of 255 per channel (anti-aliasing only).
  - adaptive-icon.png: 1024 x 1024 PNG, RGBA, transparent background, white glyph centred (bbox centre 0.500, 0.497). Furthest glyph pixel is 26.1% of the width from centre, inside the 30.6% safe radius (66 of 108 dp). Glyph shape matches the master mark (0.6% edge pixels differ, anti-aliasing).
  - splash-icon.png: 512 x 512 PNG, RGBA, transparent, white glyph filling 93% of the height. At `imageWidth` 160 it has enough pixels for 3x screens (480 needed). Shape matches the mark (0.5% edge pixels differ).
  - favicon.png: 48 x 48 PNG, opaque, the full icon tile; matches the master scaled to 48 (mean difference under 1 of 255). See finding 4 for the mark-alone rule.
  - Colours: `#2457F5` is Cobalt 600 from `brand/v2/tokens.json`; the icon gradient matches `color.gradient.cobalt`.
Tests: pass
Verdict: minors only

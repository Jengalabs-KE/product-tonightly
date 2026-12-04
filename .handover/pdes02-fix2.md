Status: finished
Model and effort I ran as: sonnet, medium
What I did: Built `apps/web`, ran `next start -p 5180`, and shot the five card routes and `/` at six sizes (headless Chromium); drew the real-data cards through the test; made previews of icons and splash.
Added 22 JPEGs (all under 150 KB) and a README to `docs/design/fix-2026-12-04/pdes02/`, and a file-list test (3 cases) in `brand-assets.test.ts`. No product code changed.

Files changed:
- docs/design/fix-2026-12-04/pdes02/README.md and 22 `.jpg` files (new)
- apps/web/src/consumer/test/brand-assets.test.ts (3 new test cases)
- .handover/pdes02-fix2.md

Wiring files touched: none

Tests run and result:
- `pnpm --filter @tonightly/web exec vitest run src/consumer/test/brand-assets.test.ts`: pass. `Test Files  1 passed (1)`, `Tests  27 passed (27)`.
- `pnpm --filter @tonightly/web typecheck`: pass (no errors).
- `pnpm --filter @tonightly/web lint`: pass (no output).
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false` and `pnpm --filter "@tonightly/web^..." run --if-present build`: pass. `pnpm --filter @tonightly/web build`: pass.

Self-check against the brief:
- Five card routes each have a JPEG, plus no-photo, 60-character and photo layouts: files `card-live-*` (5) and `card-render-*` (6); test "every expected picture and the README exist". I looked at the site card, the 60-character invite and the photo card: v2 wordmark, grey-950, no moon, no orange, no "tonightly", no all-caps; the 60-character title ends in an ellipsis on two lines.
- `/` shots at 1440 light and dark, 390, 393 light and dark, 320 light: six `page-live-home-*` files, same test.
- Title: `document.title` = "Plansy: plans with your people". Icon links on `/`: one, `href=http://localhost:5180/icon.svg?...`, `type=image/svg+xml`, `sizes=any`. No manifest link.
- Splash light and dark, and iOS light, iOS dark and Android icon: five `*-preview-*` files (see limits). Test lists them.
- Every picture is a JPEG under 150 KB: test checks the `ffd8ff` header and size (largest is 127,664 bytes).
- No product code changed: `git diff --stat 310c5c2..HEAD` lists only the docs folder, `brand-assets.test.ts` and the hand-over.
- Part-Token on every commit; pushed.

Known limits:
- Live routes: the five `card-live-*` files are real routes, but with no API running they all give the fallback card (the place, event and both invite routes look like the site card, with the footer-style words). The real-data layouts (`card-render-*`) are test renders through `renderCard`, not routes. The photo card uses the app icon as a stand-in photo.
- Not seen on a device or simulator: splash light and dark, iOS icon light and dark, Android adaptive icon. These are `*-preview-*` renders of the asset files on the `app.json` colours (iOS tile rounded, Android masked to a circle, splash mark at 120 pt). They are not the acceptance shot. No simulator or Expo web build was available or tried in this cloud container. The dark iOS icon and dark splash are therefore still only verified from `app.json` plus these previews.
- The browser tab is not in a picture (a headless shot has none); only the text evidence above.
- The 390 shot is 390 × 844.

What is left or risky:
- Real fault seen in the `/` shots, not fixed (not my files): the page body still shows the old "tonightly" logo, the moon speech bubble hero, orange and purple, "Ask Tilly" and "What's on tonight?". The title and icon are Plansy; the body is not. fix1 listed this as not in scope. Someone needs to own it.
- A listings outage banner shows ("We can't reach our listings right now") because no API ran.
- A real simulator or Expo web shot of splash and icon is still wanted for the spec's acceptance line.

## Founder said
nothing

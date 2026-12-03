Status: finished
Model and effort I ran as: sonnet, high
What I did: Rendered the Plansy v2 app icon (light, dark), Android adaptive layers, splash mark (light, dark) and favicon from `brand/v2/logo/`, and wired them into `app.json` and `apps/web/app/icon.svg`.
One share card layout (Figtree, v2 wordmark, grey-950, "Everyone's in." footer) now draws the plan, party, place, event and site cards. Page titles, theme colours and metadata say Plansy.
Added `brand-assets.test.ts` (24 tests) for every "Done when" line.

Files changed:
- apps/mobile/app.json
- apps/mobile/assets/icon.png, icon-dark.png, adaptive-icon-background.png, adaptive-icon-foreground.png, splash-icon.png, splash-icon-dark.png, favicon.png
- scripts/render-icons.mjs
- apps/web/app/icon.svg
- apps/web/app/layout.tsx
- apps/web/app/(consumer)/page.tsx
- apps/web/app/(consumer)/get-the-app/page.tsx
- apps/web/app/(venue)/layout.tsx
- apps/web/app/(consumer)/cards/site/route.tsx, cards/event/[eventId]/route.tsx, cards/place/[placeId]/route.tsx
- apps/web/src/consumer/lib/share-card.tsx
- apps/web/app/(guest)/_og/card.tsx, _og/logo.ts, _og/text.ts (new)
- apps/web/app/(guest)/_og/fonts/Figtree_800ExtraBold.ttf, Figtree_600SemiBold.ttf, OFL-Figtree.txt (new)
- apps/web/app/(guest)/p/[code]/opengraph-image.tsx
- apps/web/app/(guest)/party/[code]/opengraph-image.tsx
- apps/web/public/plansy-wordmark-dark.svg (new; old public SVGs left)
- apps/web/src/consumer/test/brand-assets.test.ts (new)

Wiring files touched: apps/web/app/layout.tsx, apps/web/app/(venue)/layout.tsx

Tests run and result:
- `pnpm install --frozen-lockfile`: installed (prints "Ignored build scripts: esbuild, sharp"; exit non-zero for that notice only; nothing needed them).
- `pnpm turbo run lint typecheck test --filter=@tonightly/web --filter=@tonightly/mobile`: turbo itself cannot run in this container. Every task fails at once with `unable to spawn child process: Exec format error (os error 8)` (e.g. `@tonightly/fixtures#build`), before any of my files are read. I ran the same tasks through pnpm instead, building the dependencies first (`pnpm --filter "@tonightly/web^..." --filter "@tonightly/mobile^..." run --if-present build`: pass).
  - web lint: pass (no output). web typecheck: pass. web test: `Test Files 23 passed (23)`, `Tests 309 passed (309)` (includes the 24 new ones).
  - mobile lint: pass. mobile typecheck: pass.
  - mobile test: `Test Files 1 failed | 40 passed (41)`, `Tests 3 failed | 621 passed (624)`. The 3 failures are in `src/features/party/__tests__/screens.test.tsx` (Host a party: creates a party, stops a party with no name, shows the API's refusal). They fail the same way on the starting commit ad6fffa (checked: `Tests 3 failed | 7 passed (10)` for that file). Not caused by this part, not counted. One other test (`me/__tests__/screens.test.tsx` "off then on brings WhatsApp back") failed once in a full run under load and passed when run alone, so it is flaky.
  - `plansy-build.test.tsx`: `Tests 19 passed (19)` (name, permissions, package, bundle id and scheme unchanged).
- `pnpm --filter @tonightly/web build`: pass (all routes compile, including both `opengraph-image` routes and the three `cards/*` routes).
- Icon render output (`CHROMIUM_PATH=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome node scripts/render-icons.mjs`):
  ```
  wrote icon.png 1024x1024
  wrote icon-dark.png 1024x1024
  wrote adaptive-icon-background.png 1024x1024
  wrote adaptive-icon-foreground.png 1024x1024
  wrote splash-icon.png 480x480
  wrote splash-icon-dark.png 480x480
  wrote favicon.png 48x48
  ```
- Live check: `next start -p 5180`, then curl. `/cards/site`, `/cards/place/not-a-uuid`, `/cards/event/not-a-uuid`, `/p/ABCDEF/opengraph-image-g5vlgu`, `/party/ABCDEF/opengraph-image-1j9k1o` all returned 200 `image/png`, 1200 × 630. Home page HTML showed `<title>Plansy: plans with your people</title>`, `application-name` Plansy, `og:site_name` Plansy, theme colours #F5F6F8 and #17181C. Server stopped (PID I started), port 5180 free.

Self-check against the brief:
- app.json splash/dark/120/adaptive/paths: test "splash is paper in light and night in dark, with the mark at 120", "has an iOS light and dark icon and the Android adaptive layers", "every asset path app.json names exists": pass.
- icon.png 1024 × 1024 opaque: test reads the PNG header (colour type 2, no alpha) for icon, icon-dark and the adaptive background; splash, favicon and adaptive foreground are read too (alpha). I looked at icon, icon-dark, adaptive foreground (white glyph, shown on a white viewer), splash and favicon: all show the Cobalt p, no moon, no orange. Render output pasted above.
- icon.svg is the v2 icon: test compares it byte for byte with `brand/v2/logo/plansy-icon.svg`.
- Metadata strings: test reads layout, home, get-the-app, venue layout and both `opengraph-image` files for the exact strings. Live HTML confirmed the same.
- No "Tonightly" / "Tonight, sorted": test scans all brand and card files (also for moon and the old orange/purple hex values) and the `metadata` blocks of the four page and layout files. Only code names remain (`@tonightly/*`, `tn.theme`).
- Cards 1200 × 630 with the v2 wordmark, no moon, orange, "tonightly" or all-caps: the five routes were fetched live (above) and the test draws six more cards with real data and checks the PNG header. I looked at the invite, long-name invite, long-name place, photo, and site/outage cards. The card file has no `textTransform`, `uppercase` or `letterSpacing` (test).
- Routes that need a database: place, event, plan invite and party need the API. With no API running they returned the fallback card (site words). Their real-data layout was drawn directly through `renderCard` in the test (set `CARD_OUT=<dir>` to save the PNGs).
- No-photo card and a 60-character name: both drawn and looked at. The 60-character title wraps to two lines and ends in "…", with no overflow; the pill and footer stay in place.
- Invite drops the head count under 3 and keeps it from 3 up: test `inviteLine` with 0, 1, 2 (no count), 3 and 12 (count). The outage card never says expired: test checks the line `r.reason === "expired" ? ... : "Open the plan"` is kept.
- Hand-over `Status: finished`, pushed.

Known limits:
- Figtree 800 and 600 (OFL) came from `npm pack @expo-google-fonts/figtree`, with the licence, into `_og/fonts/`. The old Bricolage and Plus Jakarta files are still there; nothing uses them now.
- The wordmark on the cards is `plansy-wordmark-dark.svg` (Cobalt 400 p, Grey 50 letters), as LOGO.md says for dark backgrounds. The spec says "wordmark white", the mono white file would be the alternative.
- No place or event has a photo field in the API contract today, so no route passes a photo. The layout supports one (`photo`, 480 × 630 with the scrim) and a test draws it with a stand-in image.
- Time ranges read "7:30 to 10pm" because the card replaces the en dash locally (`readableWhen` in `_og/text.ts`); `_lib/format.ts` is off limits and still produces the en dash for the page itself.
- The event card's over-line (day and time) and line (venue) are unchanged; only its fallback changed.
- The splash PNG is a 480 × 480 canvas with the mark centred (84 × 120 pt at `imageWidth` 120), so the mark is 120 pt tall.
- The favicon (48 px) is the rounded icon, as before. The web `icon.svg` is the full-bleed icon.
- The icon PNGs need a Chromium: the script reads `CHROMIUM_PATH` if set (I added this option).
- turbo does not run in this container (above); the checks were run package by package.

What is left or risky:
- `apps/web/app/(consumer)/get-the-app/page.tsx` line 11: the heading "Tonightly for your phone" is screen body text (other groups own it); change it to "Plansy for your phone".
- Other "Tonightly" body text, venue terms, share-button text, OTP messages and the first-open screen label were not touched. I did not go looking beyond the files listed.
- `apps/web/app/(consumer)/page.tsx` still has the moon `Mark` (`c-hero-moon`) and "moon-stars" icon in its body; this is hero art, not in this part's scope.
- Three mobile party-screen tests fail on the starting commit (named above).
- `apps/mobile` `app.json` uses the new `ios.icon` light/dark object and the splash `dark` options; they were checked by the tests and `expo config` (inside `plansy-build.test.tsx`), not on a device or an EAS build.

Blocked on (only if blocked): n/a

## Founder said
nothing

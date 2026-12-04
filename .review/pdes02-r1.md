Round: 1
Findings: 9
Blockers: 0
Majors: 1

Review of `oracle/pdes02` at fa9016c7 against main at ad6fffae, to the `## pdes02` section of `docs/design/FIX-SPEC-2026-12-04.md` (oracle/plansy-design-audit-mac at 1288fd5e), its System rules and the file-ownership list.

Earned check (decision 144 (6)): the hand-over `.handover/pdes02-fix1.md` has a definition of done mapped to tests (the self-check), the test and lint count lines, and the builder's self-check. Round 1 was earned.

What holds up:
- App icon light and dark, Android adaptive layers, splash light (paper) and dark (night) at 120, favicon: all rendered from `brand/v2/logo/` and wired into `app.json`. I looked at `icon-dark.png` and `splash-icon-dark.png`: the v2 bubble p, no moon, no orange.
- `apps/web/app/icon.svg` is byte for byte `brand/v2/logo/plansy-icon.svg`.
- Metadata copy matches the spec word for word ("Plansy: plans with your people", "%s · Plansy", applicationName, siteName, alt).
- One card layout for all five card routes. I drew the cards from the test (`CARD_OUT`) and looked at the site card, the 60-character invite and the photo card: grey-950, Figtree 800 72/76, two lines with an ellipsis, grey-200 lines, grey-300 footer, white pill with ink text, scrim on the photo. No moon, orange, all-caps or doubled word gaps. Colours match `brand/v2/tokens.json`.
- Head count dropped under 3; place over-line is the area only.
- No secrets, personal data or hard-coded paths; no workflow change. Fixture names are generic first names.

1. [major] `.shots/pdes02/` (missing; also no `docs/design/fix-2026-12-04/pdes02/`) No after screenshots at all: no phone 393 or 320 light/dark, no web 1440 or 390, no home-screen icon shot (a spec acceptance line), no splash in light and dark, no card PNGs saved. The dark splash and the iOS dark icon were only checked by reading `app.json`, never seen on a device or simulator, so a reviewer cannot tick the spec's acceptance from pictures. Fix: shoot the home-screen icon (iOS light and dark, Android) and the splash (light and dark) on a simulator or the Expo web build, the five card routes (`curl` to PNG, then JPEG), and the browser tab on `/` at 1440 and 390; store them in `.shots/pdes02/` (JPEG under 150 KB).
2. [minor] `apps/web/app/(consumer)/get-the-app/page.tsx:11` The spec acceptance "`git grep -n "Tonightly\|Tonight, sorted" apps/web/app apps/web/src apps/mobile/app.json` finds only code names" fails: about 60 visible strings remain. One is in a file this part already changed (the h1 "Tonightly for your phone" two lines under the new Plansy metadata). Two go into WhatsApp beside the new card: the share text `` `${place.name} on Tonightly` `` (`places/[placeId]/[[...slug]]/page.tsx:140`) and `` `${e.title} on Tonightly` `` (`events/[eventId]/[[...slug]]/page.tsx:84`). Fix: change the get-the-app h1 to "Plansy for your phone" here; name the share texts for pdes06 and the rest (nav "Tonight, sorted.", `Logo.tsx` aria-label, guest and venue pages) for pdes11 in the hand-over, or ask the spec owner to narrow that acceptance line to pdes02's files.
3. [minor] `apps/web/app/(guest)/p/[code]/opengraph-image.tsx:15` (and `party/[code]/opengraph-image.tsx:14`) When the preview fails, `siteCard(pill)` draws the title "Everyone's in." above the pill "This link has expired" (or "Open the plan"). A WhatsApp preview that says "Everyone's in." and "This link has expired" at once contradicts itself. Fix: give the not-ok invite card a neutral title (for example "A plan on Plansy") and keep the site words only for the site card, or drop the title when a pill is set.
4. [minor] `apps/mobile/app.json:11` The root `backgroundColor` is paper only. The spec asks for night in dark. Expo has no dark key for it, and `expo-system-ui` is not installed, so the value does not reach iOS at all. In dark mode the root view behind the first screen can flash light after the night splash. Fix: record it for pdes03 (set the root background from the colour scheme at start with `expo-system-ui`, a free package), or say plainly in the hand-over that the dark root background is not done.
5. [minor] `apps/mobile/app.json:28` Android has no themed-icon layer (`adaptiveIcon.monochromeImage`), which is Android's "dark variant where the platform supports it" (Android 13 and up). Also `backgroundColor: "#2457F5"` is ignored once `backgroundImage` is set. Fix: render a monochrome layer from `brand/v2/logo/plansy-mark-mono.svg` in `scripts/render-icons.mjs` and add `monochromeImage`; drop the unused colour or comment why it stays.
6. [minor] `apps/web/app/icon.svg` The web app ships only an SVG icon: no `apple-icon.png` and no manifest. iOS Safari's "Add to Home Screen" ignores SVG icons, so the spec acceptance "Home-screen icon shot (web build manifest ...) shows the v2 icon" cannot pass on iOS. Fix: render a 180 px `apps/web/app/apple-icon.png` from `plansy-icon.svg` with `scripts/render-icons.mjs`.
7. [low] `apps/web/app/(guest)/_og/card.tsx:63` The card wordmark is the colour on-dark file (Cobalt 400 p) in a 48 px box. The spec says "wordmark white ... 48 high". LOGO.md backs the colour file on grey-950, but the viewBox padding makes the visible letters about 34 px. Fix: Nilay or the spec owner confirms white or colour; if 48 means letter height, size the box up (about 66).
8. [low] `apps/web/app/(guest)/_og/fonts/` and `apps/web/public/` Dead files left: `BricolageGrotesque_800ExtraBold.ttf`, `PlusJakartaSans_600SemiBold.ttf` and their OFL texts, plus `public/tonightly-mark.svg`, `tonightly-wordmark.svg`, `tonightly-wordmark-dark.svg`. `git grep` finds no user in `apps/web`. Fix: delete them in this part (share card files are pdes02's).
9. [low] `apps/web/app/(guest)/_og/text.ts:32` `placeOverline` falls back to "Nairobi" for any place with no area, though the app is built to work worldwide. `src/consumer/lib/share-card.tsx` also now imports from a route-group folder (`app/(guest)/_og`). Fix: fall back to no over-line (the prop is optional), and move `_og/card.tsx` and `text.ts` under `src/` if the shared card stays shared.

Tests run (this session, on the branch tip):
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: exit 0.
- `pnpm --filter "@tonightly/web^..." run --if-present build` and `pnpm --filter "@tonightly/mobile^..." run --if-present build`: pass.
- `pnpm --filter @tonightly/web exec vitest run src/consumer/test/brand-assets.test.ts`: `Test Files  1 passed (1)`, `Tests  24 passed (24)`.
- `pnpm --filter @tonightly/web typecheck`: `tsc --noEmit`, exit 0.
- `pnpm --filter @tonightly/mobile typecheck`: `tsc --noEmit && tsc -p tsconfig.node.json`, exit 0.
- Not run (outside this brief's list): mobile `plansy-build.test.tsx`, web lint, the full suites, `next build` and live `curl` of the routes.

About the tests: most of the 24 tests read source text for exact strings; the card tests check only that a 1200 × 630 PNG comes back. They do not show what the card looks like, which is why finding 1 matters.

Tests: pass
Verdict: fix needed

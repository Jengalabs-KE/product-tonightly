Round: 2
Findings: 4
Blockers: 0
Majors: 0

Review of the fix diff `git diff 310c5c23 2091d4cf` (part fix1b) on `oracle/pdes02`, to the `## pdes02` section of `docs/design/FIX-SPEC-2026-12-04.md` (read at `origin/oracle/plansy-design-audit-mac`) and the review brief. The diff adds only `docs/design/fix-2026-12-04/pdes02/**` (27 JPEGs, README.md, shoot.mjs) and `.handover/pdes02-fix1b.md`. No source file changed.

## Round 1's major (finding 1): fixed in part; what is left is downgraded to minor (finding 1 below)

Now there:
- All five card routes curled and saved (`route-*.jpg`), plus seven cards drawn with data from the test (`drawn-*.jpg`): no photo, 60-character name, photo, invite, long invite, party, site.
- Web `/` at 1440 × 900 light and dark, 393 × 852 light and dark, 390 × 844 light, 320 × 640 light. Tab title recorded as text: "Plansy: plans with your people". The served `/icon.svg` rendered on its own.
- Phone sizes 393 light, 393 dark, 320 light, from the Expo web build. The README says plainly that this is the web build, not a phone.
- Icon light, icon dark, adaptive icon and splash light and dark as composites of the asset files on the `app.json` colours. They are named `asset-preview-*` and the README says they are not device shots. No preview is passed off as a device shot.
- All 27 JPEGs are under 150 KB (largest 108 KB). The sizes match their names.

Still not shown:
- The home-screen icon. This is a spec acceptance line.
- The native splash in light and dark.
- The Android icon under its mask.

The reasons hold:
- An iOS simulator needs macOS and Xcode.
- This container has no `/dev/kvm`, so an Android emulator cannot run. A native build would also need an Android SDK or EAS (an account, which rule 3 forbids).
- The Expo web build draws no native splash.
- The spec's other route, "web build manifest", is closed too. The web app ships no manifest and no `apple-icon` (round 1 finding 6, not given to fix1b).

Why I call it minor, not major: nothing seen is wrong.
- `app.json` uses the shapes Expo 58 documents: `ios.icon.light` and `ios.icon.dark`, and the `expo-splash-screen` `dark` block with `#17181C` and `splash-icon-dark.png` at `imageWidth` 120.
- The asset files show the right v2 marks on the right colours.
- What is missing is evidence, which only a Mac can give. No case was shown to give a wrong result.

The acceptance line stays unticked until someone shoots it on the Mac.

## Who owns the old-brand screens (fix1b hand-over asks)

Not pdes02's work, and not counted here. The spec's file lists say who owns each:
- Web `/` wordmark with the moon bubble (`apps/web/src/consumer/components/Logo.tsx`), the violet hero with the orange bubble, and the all-caps orange "FRI 4 DEC · NAIROBI" line (`apps/web/app/(consumer)/page.tsx`, `consumer.css`): **pdes11 part a** (shell and home).
- `Nav.tsx`: **pui02** (pdes11 says "nav is pui02's").
- Phone welcome screen ("Tonight, sorted.", sunset art): **pdes04 Onboarding** (`features/onboarding/screens/Welcome.tsx`, target "Make plans with your people."). It is not pdes03's.

pdes02's spec lists only `app.json`, assets, `icon.svg`, `layout.tsx` and the card files. fix1b was right not to touch these screens.

## Findings

1. [minor] `docs/design/fix-2026-12-04/pdes02/README.md:64` Rest of round 1 finding 1. These are still not shot: the home-screen icon (iOS light and dark, Android masked), the native splash in light and dark, and the Expo web build's favicon (`assets/favicon.png`, a pdes02 file, not recorded). So the spec acceptance "Home-screen icon shot (web build manifest or simulator) shows the v2 icon" is not ticked. The reasons in the README are true for this container. Fix: on Nilay's Mac, run the iOS simulator: home screen in light and dark, plus a cold start in each mode for the splash. Save the JPEGs into the same folder. Or, once round 1 finding 6 adds `apple-icon.png` and a manifest, shoot the web "Add to Home Screen" icon. Cheap now: composite the adaptive icon under a circle mask, and record the Expo web favicon.
2. [minor] `apps/web/app/(guest)/_og/text.ts:27` The invite card over-line uses the organiser's first name ("Amina invited you to" in `drawn-invite.jpg` and `drawn-invite-long.jpg`). The spec says the over-line is "A friend invited you to". This puts a person's first name on a public link preview that anyone holding the link can see. Fix: Nilay or the spec owner confirms the first name is wanted. If not, always use "A friend invited you to".
3. [low] `docs/design/fix-2026-12-04/pdes02/README.md:10` `/cards/place/not-a-uuid` and `/cards/event/not-a-uuid` show only the site fallback, because no API ran. These two JPEGs are byte for byte the same as `route-cards-site.jpg` and `drawn-site.jpg`. A place or event card has never been pictured through its route, only through the test's `renderCard`. The README says so honestly. Fix: when an API or seed is up, curl one real place id and one real event id, and save them.
4. [low] `docs/design/fix-2026-12-04/pdes02/README.md:17` The README says "Names are made-up fixtures". But `drawn-place-nophoto.jpg` shows "Mama Oliech Restaurant", a real Nairobi restaurant (test fixture `brand-assets.test.ts:186`). It is a public business, not personal data, but the README line is wrong. Fix: correct the README line, or use a made-up place name in the test.

## Checks this round

- Looked at all 27 pictures.
- `shoot.mjs`: no secrets, no personal data, no hard-coded machine path. Chrome comes from `CHROMIUM_PATH`.
- Fixture first names in the pictures (Amina, Wanjiku) are generic.
- Cards against the spec:
  - Every card is on a dark `grey-950`-looking background with no gradient. The v2 wordmark sits top left.
  - Figtree 800 title. The 60-character name stops at two lines with "…".
  - `grey-200` line, "Everyone's in." footer.
  - White pill with ink text: "Vote in your browser. No app needed."
  - The place over-line is the area only ("Milimani").
  - The photo card has a 480 wide right panel with a scrim.
  - No moon bubble, no orange, no "tonightly", no all-caps, no double word gaps.
  - The invite line reads "Fri 4 Dec · 7:30 to 10pm".
  - The head count shows only at 5 people.
  - The round 1 minors and lows (wordmark colour, "Everyone's in." above "This link has expired") are not counted again.

## Tests

All ran on the branch tip 2091d4cf, package by package, each wrapped in `timeout 900`:

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: "Done in 6.8s", exit 0.
- `pnpm --filter "@tonightly/web^..." run --if-present build`: geo, payments, fixtures and ui-web all "Done", exit 0.
- `pnpm --filter @tonightly/web exec vitest run src/consumer/test/brand-assets.test.ts`: "Test Files 1 passed (1)", "Tests 24 passed (24)".
- `pnpm --filter @tonightly/web typecheck`: `tsc --noEmit`, exit 0, no output.

Round 1 checks I ran again:
- **Cards.** I drew the cards with `CARD_OUT` (24 tests pass again) and compared each PNG with its `drawn-*.jpg`. Same picture: the biggest channel difference is 28 or 29, which is JPEG noise. So the shots match the code on this branch.
- **Card background.** The background pixel is `#17181C`, which is `grey-950` in `brand/v2/tokens.json`.
- **Metadata.** `apps/web/app/layout.tsx:25-28` still has the exact spec metadata: "Plansy: plans with your people", "%s · Plansy", `applicationName` "Plansy", `siteName` "Plansy", alt "Plansy".

Not run, because they are outside this brief:
- `next build` with a live `curl` of the routes. fix1b's route JPEGs stand in for it.
- The mobile tests.
- The full suites.

Tests: pass
Verdict: minors only

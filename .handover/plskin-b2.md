Status: finished
Model and effort I ran as: sonnet (claude-sonnet-5-5), high
What I did: Moved Me, People, settings, Takes, Seen, Activity and onboarding onto kit v2 (light and dark), with no change to routes, data or logic.
They draw through one import, `features/me/kit.tsx` (kit v2 plus the shell's parts, under the names the screens already used), and the kit's space, radius and type tokens.
Added snapshot per screen per theme (34 screens, 68 snapshots), 44-point tap-target tests, and a scan that these folders hold no hand-written colour, type, radius or spacing.

Files changed (all under `apps/mobile/src/features/`, plus this file):
- me: `kit.tsx` (new), `format.ts` (new, the time and name helpers that were in `ui.tsx`), `ui.tsx`, `Profile.tsx`, `People.tsx`, `README.md`
- settings: `Home.tsx`, `Account.tsx`, `Notifications.tsx`, `Privacy.tsx`, `Data.tsx`, `ConsentAsk.tsx`
- takes: `Composer.tsx`, `TakeView.tsx`, `TakeBlock.tsx`, `PlaceTakes.tsx`, `PlanTake.tsx`, `Report.tsx`, `inputs.tsx`
- seen: `Feed.tsx`; activity: `index.tsx`
- onboarding: `parts.tsx`, `model.ts` (type import only), `screens/{FirstOpen,Welcome,Phone,Code,Persona,Diet,Night,Asks}.tsx`, `Layout.tsx`
- tests: `me/__tests__/reskin.test.tsx`, `me/__tests__/describePage.ts` (new), `onboarding/__tests__/reskin.test.tsx` (new), their two `__snapshots__/reskin.test.tsx.snap` files (new). Two old test harnesses changed only their theme wrapper, from the old provider to `AppTheme`, so a dark run really is dark: `me/__tests__/harness.tsx`, `onboarding/__tests__/harness.tsx`. No assertion in any old test changed.

Tests run and result (run in `apps/mobile`, through the heavy gate; packages `analytics`, `fixtures`, `geo`, `huddle-engine` built first because their `dist` was missing):
- Before my work (baseline): `Test Files 23 passed (23)`, `Tests 410 passed (410)`
- After: `pnpm test` -> `Test Files  25 passed (25)` / `Tests  456 passed (456)` (410 old, all still passing, plus 46 new: 31 in me, 15 in onboarding)
- `pnpm typecheck` -> `$ tsc --noEmit && tsc -p tsconfig.node.json` (no errors)
- `pnpm lint` -> `$ eslint .` (no errors, no warnings)
- Consent tests (existing, still passing, in `onboarding/__tests__/screens.test.tsx`): "asks: only personalisation; location and contacts are never asked in onboarding" and "finishing onboarding never asks for location or contacts, in our words or the phone's". The second, run alone: `Tests  1 passed | 23 skipped (24)`.

Self-check against the brief:
- Each screen uses kit components and tokens only (lint or test): met by test. `me/__tests__/reskin.test.tsx` > "the re-skinned files draw from the kit only" scans every `.tsx` in me, settings, takes, seen, activity and onboarding (excluding `__tests__` and `dev`) and fails on: a hex or rgb colour; fontSize, fontWeight, fontFamily, lineHeight or letterSpacing; a numeric radius; a numeric margin, padding or gap; an old theme role (line, surface, glow, error-strong...); an import of the old kit. Tests: "writes no colour of its own", "writes no type size, weight or font of its own", "writes no radius of its own (tokens only)", "writes no spacing of its own (the kit's space scale only)", "uses no old theme role", "imports no old kit component (v1) for drawing", "covers every screen file". Exception, stated in the test: `me/kit.tsx` applies the kit's own weight steps (400, 600, 700) through `fontWeight`, and re-exports the brand's drawn `Mark` and `Wordmark` logos from the old package (the test pins that list to exactly those two).
- Each screen renders in light and dark (snapshot per screen per theme): met. "each screen renders in light and dark" (me, 18 screens): Me, Me signed out, someone else's profile, Crews, Settings, Settings: account, notifications, who sees what, permissions, allergies/diet/faith, download my data, Take (someone's), Take (mine), Write a Take, Place Takes, Take after a plan, Seen, Activity. "each onboarding screen renders in light and dark" (8 screens): First open, Welcome, Phone number, Code, Persona, Diet and allergies, Night, Asks. Each test snapshots both themes, asserts light differs from dark (colours), and that the words are the same.
- Every behaviour test that passed before still passes: met. 23 files / 410 tests before; 25 files / 456 tests after (410 + 46).
- Onboarding still asks for contacts and location only with explicit consent: met, the two existing tests above pass unchanged; I did not touch `permissions.ts`, `save.ts`, `model.ts` logic or any ask wording.
- Tests cover each line, names above, plus tap targets: "tap targets are at least 44 points" (me: Me, Settings, Settings: notifications, Write a Take, Seen, Activity) and "onboarding tap targets are at least 44 points" (Welcome, Phone, Code, Persona, Diet, Night, Asks).
- Hand-over says `Status: finished`: yes, committed on `oracle/plskin-b2-a1` (server: not pushed, as the brief says).

Known limits:
- **The kit is not committed on this branch.** The screens import `@tonightly/ui-native/v2`, which lives on `oracle/p5kit` (the brief says read it, do not merge). I applied the kit's `packages/tokens` and `packages/ui-native` diff to my working tree to build and test, and did not commit it (same as plskin-a). Until `oracle/p5kit` is merged, typecheck and tests on this branch alone fail on that import. The working tree here still holds those uncommitted kit files; `git status` shows them under `packages/`.
- Built packages needed for tests (dist is git-ignored): `analytics`, `fixtures`, `geo`, `huddle-engine`.
- Not run on a phone, simulator or browser: the layout, spacing and the look against the 90-screen prototype were judged from code and from the snapshots only. A phone-size walk is still worth doing.
- Spacing numbers that were not on the kit's scale (6, 10, 14, 18, 22, 26, 28, 30) snapped to the nearest step (a point or two of change). Icon sizes are still numbers.
- Brand illustrations are gone from these screens: places and events have no photos in the data yet, so cards show the kit's "No photo yet" tile (small thumbs) or nothing (Take cards without photos). Welcome and First open now sit on the plain page with the drawn logo, with no night gradient or crew art.
- The Me tab keeps its existing layout (centred profile, Followers/Following/Plans, Seen and Crews, tabs for Takes, Spots, Lists and About). The prototype's Me is one grouped list; changing the layout would change behaviour, so I only moved it onto the kit's look.
- Kit gaps worked around in `me/kit.tsx` (should move into kit v3): chip with `aria-selected` (a test reads it), switch with a disabled state, soft-red danger button, status badge, card, sheet with side padding, text with a test ID. The kit's dark filled button is pastel blue with dark text (the kit's, not mine; KIT.md says Cobalt).
- The tap-target test cannot measure a Take card's body link (tall by its content, jsdom has no layout); it is left out of that check.
- The old `art` prop on `TakeBlock` is accepted and ignored (callers still pass it).

What is left or risky: Merge `oracle/p5kit` first, then this branch. Look at the screens on a phone in light and dark (spacing, long lists, the grouped sections, sheets, the Welcome page without art).

Blocked on (only if blocked): not blocked.

## Founder said
nothing

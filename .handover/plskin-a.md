Status: finished

## Model and effort I ran as
sonnet, high

## What I did
- Moved the phone shell, tabs, Tonight, Explore, place, event and Ask screens onto the UI kit v2 look (light and dark), with no change to routes, data or logic.
- Built the few parts the kit lacks (chip, segmented control, field, notice, switch, chat bubbles, 44-point search bar and section header) in `shell/ui.tsx`, from tokens only.
- Added tests: a snapshot per screen per theme, a 44-point tap-target check, and a scan that the re-skinned files hold no hand-written colour, type size or radius.

## Files changed
All under `apps/mobile/src/` (plus this file). No file outside the allowed list; `design/` and `packages/` untouched.
- Shell: `shell/ui.tsx` (new), `shell/AppTheme.tsx` (new), `shell/RootLayout.tsx`, `shell/TabsLayout.tsx`, `shell/tabs.ts`, `shell/Screen.tsx`, `shell/ErrorBoundary.tsx`, `shell/NotFound.tsx`, `shell/StubScreen.tsx`, `shell/OfflineBanner.tsx`, `shell/ConsentCard.tsx`.
- Tonight: `features/tonight/TonightScreen.tsx`.
- Explore: `features/explore/ExploreScreen.tsx`, `FeedScreen.tsx`, `components/{AreaMap,FiltersSheet,ItemCard,LocationParts,Parts}.tsx`.
- Place: `features/place/{PlaceScreen,MenuTab,ReviewsTab,sheets}.tsx`.
- Event: `features/event/EventScreen.tsx`.
- Ask: `features/ask/AskScreen.tsx`, `components/{Composer,FeedbackSheet,OptionCard,TurnView}.tsx`, `components/format.ts` (the old illustration picker is gone, nothing used it), `poster/PosterSheet.tsx`, `voice/VoiceSheet.tsx`.
- Tests: `shell/__tests__/reskin.test.tsx` and its snapshot file (new). Two old tests changed only their wrapper, from the old theme provider to `AppTheme`: `features/explore/__tests__/screens.test.tsx` and `features/ask/__tests__/screen.test.tsx`. No assertion changed.

## Tests run and result
Run in `apps/mobile`. Before my work (baseline, packages built): 22 test files, 391 tests passed.
```
pnpm typecheck
$ tsc --noEmit && tsc -p tsconfig.node.json            (no errors)

pnpm test
 Test Files  23 passed (23)
      Tests  410 passed (410)

pnpm lint
$ eslint .                                              (no errors, no warnings)
```
410 = the 391 old tests, all still passing, plus 19 new ones.

New test names (all in `shell/__tests__/reskin.test.tsx`):
- each screen renders in light and dark (9): `Tonight`, `Explore`, `Explore feed (New this week)`, `Place`, `Event`, `Ask (empty)`, `Ask (answer)`, `Not found`, `Stub`, each as "a snapshot in each theme, and the two differ". It also checks the words are the same in both themes.
- tap targets are at least 44 points (4): `Ask: buttons, chips, links and the composer`, `Place: back, share, save, actions, tabs and the bottom bar`, `Event: back, share, save, tabs and Get tickets`, `Tonight and Explore: search, filter, chips, list and map switch`.
- re-skinned files draw from the kit only (5): `covers every screen file`, `writes no colour of its own`, `writes no type size, weight or font of its own`, `writes no radius of its own (tokens only)`, `imports no old kit component (v1) for drawing`.
- tabs (1): `map the kit's keys to the app's routes and back`.

## Self-check against the brief
- Each screen uses kit components and tokens only, no hand-written colours or sizes (lint or test): **mostly met.** The scan test fails on any hex or rgb colour, `fontSize`/`fontWeight`/`fontFamily`/`lineHeight`, numeric `borderRadius`, or a v1 component import in every re-skinned screen file. Spacing and sizes come from `space`/`radius`. Not covered by the scan: `shell/ui.tsx` itself, which holds a few literal sizes (button heights, icon sizes, the search bar) because it is the stand-in for kit parts that do not exist yet. Icon sizes in screens are still numbers.
- Each screen renders in light and dark (snapshot per screen per theme): **met for 9 screens** (18 snapshots). Not snapshotted: the tab bar and root layout (they need the native router), the error boundary, the offline banner, and the sheets (they open only on a tap). The tab bar is covered only by the route-mapping test.
- Every behaviour test that passed before still passes: **met.** 22 files / 391 tests before; 23 files / 410 tests after (391 + 19 new).
- Tap targets at least 44 points (test): **met for Ask, Place, Event, Tonight and Explore.** jsdom has no layout, so the test reads computed height and min-height of each button, tab, link and switch, and counts a height written on anything inside it. The kit's plan card is left out (three text lines and faces, about 100 points, which jsdom cannot measure). Not measured: map pins, the Explore feed page, and sheets.
- Tests cover each line, with names in the hand-over: **met**, names above.
- Hand-over says `Status: finished` and is pushed: **met.**

## Known limits
- **The kit is not on this branch.** Screens import `@tonightly/ui-native/v2`, which lives on `oracle/p5kit` and is not in `main`. I built and tested with those kit files in my working tree and did not commit them. Until `oracle/p5kit` is merged, typecheck and tests on this branch alone fail on that import.
- The Figtree display font is not loaded in the app, so headings use `PlusJakartaSans_800ExtraBold`.
- There are no place or event photos in the data, so cards show the kit's "No photo yet" tile or a quiet plain square, and the old illustrations are gone.
- Parts the kit lacks are built in `shell/ui.tsx` (chip, segmented control, field, notice, switch, icon button with a filled look, buttons with a test ID and busy state, Tilly bubbles, source line, 44-point search bar and section header). They should move into kit v3.
- The kit's dark filled button uses the pastel blue with dark text; kit notes say it should stay Cobalt. That is in the kit, not here.
- The tab bar sits in the page flow, not floating, so it never covers a screen another part owns.
- The tab bar labels follow the decision-41 names (Today, Plans) in the bar only. Tonight keeps its old section titles because the existing tests assert them; decision 42's section names are not applied there.
- The `greeting` export in `TonightScreen.tsx` is now unused (kept so nothing else breaks).
- One filled button per screen: the Ask screen's single filled control is the microphone; Plan this and Start a plan are tinted.
- Not run on a device or simulator; only in jsdom through react-native-web.

## What is left or risky
- Merge `oracle/p5kit` first, then this branch.
- Look at each screen on a real phone in light and dark: spacing and the Ask chat layout were judged from code and snapshots only.
- Other parts that still use the old kit (plan, onboarding, me, settings) now sit inside both theme providers through `AppTheme`; they were not re-skinned and not checked visually.
- Kit v3 should absorb the `shell/ui.tsx` parts, then delete them there.

## Founder said
nothing

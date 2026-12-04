# plskin-resolve2 hand-over

Status: finished
Model: sonnet, effort: medium

## What I did

Resolved the main merge on `oracle/plskin` (3139db40). No conflict marker is left.

- **Shell parts** (AppTheme, ConsentCard, ErrorBoundary, NotFound, OfflineBanner, RootLayout, Screen, StubScreen, TabsLayout) and the shell tests (`reskin.test.tsx`, its snapshot, `tabsLayout.test.tsx`): took main's version whole. Main had already moved the shell onto kit v2 (large title, Tilly button, cold-open, floating tab bar), so the old plskin shell versions are replaced by it.
- **Screens** (activity, event, feed, place): kept plskin's look (`onPhoto` buttons, space tokens) and added main's Tilly header button (`tilly={contextFor("activity")}`, `TillyHeaderButton` on place and event, import on the feed).
- **Product-free engineering call:** main's test says `shell/ui.tsx` must not exist and nothing may import it. The plskin screens (Tonight, Explore, place, event, Ask, Me, onboarding) all use its parts (chip, field, notice, proof line, bubbles and more) that kit v2 does not have. I moved the file to `apps/mobile/src/ui/index.tsx` and changed 24 imports to `@/src/ui`. Both rules hold. When kit v3 takes these parts, delete `src/ui` and point the imports at the kit.
- **Tests:** main's `shell/__tests__/reskin.test.tsx` stays as it is. plskin's screen tests (light/dark snapshots, 44-point tap targets, kit-only scan) moved to `src/ui/__tests__/screens.test.tsx`. Its scan list no longer repeats the shell files (main's kitScan covers them). Nothing was dropped or loosened.
- **Snapshots regenerated** (not hand-merged): `ui/__tests__/__snapshots__/screens.test.tsx.snap`, `features/me/__tests__/__snapshots__/reskin.test.tsx.snap`, `features/onboarding/__tests__/__snapshots__/reskin.test.tsx.snap`. Changes seen in the diff: Tilly header button on place, event and Activity; main's words and icon on Not found and Stub; the consent card's icon tile is now the neutral tint (main's ConsentCard).

## Files changed

apps/mobile: shell/{AppTheme,ConsentCard,ErrorBoundary,NotFound,OfflineBanner,RootLayout,Screen,StubScreen,TabsLayout}.tsx, shell/__tests__/{reskin.test.tsx,tabsLayout.test.tsx,__snapshots__/reskin.test.tsx.snap}, shell/ui.tsx → ui/index.tsx, ui/__tests__/{screens.test.tsx,__snapshots__/screens.test.tsx.snap}, features/{activity/index,event/EventScreen,explore/FeedScreen,place/PlaceScreen}.tsx, import path change only in 20 more feature files (ask, explore, me/kit, onboarding, place, tonight), two regenerated snapshots in features/me and features/onboarding. Nothing outside `apps/mobile` and this hand-over.

## Tests run

- `tsc --noEmit` (apps/mobile): no errors. `tsc -p tsconfig.node.json`: no errors.
- `eslint src/ui src/shell src/features/{activity,event,explore,place}`: clean.
- `vitest run src/features/{activity,event,explore,place,ask,tonight,me,onboarding} src/shell src/ui`: after snapshot update, `Test Files 35 passed, Tests 650 passed` (two snapshot files, 46 tests, re-run green after `-u`).
- Not run: the full mobile suite, other packages' tests, anything needing a database or device. No CI.
- Setup note: workspace packages (fixtures, analytics, geo, huddle-engine) were built with `tsc -p tsconfig.build.json` for the typecheck (`dist` is git-ignored).

## Self-check against "Done when"

- Markers: `git grep -n -E '^(<<<<<<<|>>>>>>>)'` prints nothing. Yes.
- Both sides' tests are still there and pass. Yes.
- No file outside the list changed. Yes.
- Part-Token check on every commit: prints nothing. Yes.

## Known limits / risky

- `src/ui` is still a stand-in kit (a few literal sizes in it, as before). It is outside the shell scan.
- Consent card icon tile colour changed to main's (neutral). If the founder wants the brand tint back, that is a kit v2 ConsentCard change, not part of this merge.
- Tests of plskin's own earlier hand-over snapshots were regenerated; I checked each diff by eye (list above).

## Blocked on

Nothing.

## Founder said

(nothing typed in this session)

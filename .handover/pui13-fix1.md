Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed review round 1 majors 2, 3 and 4, each with a test that failed before and passes now.
The fixture shelf is gated (dev build or EXPO_PUBLIC_PICKS_FIXTURE=1); consent is re-read on focus and AppState active; the Why-sheet "Not for me" row loses Undo once the port is told.
Files changed:
- apps/mobile/src/features/tonight/TillyPicks.tsx
- apps/mobile/src/features/tonight/picks/TillyPicksView.tsx
- apps/mobile/src/features/tonight/picks/usePersonalised.ts
- apps/mobile/src/features/tonight/picks/fixtureGate.ts (new)
- apps/mobile/src/features/tonight/__tests__/tillyPicks.test.tsx
- .handover/pui13-fix1.md
Wiring files touched: none (TonightScreen.tsx unchanged: `<TillyPicks />` with no port now draws nothing in a release build)
Findings:
- 2: no port in a release build drew made-up venues. Change: `picksFixtureAllowed()` (dev or EXPO_PUBLIC_PICKS_FIXTURE=1) gates the fixture; otherwise TillyPicks returns null. Tests: "release-mode mount with no port", "dev build or flag", "with a port given".
- 3: consent read once. Change: usePersonalisation re-reads on focus and AppState "active", keeps the old answer until the new one arrives, and the answer is in the picks key so the reply is asked again. Tests: withdraw+refocus, withdraw+AppState, turn on+refocus.
- 4: Undo stayed after the port was told. Change: a `toldKeys` set; after the 5 seconds the row is drawn as "Hidden." with no Undo (own row in TillyPicksView, kit card untouched). Tests: Undo inside 5 s restores and port not told; after 5 s told once and no Undo.
Tests run and result:
- `pnpm exec vitest run src/features/tonight` (apps/mobile): pass. `Test Files  2 passed (2)`, `Tests  67 passed (67)`.
- The 5 new tests that can fail did fail on the old source (checked by stashing the three source files): release mount, the three consent tests, the 5-second Undo test.
- `pnpm exec vitest run src/features/explore src/shell/__tests__/shell-walk.test.tsx`: pass. `Test Files  7 passed (7)`, `Tests  120 passed (120)`.
- `pnpm typecheck`: pass. `pnpm exec eslint src/features/tonight`: pass, no output.
Self-check against the brief:
- Release mount, no port, no shelf and no made-up text: test "a release-mode mount with no port ..." (vitest defines __DEV__ false).
- Dev build or flag draws the fixture: test checks `picksFixtureAllowed(true)`, `(false)`, and a flagged mount draws 3 cards. A real `__DEV__ = true` mount cannot be made in vitest (the config replaces __DEV__ at build), so the dev case is tested through the function's argument.
- Port given draws in release: test.
- Consent withdrawn then refocus: personal reason gone and line says so: test.
- Same on AppState active; turning on picked up on refocus: tests.
- Undo within 5 s restores, port not told: test. After 5 s told once, no Undo: test.
- Titles at 17:00 and 23:00 and older tests: the 51 older tests in the file still pass.
- Hand-over finished and pushed: see `git log` of this branch.
Known limits:
- The dev case is tested via the function argument, not a `__DEV__` mount (see above).
- A withdrawal changes the picks key, so the shelf shows its loading cards for a moment while the reply is asked again (personal reasons are gone at once).
- The test file now replaces the global expo-router mock for that file, to fire focus by hand.
- Minor findings 5 to 10 were not touched (not on changed lines).
What is left or risky: nothing. When pex35 lands, its adapter goes through PicksPortProvider and the gate does not apply to it. Shots (`picks/dev/shots-pui13.mjs`) render the view, not `<TillyPicks />` with no port, so they need no flag; not run here.

## Founder said
nothing

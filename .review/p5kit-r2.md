Round: 2
Findings: 6
Blockers: 0
Majors: 0
1. [minor] packages/ui-web/src/v2/cards.tsx:200 (and packages/ui-native/src/v2/cards.tsx:242; photo cards ui-web cards.tsx:37, ui-native cards.tsx:39) The smaller part of round-1 major 2 is still open. The plan card's `aria-label` (title, context, count) still replaces its content, so screen readers never hear `plan.status` ("Saffron Yard is leading"). Photo cards still drop their tag ("Live", "New", the date). The fix hand-over says it left these on purpose. Rated minor: the plan opens on tap and shows the status there; the Take card, the main content, is fixed. Fix: add `plan.status` (and the tag text) to the label, or drop the override as on the Take card, with a test like the Take card one.
2. [minor] packages/ui-web/src/v2/structure.tsx:152 The web Sheet says `aria-modal="true"` but does not keep focus inside. Tab from the last control goes to the page behind the dim, which is neither `inert` nor `aria-hidden` (probe: a button behind an open sheet was reachable). Keyboard users can act on the page under a sheet. Fix: trap Tab and Shift+Tab inside the dialog (or set `inert` on the rest of the page while open) and add a test.
3. [minor] packages/ui-web/src/v2/structure.tsx:141 Every open Sheet adds its own document Esc listener. With a sheet open over another sheet (for example a sources sheet over a place sheet), one Esc closes both (probe: both onClose ran once). Fix: let only the top sheet handle Esc (a small stack, or `stopImmediatePropagation` in the newest listener), with a test.
4. [minor] packages/ui-native/src/v2/structure.tsx:163 The native Sheet plays its "light" haptic in an effect that depends on `play`, and `play` changes whenever the `HapticsProvider` engine is a new function. With an inline engine (`engine={(k) => ...}`), every re-render above the provider buzzes the phone again while the sheet is open (probe: 3 haptics for one open and two taps inside). This is the native twin of round-1 major 1. Fix: keep `play` in a ref and run the effect on `[open]` only, with a test that re-renders and counts one haptic.
5. [minor] .review/p5kit-r1.md:5 Round-1 findings 3 to 13 (9 minors, 2 lows) are still open; the fix part was majors only and the code they point at did not change. Fix: carry them to OPEN-ITEMS.md with these four.
6. [low] packages/ui-web/test/v2.test.tsx:222 The new test "Esc calls the latest onClose" also passes on the old code (the old effect re-subscribed with each new onClose), so it does not guard the fix. The focus test next to it does. Fix: none needed, or rename it as a plain behaviour test.
Tests: pass
Verdict: minors only

## Earlier blockers and majors
- Round 1 had no blocker.
- Major 1 (web Sheet focus on re-render): FIXED. `onClose` lives in a ref and the focus and Esc effect runs on `[open]` only (structure.tsx:132-146). The new test fails on the old code and passes now. My probes also pass: three keystrokes in a field (focus stays in the field); a chip that changes parent state, tapped twice (focus stays on the chip); the same under StrictMode; Esc closes the sheet and focus goes back to the opener; Esc while closed does nothing; close and reopen gives one Esc call; unmount while open gives focus back. Native has no focus code (it uses Modal), so it needed no change; its haptic effect has the same pattern (finding 4, minor).
- Major 2 (Take card as one button hiding its parts): FIXED for the Take card in web and native. The override is gone, so the button's name is its content. Measured names: web "Wanjiru at Lantern House 2h Visit 4.5 out of 5 stars Drinks 5 Great." (the avatar is aria-hidden, the photo has empty alt); native (react-native-web in jsdom) "Wanjiru at Lantern House 2h Visit 4 out of 5 stars Drinks 5 Great.". "Want to go" stays its own button. The new tests in both kits fail on the old code and pass now. The plan-card and photo-card part that round 1 called "smaller" is not fixed (finding 1).

## What ran (cloud container, branch at 2e8595f = oracle/p5kit)
- `pnpm install --frozen-lockfile`: installed; ended with the known ignored-builds note (esbuild, sharp).
- tokens: typecheck exit 0, lint exit 0, test 2 files, 9 passed.
- ui-native: typecheck exit 0, lint exit 0, test 7 files, 495 passed.
- ui-web: typecheck exit 0, lint exit 0, test 6 files, 444 passed.
- With the three fixed source files put back to 96045f9: web 10 tests fail (8 snapshots, Take name, sheet focus), native 9 fail (8 snapshots, Take name). Restored after.
- Consumers, after building the workspace packages: apps/mobile typecheck exit 0, test 22 files, 395 passed. apps/web: typecheck fails (`@tonightly/payments` not resolved, in squareup-action.ts) and 1 test fails (`app/(venue)/_tests/mock.test.ts`, upload link 410 against the real clock). This branch changes nothing under apps/ or services/, so neither comes from this change.
- `turbo` could not spawn tasks here (Exec format error), as in rounds before.
- Throwaway probe tests in ui-web and ui-native, run once and deleted (not committed).
- No CI and no workflow touched. Fix diff (96045f9..89cfa27): 8 files, only packages/ui-web, packages/ui-native and the hand-over. No secrets, hard-coded paths, AI credit lines or `main` changes.

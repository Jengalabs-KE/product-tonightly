Status: finished
Model and effort I ran as: fable, medium
What I did: The Tilly bar on Today now meets the 44 by 44 rule: the kit's `SearchField` is 44 high and its mic is a real 44 by 44 box. Its line stays on one line and shortens with "…" on narrow phones.
The two "Go to Tonight" buttons read "Go to Today" and still open `/tonight`. The screenshot script now fails if the bar is too small or the line wraps, and checks 390, 360 and 320 wide.
Files changed:
- `packages/ui-native/src/v2/structure.tsx` (`SearchField` only)
- `packages/ui-native/test/v2.test.tsx` (six new cases under "v2 search field")
- `packages/ui-native/test/__snapshots__/v2.test.tsx.snap` (eight snapshots, listed below)
- `apps/mobile/src/shell/NotFound.tsx`, `apps/mobile/src/shell/ErrorBoundary.tsx` (button text only)
- `apps/mobile/src/shell/__tests__/components.test.tsx` (new text; two new cases)
- `apps/mobile/src/shell/dev/shots-pui01.mjs` (Tilly bar checks; 360 and 320 wide)
- `.shots/pui01/` (retaken; new `today-360-light.png` and `today-360-dark.png`)
- `.handover/pui01-fix1.md`
Wiring files touched: none
Tests run and result:
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: exit 0.
- `node_modules/.bin/turbo run lint typecheck test --filter=@tonightly/mobile --filter=@tonightly/ui-native`: pass. (Started directly, as the brief allows.) Count lines:
  ```
  @tonightly/ui-native:test:  Test Files  8 passed (8)
  @tonightly/ui-native:test:       Tests  674 passed (674)
  @tonightly/mobile:test:  Test Files  41 passed (41)
  @tonightly/mobile:test:       Tests  624 passed (624)
   Tasks:    10 successful, 10 total
  Cached:    0 cached, 10 total
    Time:    2m46.492s
  ```
  Mobile went from 622 to 624 tests (the two new button cases). No base failure.
- Screenshot run, from the repo root, after `pnpm --filter @tonightly/fixtures build` and `pnpm --filter @tonightly/mobile build:web`:
  `CHROMIUM_PATH=/opt/pw-browsers/chromium pnpm --filter @tonightly/mobile exec node --import ../api/node_modules/tsx/dist/esm/index.mjs src/shell/dev/shots-pui01.mjs`: pass, exit 0. Light and dark print the same sizes:
  ```
  tabs Today, Explore, Plans, Activity, Me; sizes Today 67x54, Explore 67x54, Plans 67x54, Activity 67x54, Me 67x54;
  at 390 wide: field 350x44, text button 294x44, mic 44x44, line 22 high;
  at 360 wide: field 320x44, text button 264x44, mic 44x44, line 22 high (shortened with …);
  at 320 wide: field 280x44, text button 224x44, mic 44x44, line 22 high (shortened with …)
  ```
  Before the fix: text button 300x40, mic 18x18. The one console line is the app's own notice, as in the build: `Release build is missing EXPO_PUBLIC_PRIVACY_URL, EXPO_PUBLIC_WEB_URL; it will use localhost.`
- `test:api` not run. No GitHub Actions, no CI.
Snapshots updated (all in `packages/ui-native/test/__snapshots__/v2.test.tsx.snap`): `SearchField-default`, `TodayScreen-default`, `TodayScreen-empty`, `TodayScreen-loading`, each in light and dark. These are the stories that draw `SearchField`. The diff in each is this change only: height 40 to 44, padding, the text's one-line classes and `flex-shrink: 1`, and the mic's 44 by 44 box. No other snapshot changed.
Self-check against the brief:
1. Field 44 high, text button at least 44 high: `v2.test.tsx` "the field is 44 high and its text button at least 44 high" reads the rendered styles. Browser: field 44 high, text button 44 high at all three widths.
2. Mic box at least 44 by 44 without `hitSlop`, label "Ask by voice", calls `onMic`: `v2.test.tsx` "the mic is a real box of at least 44 by 44, named Ask by voice, and calls onMic only" reads its own width and height. A second case reads the source: the mic has `width: 44, height: 44` and `SearchField` has no `hitSlop` at all. Browser: mic 44x44.
3. A tap on the text calls `onPress`; no mic button without `onMic`: `v2.test.tsx` "a tap on the text calls onPress, and without onMic there is no mic button".
4. One line that can shrink: `v2.test.tsx` "the line is kept to one line and can shrink, and so can the button it sits in" (no wrap, ellipsis, `flex-shrink: 1` on the text; the button can shrink and has `min-width: 0`). At 360 and 320 wide the script measured the line 22 high, one line of 22, shortened with "…", inside the field and clear of the mic. `today-360-light.png` shows "Ask Tilly: rooftop for 6 on Fri…".
5. Today's bar still goes to `/ask` and `/ask?voice=1`: `askbar.test.tsx` passes unchanged (in the 624).
6. Both buttons read "Go to Today" and go to `/tonight`: `components.test.tsx` has one case for the error screen and one for the not-found screen. Each presses the button and checks `router.replace("/tonight")`, and checks no "Go to Tonight" button is left. Routes are unchanged.
7. No new colour pair, hex colour or dependency: read from `git diff a6f0b2a..HEAD`. `SearchField` uses the same `c.fill` and `c["text-muted"]` as before and the same `tokens.radius.pill`. No `package.json` or lockfile change. The only "#" in the diff is in the snapshot's unchanged icon colours.
8. Screenshots retaken, sizes pasted: see "Tests run and result". I looked at `today-360-light.png` and `today-dark.png`: the bar looks as before, a little taller, with the mic in the same place.
9. The full command passes: count lines above, 10 of 10 tasks.
10. This hand-over says `Status: finished` and is pushed.
How the field keeps its look: the left padding is still 12. The mic's 44 box replaces the right padding and the gap, so the mic icon sits 13 from the right edge (it was 12). Without a mic the right padding is still 12. Props and labels are unchanged.
Known limits:
- `pnpm turbo` was not tried; I started `node_modules/.bin/turbo` directly, which the brief allows.
- The script needs `CHROMIUM_PATH=/opt/pw-browsers/chromium` in this cloud container. Without it playwright-core looks for a browser version that is not installed here (`Executable doesn't exist at /opt/pw-browsers/chromium_headless_shell-1255/...`). The script already reads `CHROMIUM_PATH`.
- `pnpm --filter @tonightly/mobile build:web` fails if the workspace packages are not built yet (`Unable to resolve "@tonightly/analytics"`). It passed after the turbo run had built them.
- `plans-light.png` and `plans-dark.png` also changed in the retake. I did not compare them pixel by pixel; nothing on Plans is touched by this part.
- Sizes are from the web build in a browser. Nothing ran on a real phone or an emulator.
- `packages/ui-web` has its own `SearchField` (the web kit). It is not on this part's list and I did not check its sizes.
What is left or risky (for OPEN-ITEMS.md; findings from review round 1 that this part was told not to fix):
- Finding 3 (minor): the Tilly bar's grey text on its fill is about 4.49 to 1 in light; the rule is 4.5 to 1. Needs a slightly darker `text-muted` on fills in the kit, or a decision to accept it.
- Finding 5 (minor): `apps/mobile/src/shell/dev/walk.mjs:121`, `apps/mobile/src/features/plan/e2e/maestro/f04-group-plan.yaml:15` and `apps/mobile/README.md:109` still use the old tab names.
- Finding 6 (low): the "kit tokens only" test covers `AskBar.tsx` only, not `tabs.ts`, `TabsLayout.tsx` and `RootLayout.tsx`.
- Finding 7 (low): no sparkle on the Tilly bar; no rule asks for one.
- New, small: the web kit's `SearchField` in `packages/ui-web/src/v2/structure.tsx` may have the same 40 high field and small mic. Worth a look in the row that uses it.

## Founder said
nothing

Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the findings that are still true on main and sit inside the allowed files, each with a test that failed first.
Left four findings (5, 8, 9, 14) because the fix needs files outside the list.
Finding 4 was already fixed on main.

Files changed:
- apps/mobile/scripts/store-shots/config.mjs (more forbidden markers; `stalePngs` helper)
- apps/mobile/scripts/store-shots/run.mjs (clear stale PNGs; throw when scroll fails; check input placeholder/value)
- apps/mobile/test/store-shots.test.ts
- packages/ui-native/src/v2/goodFor.tsx, packages/ui-native/test/goodFor.test.tsx, packages/ui-native/test/__snapshots__/goodFor.test.tsx.snap
- packages/ui-web/src/v2/goodFor.tsx, packages/ui-web/src/v2/buzz.tsx, packages/ui-web/src/v2/tilly.tsx
- packages/ui-web/src/buzz/buzz.test.tsx, packages/ui-web/test/tilly.test.tsx
- .handover/plmin6-fix1.md
No migration.
Wiring files touched: none

Per finding:
1. fixed. `/example\.test/i`, `/\bfx_/`, `/\+?254\s?000/` added to FORBIDDEN_TEXT (test: "catches .example.test websites ..."). `visibleText` in run.mjs now also reads visible input/textarea placeholder and value (browser-only code; no unit test, needs Chromium). Risk: if a real screen shows one of these markers the run now fails, which is the point. I could not run the screenshot run here (no web build).
2. fixed. run.mjs deletes every `.png` in each run device's folder that this run does not expect (`stalePngs`, test "names the stale pictures ..."). I did it in run.mjs, not check.mjs (check.mjs is off the list).
3. fixed. `scrollNearTop` result is checked; throws "could not scroll to ...". Browser-only code, no unit test.
4. already fixed on main (TrendingNow.tsx:39-41 hides only when both kinds are empty).
5. left. The fix is the text of apps/site/src/pages/privacy/app.astro, outside the list. Wording to use: "For near me, rounded to about 100 m. For a visit check, your exact position is compared with the place and then dropped." and remove the plan-fairness purpose until it ships. location.ts needs no change.
6. fixed. New tests build `makeWorld` in a child process (with tsx, as the runner does), call `api()` for 11 routes, assert no "made-up"/"fixture" text and only `isFakePhone` numbers; and the server returns 400 for `/..%2f..%2fpackage.json`. Finding: the place payload's `credits` carry `source: "fixture"`, `licence: "made-up"` (world.mjs only rewrites some phrases). The test skips the `credits` array and says so. world.mjs is off the list, so I did not change it. Whether the credits line is on screen was not checked.
7. fixed. Native stepper: buttons are whole 44 by 44 inside a 44-high row, with the 36 pill drawn behind (no negative margin). Test: "the stepper buttons sit inside a 44-high row". Changed expectation: the "stepper draws with those colours" test now reads fill and 36 height from the pill (first child), and the group row as 44. Six snapshots updated (groups-sheet, min, max, light and dark). Not checked on a real phone.
8. left. Needs the kit's glass tag colour or a photo scrim (v2.css, off the list).
9. left. I added a `detent` prop and large-when-source-rows, then backed it out: it changes six `buzzV2` snapshots and breaks the web/native props parity test (native buzz.tsx), all off the list. Needs a kit task that touches both sheets together.
10. fixed for web. `webUrl` now rejects U+0080 to U+009F and reads the address with `new URL()` (http/https with a host). Tests in src/buzz/buzz.test.tsx. The native copy (packages/ui-native/src/v2/buzz.tsx:26) has the same gap and is off the list: left.
11. fixed (note). Both goodFor prop notes now say the screen must pass a whole number from 2 to 20. I did not change behaviour, because existing tests expect the clamp (50 reads "Groups of 20").
12. fixed. In panel mode Esc closes only from the panel or the bare page (not from a page field); while another `[aria-modal="true"]` dialog is open, Esc, Tab and "/" are left alone; `useTillyShortcut` does not open Tilly while a modal is open. Tests in the "beside a page that stays in use" block.
13. fixed. Focus returns to the field (or the close button when offline) when the focused control was removed or disabled: the chip ×, send after a clear, and going offline. A click that left focus on the page is untouched. Tests in "focus stays when a focused control goes away or is disabled", both layouts.
14. left, with a comment. KIT.md and the README are off the list; the difference is now written at the top of tilly.tsx. Moving the Sheet close button needs structure.tsx.

Tests run and result:
- `npx vitest run test/store-shots.test.ts` (apps/mobile): pass, "Tests 30 passed (30)".
- `npx vitest run test/goodFor.test.tsx test/buzzV2.test.tsx test/tilly.test.tsx` (packages/ui-web): pass, "Test Files 3 passed (3)", "Tests 236 passed (236)".
- `npx vitest run --config src/buzz/vitest.config.ts` (packages/ui-web): pass, "Tests 11 passed (11)".
- `npx vitest run test/goodFor.test.tsx -u` (packages/ui-native): pass, "Tests 40 passed (40)", "Snapshots 6 updated".
- `pnpm --filter @tonightly/ui-native typecheck` and `... ui-web typecheck`: pass.
- `pnpm --filter @tonightly/mobile typecheck`: pass (see the lint and typecheck runs below; the earlier "fails on other files only" was because `@tonightly/analytics` was not built yet).
- Lint and typecheck were run in part fix1a, after `pnpm --filter "@tonightly/mobile^..." build`:
  - `pnpm --filter @tonightly/ui-web --filter @tonightly/ui-native --filter @tonightly/mobile lint`: pass, no errors or warnings.
    ```
    packages/ui-web lint$ eslint .
    packages/ui-native lint$ eslint .
    packages/ui-web lint: Done
    packages/ui-native lint: Done
    apps/mobile lint$ eslint .
    apps/mobile lint: Done
    ```
  - `pnpm --filter @tonightly/ui-web --filter @tonightly/ui-native --filter @tonightly/mobile typecheck`: pass for all three.
    ```
    packages/ui-web typecheck$ tsc --noEmit
    packages/ui-native typecheck$ tsc --noEmit
    packages/ui-native typecheck: Done
    apps/mobile typecheck$ tsc --noEmit && tsc -p tsconfig.node.json
    packages/ui-web typecheck: Done
    apps/mobile typecheck: Done
    ```

Self-check against the brief:
- Every finding has a line above.
- Each code fix has a test that failed first (Tilly 9 failed, stepper 1 failed, buzz 2 failed, store-shots tests new). Exceptions: the browser-only run.mjs changes (1 input text, 3 scroll) have no unit test.
- Weakened tests: none. Changed expectation: native "stepper draws with those colours" (see 7); six native snapshots.
- Only listed files changed.

Known limits:
- Stepper not checked on a device. Store-shot run not run end to end.
- `pnpm install` was needed in this container; it changed no tracked file.

What is left or risky: findings 5, 8, 9, 14, and the native copy of 10 (all need files outside the list); the credits wording in world.mjs (6).

## Founder said
nothing

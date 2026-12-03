Status: finished
Model and effort I ran as: fable, high
What I did: The phone app's shell now draws with the v2 kit. The v2 theme is mounted beside the old one, the bottom bar is the kit's glass `TabBar` with Today, Explore, Plans, Activity, Me, and Today has the Tilly bar at the top (the kit's `SearchField`).
Every old screen still renders inside the new shell, in light and dark. Tests walk all five tabs through the real `RootLayout`, and ten screenshots are in `.shots/pui01/`.
Files changed:
- `apps/mobile/src/shell/tabs.ts` (the tab list is now the kit's `TABS`, plus the key to route map)
- `apps/mobile/src/shell/TabsLayout.tsx` (kit `TabBar` as the navigator's bar)
- `apps/mobile/src/shell/RootLayout.tsx` (new `ShellThemes`: old theme and v2 theme, both on "system")
- `apps/mobile/src/features/tonight/AskBar.tsx` (new)
- `apps/mobile/src/features/tonight/TonightScreen.tsx` (uses the new `AskBar`; nothing else)
- `apps/mobile/src/shell/dev/shots-pui01.mjs` (new)
- `.shots/pui01/` (new, ten PNG files)
- `apps/mobile/src/shell/__tests__/tabs.test.ts` (new), `tabsLayout.test.tsx` (new), `shell-walk.test.tsx` (new), `components.test.tsx` (updated)
- `apps/mobile/src/features/tonight/__tests__/askbar.test.tsx` (new)
- `tests/e2e/mobile/flows/` f01, f02, f04, f05, f08 (new labels: "Ask Tilly.*" and "Plans"; all still tagged `pending`)
- `.handover/pui01-shell.md`
Wiring files touched: `apps/mobile/src/shell/RootLayout.tsx`, `apps/mobile/src/shell/TabsLayout.tsx`, `apps/mobile/src/shell/tabs.ts`, `apps/mobile/src/features/tonight/TonightScreen.tsx`
Tests run and result:
- `pnpm install --frozen-lockfile`: all 1192 packages installed, but the command ends with exit code 1 in this cloud container: `ERR_PNPM_IGNORED_BUILDS  Ignored build scripts: esbuild@0.25.12, esbuild@0.27.7, esbuild@0.28.2, sharp@0.34.5`. `pnpm install --frozen-lockfile --config.strict-dep-builds=false` ends with exit code 0. No tracked file changed.
- `pnpm turbo run lint typecheck test --filter=@tonightly/mobile`: does not start in this cloud container. Every build task fails with `Exec format error (os error 8)`. Cause: pnpm 12.23.0 puts `/root/.local/share/pnpm/.tools/pnpm/12.23.0/bin/pnpm` first on the path, and that file is a placeholder with no first line that says how to run it, so turbo cannot start it. Nothing to do with this change.
- The same turbo, started directly: `node_modules/.bin/turbo run lint typecheck test --filter=@tonightly/mobile`: pass. Lint (`eslint .`) and typecheck (`tsc --noEmit && tsc -p tsconfig.node.json`) print nothing, which means no finding. Count lines:
  ```
  @tonightly/mobile:test:  Test Files  41 passed (41)
  @tonightly/mobile:test:       Tests  622 passed (622)
   Tasks:    7 successful, 7 total
  Cached:    4 cached, 7 total
    Time:    1m24.813s
  ```
- `test:api` not run, as the brief says.
- Screenshot run (from `apps/mobile`, after `pnpm --filter @tonightly/fixtures build` and `pnpm --filter @tonightly/mobile build:web`): `node --import ../api/node_modules/tsx/dist/esm/index.mjs src/shell/dev/shots-pui01.mjs`: pass, both schemes print `tabs Today, Explore, Plans, Activity, Me; sizes Today 67x54, Explore 67x54, Plans 67x54, Activity 67x54, Me 67x54; Tilly bar 300x40, mic 18x18`. The one console line it reports is the app's own notice, not a crash: `Release build is missing EXPO_PUBLIC_PRIVACY_URL, EXPO_PUBLIC_WEB_URL; it will use localhost.`
Self-check against the brief:
1. The tab list is the kit's, labels Today, Explore, Plans, Activity, Me from `TABS`: `tabs.ts` builds `APP_TABS` from the kit's `TABS` and holds no label of its own. `components.test.tsx` "five decided tabs, read from the v2 kit, each a named tab" and `tabs.test.ts` "APP_TABS is the kit's TABS plus routes" pass.
2. Same labels in light and dark: `components.test.tsx` runs the bar under both v2 themes (`it.each(["light", "dark"])`), checks the five labels and the theme's own colours. `shell-walk.test.tsx` does the same through the real `RootLayout` with the phone set to light, then dark.
3. Key and route map right both ways, unknown route gives Today: `tabs.test.ts` (every key to its route and back; "nope", "toString", undefined and null all give Today; each route has a file in `app/(tabs)/`).
4. Pressing a tab navigates, pressing the open tab does not navigate again: `tabsLayout.test.tsx` with a fake state, emitter and `navigateToTab`. Each tab sends `tabPress` and navigates once. The open tab sends `tabPress` (so a screen can scroll to top) and does not navigate. A screen that stops the press stops the navigation. A missing route does nothing.
5. Old screens render in the new shell: `shell-walk.test.tsx` renders the real `RootLayout`, signs in on the test fakes, presses each of the five tabs in the bar and checks each real route file draws its root (`tonight`, `explore`, `plans`, `activity`, `me`) with no error screen, under both theme providers, in light and dark. The ten screenshots show the same.
6. Today shows the Tilly bar: `askbar.test.tsx`: the placeholder "Ask Tilly: rooftop for 6 on Friday…", a tap goes to `/ask`, the mic goes to `/ask?voice=1`, the mic's label is "Ask by voice". The walk test finds the same bar on Today inside the shell.
7. Kit tokens only: this command printed nothing:
   `grep -nE "#[0-9A-Fa-f]{3,8}\b|fontSize|borderRadius|radius:|neutral|grey-[0-9]|rgba?\(" apps/mobile/src/shell/tabs.ts apps/mobile/src/shell/TabsLayout.tsx apps/mobile/src/shell/RootLayout.tsx apps/mobile/src/features/tonight/AskBar.tsx apps/mobile/src/features/tonight/TonightScreen.tsx apps/mobile/src/shell/dev/shots-pui01.mjs`
   The one colour `TabsLayout.tsx` sets is the old theme's own page colour, read from the theme (`useTheme().colors.bg`).
8. Every tab is a named tab of at least 44 by 44: each has role "tab" and its label as the name (`components.test.tsx`). The bar is 54 high (`components.test.tsx` "every tab is tall enough to tap"). Measured in the browser at 390 wide: each tab 67 by 54. The screenshot script fails if one is under 44 by 44.
9. Screenshots of the five tab roots, light and dark, 390 by 844. `ls .shots/pui01`:
   ```
   activity-dark.png
   activity-light.png
   explore-dark.png
   explore-light.png
   me-dark.png
   me-light.png
   plans-dark.png
   plans-light.png
   today-dark.png
   today-light.png
   ```
   Compared with `design/prototype-v2/shots/`, one line per tab. The bar matches the prototype's on all five (glass capsule, five labels, chosen tab in the accent colour). The screens above it are still the old kit; they are other rows.
   - Today: prototype has a large "Today" title, an area line, the ask field, a photo plan card, a "Tonight near you" shelf, and the bar floating over the feed with a Plans dot and the Me photo. Ours has the old header (area chip, greeting, bell), the Tilly bar with the decided line and a mic (no Jacaranda sparkle), the old chips, the old plan card and event cards, and the v2 bar under the screen.
   - Explore: prototype is a map with a glass search field, filter chips and a results sheet. Ours is the old list-first Explore (old search field, category chips, List/Map switch, shelves). No Tilly bar there yet.
   - Plans: prototype has a large title, a plus button, a Plans/Crews switch, a photo card and grouped lists. Ours has the old title with "Start a plan", the old switch, a flat plan card, "Join with a code", and the two party buttons above the bar.
   - Activity: prototype has a "Mark all read" link, a large title, filter chips and grouped cards with buttons. Ours has the old title row with "Mark all read" and a filter icon, a notice card and plain rows.
   - Me: prototype has a large title, a profile card with a photo, stats, stamps and grouped lists; the Me tab shows the photo. Ours has the old centred initial, stats, Seen and Crews buttons and the Takes list; the Me tab shows the person icon.
   - Dark: the same differences. The screens use the old kit's dark, the bar uses the v2 dark.
10. The gate passes: see "Tests run and result" (41 files, 622 tests, 7 of 7 tasks), with the two container problems named there.
11. This hand-over says `Status: finished` and is pushed.
Contrast: this row adds no colour pair of its own. The bar and the Tilly bar take every colour from the v2 kit; the scene background is the old theme's page colour, which the old screens already sit on.
Known limits:
- The bar sits in the layout, under each screen. It does not float over the content as in the prototype. The old screens do not leave room for a floating bar, and Plans has buttons at the bottom that it would cover. Floating needs each screen to pad for it; that belongs to the screen rows.
- The Tilly bar has no Jacaranda sparkle. The kit's `SearchField` draws a search icon; a sparkle needs a change in `packages/ui-native/src/v2/structure.tsx`, which this part may not touch.
- Tilly bar tap sizes come from the kit: the field is 40 high and the mic icon is 18 by 18 on web (34 with its touch margin on a phone). Both are under 44. Needs a kit change.
- `HapticsProvider` is not mounted. It needs `expo-haptics`, a new package, and this part may not change `package.json`.
- Figtree is not loaded, so the v2 theme has no `displayFont` yet.
- The bar's `dots` and `mePhoto` are not wired: no Plans dot, and Me shows the person icon. This row has no data source for them.
- `TabsLayout.tsx` also sets each tab scene's background to the old theme's page colour. The brief did not ask for it. Without it the navigator paints scenes light grey, and in dark the "Your parties" button under Plans could not be read.
- Screenshot files are named by tab key (`today-*.png`); the prototype's file is `tonight-*.png`.
- Commit d1b8803 alone does not compile (it missed the new `AskBar.tsx`, added in the next commit 75e35d8). The branch tip does.
What is left or risky:
- Old tab names still in files outside this part's list: `apps/mobile/src/shell/ErrorBoundary.tsx` says "Go to Tonight" (and `components.test.tsx` checks that text); `apps/mobile/README.md` line 109 lists the old tabs; `apps/mobile/src/shell/dev/walk.mjs` (about lines 102 and 121) and `apps/mobile/src/features/plan/e2e/walk.mjs` line 96 press tabs called "Plan" and "Tonight" and will not find them now.
- The five tab screens are still the old kit. Explore has no Tilly bar yet.
- In this cloud container `pnpm install --frozen-lockfile` ends with exit code 1 and `pnpm turbo ...` cannot start (both explained under "Tests run and result"). The gate was run with the same turbo started directly. Worth a check that the server does not have the same two problems.

## Founder said
- 2026-12-03 14:09 UTC, one message in the session after the work was pushed (it reads like the resume note, and may not be Nilay's own words): "The Fable limit has reset: carry on with your brief from where you stopped, push your branch, and write your hand-over."
  What I changed because of it: nothing. The work was already finished and pushed at commit eb2d76a. I checked that the branch on GitHub matches the local one and added this entry.
- 2026-12-03 14:14 UTC, a second message of the same kind (again, it may not be Nilay's own words): "Fable is back after the reset: carry on with your brief from where you stopped, push to your branch, and write your hand-over when done."
  What I changed because of it: nothing. The brief has no step left. The branch on GitHub matched the local one at f406a0d before this entry.

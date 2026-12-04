Status: finished
Review: the orchestrator's review of this part must be a designer review of the before/after shots in `docs/design/fix-2026-12-04/pdes03/` (opus, high) against the spec.
Model and effort I ran as: opus, medium

What I did: Ported plskin's shell look onto main on kit v2 (Screen with one header API, floating tab bar with inset, error, not found, offline bar with saved time and Retry, consent card, stub, theme bridge), keeping main's later behaviour. Cold open now waits on readiness only, with a failed load still letting the splash go. Removed the party bar from the Plans tab. Added `useOptimistic` (phone and web twin), the exportable kit-only scan, tests, and before/after shots.

Files changed:
- apps/mobile/src/shell/: AppTheme.tsx (new), ConsentCard.tsx, ErrorBoundary.tsx, NotFound.tsx, OfflineBanner.tsx, RootLayout.tsx, Screen.tsx, Shell.tsx, StubScreen.tsx, TabsLayout.tsx, api.ts (marks the time of each API answer), coldOpen.ts (new), frame.tsx (new: motion numbers, tab-bar inset, `useTabBarInset`), optimistic.ts (new), savedAt.ts (new), standIns.tsx (new), dev/shots-pdes03.mjs (new)
- apps/mobile/src/shell/__tests__/: kitScan.ts (new helper), reskin.test.tsx (new) + __snapshots__/reskin.test.tsx.snap, frame.test.tsx (new), optimistic.test.tsx (new), components.test.tsx, tabsLayout.test.tsx
- apps/mobile/src/features/party/__tests__/routes.test.ts (one assertion, see below)
- apps/mobile/app/(tabs)/plans.tsx, apps/mobile/app/+html.tsx (new)
- apps/web/src/consumer/lib/optimistic.ts (new), apps/web/src/consumer/test/optimistic.test.ts (new)
- docs/design/fix-2026-12-04/pdes03/README.md, before/*.jpg (28), after/*.jpg (28)

Wiring files touched: none of the layout wiring files (`app/_layout.tsx` and `app/(tabs)/_layout.tsx` still re-export RootLayout and TabsLayout, unchanged). Route files touched: `app/(tabs)/plans.tsx` (party bar removed, v1 Button gone) and `app/+html.tsx` (new).

Stand-ins the kit lacks (in `src/shell/`):
- `standIns.tsx` `TintedButton`: the kit's tinted small button plus a `testID` (kit v2 `Button` takes no testID; the consent buttons' test IDs `consent-<type>-yes|no` must stay).
- `ConsentCard.tsx` `consentIcon`: kit v2 has no `device-mobile` icon (Members passes it); it draws `users` instead.

Tests run and result:
- `pnpm install --frozen-lockfile`: fails in this container with `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp build scripts not approved). Same on the starting commit; packages are installed and everything below runs. Separately, turbo could not start pnpm here ("Exec format error": pnpm's own 12.23.0 native binary was never installed); I ran pnpm's `install.js` in the container's tool folder (outside the repo) to fix it.
- `pnpm turbo run lint typecheck test --filter=@tonightly/mobile --filter=@tonightly/web` (run with `--concurrency=1 --continue` for memory): lint and typecheck pass for both; tests:
```
@tonightly/mobile:test:  Test Files  1 failed | 43 passed (44)
@tonightly/mobile:test:       Tests  3 failed | 705 passed (708)
@tonightly/web:test:  Test Files  23 passed (23)
@tonightly/web:test:       Tests  296 passed (296)
 Tasks:    11 successful, 12 total
```
- The 3 failures already fail on the starting commit ad6fffa (run there with the same files): `src/features/party/__tests__/screens.test.tsx` > Host a party (createParty) > "creates a party on the real route and opens it, with the share link ready", "stops a party with no name or one that starts too soon, in plain words, without calling the API", "shows the API's refusal and keeps the form". Not counted.
- Old assertions changed because this brief changes the behaviour: `components.test.tsx` error title ("Something went wrong" → "Something went wrong on this screen.") and not-found title ("We couldn't find that page" → "We can't find that page."); `tabsLayout.test.tsx` scene colour now the v2 page colour (was the old kit's); `features/party/__tests__/routes.test.ts` "the Plan tab links to Host a party and Your parties" now checks the links are gone. `tabs.test.ts`, `tabsLayout.test.tsx`, `shell-walk.test.tsx`, `plansy-build.test.tsx` all pass.

Self-check against the brief:
- `src/shell/ui.tsx` does not exist and nothing imports it: reskin.test "src/shell/ui.tsx does not exist and no file imports it" (resolves every import in src/ and app/).
- The scan covers src/shell, fails on off-scale spacing, is importable: `kitScan.ts` (no tests in it; checked) exports `scanFolders`, `scanSource`, `scannedFiles`, `SHELL_EXCEPTIONS`, `SPACING_SCALE`; reskin.test flags `paddingHorizontal: 9`, `gap: 6`, `marginTop: 1`, `marginBottom: -6`, hex, rgba, fontSize, lineHeight, radius, v1 import; passes on-scale values, tokens, comments; finds nothing in src/shell beyond the named exceptions. Named exceptions: `AppTheme.tsx` (v1 import: the theme bridge), `DevKit.tsx` (v1 import: dev-only old-kit gallery), `brand.tsx` (hex: the mark's fixed colours).
- Shell parts render in light and dark: reskin.test snapshots (not found, error, offline with and without time, consent asking/answered, stub, Screen with header), and the two themes differ only in colour.
- Error, not-found, offline copy and handlers: reskin.test "error, not found and offline" (Try again, Go to Today, Retry each call their handler; the offline time "6:12pm" shows, and is left out with no saved time); consent Yes/No keep test IDs and equal styles.
- Inset on a tab and not off it: frame.test (Screen on a tab ends at 64 + 34 + 16 = 114; off a tab 34 + 24; sticky bottom bar lifted; `useTabBarInset` gives 114 on a tab and 0 off).
- Plans tab has no host-a-party or your-parties: frame.test "has no party bar" and routes.test.
- Cold open: frame.test `splashCanHide` table (fonts failed or services failed still hide), hook holds through 60 s of timers when not ready, hides once on the frame after ready, asks for the 180 ms fade, a services failure (keychain and memory both) calls `onFailed` and shows the error screen; RootLayout and coldOpen.ts contain no setTimeout or setInterval.
- Optimistic (phone and web): success keeps the patch; failure reverts and shows "Couldn't save that. Try again." with Try again (which saves again); undo in the window makes no call; expiry makes one call; unmount/detach during the window makes exactly one call; a late failure of an older write does not overwrite a newer value; newest failing goes back to the last confirmed value; 10 s window for calling a plan off. 14 phone tests (incl. the hook on a screen with the kit Toast) and 11 web tests.
- Existing Screen callers compile and their tests pass: typecheck passes; the props `children`, `bottom`, `scroll`, `padded`, `style`, `testID` are unchanged (`header` is new and optional).
- Shots: `docs/design/fix-2026-12-04/pdes03/before/` and `after/`, same 28 names each: `cold-open`, `today-bottom`, `plans-top`, `plans-bottom`, `offline`, `not-found`, `error`, each `-393-light|dark` and `-320-light|dark` (cold open taken on a throttled network). Missing: none of the asked states; the native splash cross-fade cannot be shot from the web build. No personal data (test fakes only).
- Hand-over says Status: finished and is pushed: this file.

Known limits:
- Cold open on web is still white at the first byte: the web build's output is `"single"` (app.json), and Expo uses `+html.tsx` only for `"static"`. The bundle now paints the page colour as its first act (`paintWebPage`), but on a slow network the template paints first (see `after/cold-open-*`).
- The floating tab bar's shadow and dark edge come from the kit's `TabBar`: it uses `elevation(theme, "lg")` (light: shadow.lg; dark: a `hair` hairline), not shadow.md / `line` as the spec asks. I did not edit the kit.
- Today and Explore still stop above the tab bar (as before): their screens draw their own scroll views, so the shell keeps their scene above the bar (`OWN_SCROLL_TABS` in TabsLayout.tsx) until they take `useTabBarInset`; otherwise Explore's search button (`bottom: 24`) would sit under the bar. Plans, Activity and Me use `Screen` and get the floating bar with the inset.
- Parties have no entry from the Plans tab until pdes08 moves it into the Plans screen (/party/new and /parties still open by link).
- The error screen keeps a second plain button, Go to Today, beside Try again (existing tests and the old behaviour need it).
- The offline time is the last API answer in this session (memory only): a cold start while offline shows no time.
- Undo toasts stay exactly as long as the undo window (6 s, 10 s for calling a plan off) per the spec, below the kit's 8 s floor for toasts with an action (WCAG 2.2.1 note in the kit). With a screen reader on, the kit would give 30 s; the helper does not yet.
- The revert fade: phone uses a 180 ms LayoutAnimation opacity (native only); web exports `REVERT_FADE_MS` for screens to use.
- `ShellProvider` now shows the error screen (with Try again) when the services fail even on memory; before, the app stayed on the splash.

What is left or risky (files outside this part, exact change):
- `apps/mobile/public/index.html` (new, pdes02 or whoever owns the web template): the Expo single-page template plus `<style>html,body{background-color:<v2 light bg #F5F6F8>}@media (prefers-color-scheme: dark){html,body{background-color:<v2 dark bg #17181C>}}</style>`; or set `web.output` to `"static"` in `apps/mobile/app.json` (pdes02), where `app/+html.tsx` already does it.
- `packages/ui-native/src/v2/structure.tsx` `TabBar` (pdes01): light `elevation(theme, "md")` instead of `"lg"`; dark a 1-point `line` border instead of the `hair` hairline. Also `Button` could take `testID` (then `standIns.tsx` goes), and `ICONS` could add `device-mobile`.
- Screens in `features/**` on a tab that draw their own scroll view or floating button, to take `useTabBarInset()` from `@/src/shell/frame` (add it to `contentContainerStyle.paddingBottom`, or to the button's `bottom`), then remove their route from `OWN_SCROLL_TABS`: `features/tonight/TonightScreen.tsx` (ScrollView, `paddingBottom: insets.bottom + 32`), `features/explore/ExploreScreen.tsx` (FlatList), `features/explore/FeedScreen.tsx` (opened inside the Explore tab), `features/search/SearchEntry.tsx` (`position: absolute, bottom: 24`). Off-tab screens with their own scroll views need no inset: place, event, ask, plan Pitch and Result, search, onboarding Welcome.
- `useOptimistic` is not yet used by any screen (screen groups adopt it).

## Founder said
nothing

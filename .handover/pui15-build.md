Status: finished
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), high
What I did: Built the after-save flow in `features/suggest/afterSave/`: toast, then the "More like this" tray (1 to 3 items, one reason each), with the switch OFF by default (Q9 plan default (b)).
The save store now announces a new save (`onSaved`); the host listens, shows the toast, and only when the tray is switched on shows the tray after it. The 3 items come through a `MoreLikePort` with a fixture (made-up venues) until `GET /explore` is on main.
Closing: scroll, 8 seconds, ×, "Don't show after saves" (also switches the tray off, kept on the phone), opening an item. At most one tray in 10 minutes (kept on the phone). Undo on the toast stops the tray.
Files changed:
- apps/mobile/src/features/explore/hub/saves.ts (export `Target`; new `onSaved()` listener list; `toggle(target, name?)` announces a heart turned ON, never off, never a failure)
- apps/mobile/src/features/suggest/afterSave/model.ts, controller.ts, AfterSaveTray.tsx, AfterSaveHost.tsx, fixturePort.ts, index.ts
- apps/mobile/src/features/suggest/afterSave/__tests__/controller.test.ts, screen.test.tsx
- apps/mobile/src/features/suggest/afterSave/dev/shots-pui15.mjs
- .shots/pui15/{toast,tray}-{light,dark}.png
- .handover/pui15-build.md
Wiring files touched: none (saves.ts is the named mount file). The host is NOT mounted in the app yet: see "What is left or risky".
Tests run and result:
- `pnpm lint` (apps/mobile): pass (no output).
- `pnpm typecheck` (apps/mobile): pass, after building the unbuilt workspace packages `analytics`, `fixtures`, `geo`, `huddle-engine` with `pnpm build` (turbo not needed).
- `timeout 900 pnpm test` (apps/mobile): pass. "Test Files  47 passed (47) / Tests  722 passed (722)". Of these, 32 are new (21 controller, 11 screen: layer, host with the real save hook).
- Shots: `node apps/mobile/src/features/suggest/afterSave/dev/shots-pui15.mjs` wrote 4 shots at 390 wide, 2x, light and dark (checked by eye).
Self-check against the brief:
- 0.3 (row 133.15 "Done when": tests for each close path, the 10-minute limit and the off switch; default shows only the toast; shots of toast and tray):
  - each close path: controller tests "× closes it", "8 seconds close it, and 7.9 do not", "scrolling closes it", plus screen tests for ×, 8 s, scroll, "Don't show after saves", opening an item. The screen reader case (toast stays 30 s, tray waits) has its own test.
  - 10-minute limit: "a second save inside 10 minutes gets the toast only; at 10 minutes the tray is back", plus kept across a restart, and a clock set back does not lock it.
  - off switch: "Don't show after saves" closes the tray, writes `{trayOn:false}`, next save is toast only, per person.
  - default only toast: controller test (port never asked) and screen test (default layer) and host test with the real `useSaves` heart (toast, Undo takes the save back, no tray).
  - shots: `.shots/pui15/toast-*.png`, `tray-*.png`.
- Older tests in the packages touched still pass: whole apps/mobile suite 722/722. Lint and typecheck pass.
- Hand-over says `Status: finished` and is pushed.
Known limits:
- Shots are of the kit parts on a plain Explore backdrop (one ExploreCard), not of the running app: the host is not mounted in the shell yet and the app build was not run here. Thumbnails are empty tiles because the fixture has no photos.
- On web (react-native-web) the kit's toast thinks a screen reader is always on and stays 30 s, so on the web preview the tray comes 30 s after the save. Native uses the real setting (8 s without a reader). This is the kit's own rule (pui29).
- No analytics events were added (the tracking plan is a separate file).
- "Closes on scroll" works through `notifyAfterSaveScroll(y)`; no list calls it yet.
- The fixture port always returns the same 3 made-up places; the real port will rank them.
What is left or risky (files I may not touch):
1. Mount the host once inside the tab shell: in `apps/mobile/src/shell/TabsLayout.tsx` (or `RootLayout.tsx`) render `<AfterSaveHost bottomOffset={tabBarHeight + insets.bottom} onOpenItem={(i) => router.push(i.kind === "event" ? `/event/${i.id}` : `/place/${i.id}`)} />` (import from `@/src/features/suggest/afterSave`). Until then no toast shows at all from this code.
2. Pass the name so the tray says "More like Lantern House": the heart handlers in `place/PlaceScreen.tsx`, `event/EventScreen.tsx`, `explore/ExploreScreen.tsx`, `explore/FeedScreen.tsx`, `explore/components/TrendingNow.tsx`, `tonight/TonightScreen.tsx` call `saves.toggle(target)`; change to `saves.toggle(target, place.name)`. Without it the tray says "More like this".
3. Scroll: in the lists of those screens add `onScroll={(e) => notifyAfterSaveScroll(e.nativeEvent.contentOffset.y)}` and `scrollEventThrottle={16}`.
4. When `GET /explore` is on main: write a `MoreLikePort` that calls it (a "like this" request for the saved id, 3 results with one reason each) and pass it as `port` to the host.
5. Q9 (Nilay): to turn the tray on by default, change `DEFAULT_SETTINGS.trayOn` in `afterSave/model.ts` to `true` and the "a broken saved value counts as off" rule in `controller.ts` `load()`. A settings row that calls `controller.setTrayOn()` is not built (no settings screen file was in scope).
6. Plan row says "pex02 merged": the personal-reason rule uses `shownReasons` with personalisation off by default; pass `personalised` to the host when the person's setting is on.
Blocked on (only if blocked): n/a

## Founder said
nothing

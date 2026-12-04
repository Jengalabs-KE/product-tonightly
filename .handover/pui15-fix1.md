Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: Fixed the three majors of `.review/pui15-r1.md`: the host is mounted once in the root layout and the six screens pass names and scroll; Undo only removes a save that is still there, and unsaving by the heart closes the toast; with a screen reader the tray stays 30 s and is announced.
Also fixed on lines I changed: finding 7 (one controller per phone and person; port and personalisation set by effect, not by rebuild) and finding 8 (`toggle(target, name, { quiet: true })`, used by "Notify me").
Files changed:
- apps/mobile/src/features/explore/hub/saves.ts (`saveStore.unsave`, `onUnsaved`, `quiet` option, `saveNameOf`)
- apps/mobile/src/features/suggest/afterSave/{AfterSaveHost.tsx, controller.ts, model.ts}
- apps/mobile/src/features/suggest/afterSave/__tests__/reader.test.tsx (new)
- apps/mobile/src/features/explore/__tests__/afterSaveWired.test.tsx (new)
- apps/mobile/src/shell/__tests__/afterSaveMount.test.tsx (new)
- .handover/pui15-fix1.md
Wiring files touched: shell/RootLayout.tsx (mount; open an idea), features/place/PlaceScreen.tsx, features/event/EventScreen.tsx, features/explore/ExploreScreen.tsx, features/explore/FeedScreen.tsx, features/explore/components/TrendingNow.tsx, features/tonight/TonightScreen.tsx. `shell/TabsLayout.tsx`: not touched (the root layout is enough: pushed place and event pages sit on the root stack, above the tabs).
Findings:
- 1 (major): host mounted in RootLayout; names passed; scroll wired. Tests: afterSaveMount (real RootLayout), afterSaveWired.
- 2 (major): Undo uses `unsave` (only if still saved); the same heart off closes the toast via `onUnsaved` -> `controller.unsaved`. Tests: afterSaveWired (Undo while saved; heart off; Undo after another removal), reader.test (controller.unsaved).
- 3 (major): tray 30 s with a reader (`TRAY_READER_MS`), announced "More like <name>, 3 ideas" once on opening. Tests: reader.test (8 s open, 30 s closed, announced once; reader off still 8 s).
- 7 (minor): controller built per kv+who; `setPort`, `setPersonalised`. Test: afterSaveWired "a new port object ... does not drop the toast".
- 8 (minor): bell is quiet. Test: afterSaveWired "Notify me".
- 4, 5, 6, 9, 10: not in scope or not on a line I changed; left as they are.
Tests run and result:
- `timeout 900 pnpm exec vitest run src/features/suggest src/features/explore src/features/tonight src/shell`: pass. "Test Files  20 passed (20) / Tests  252 passed (252)".
- Whole apps/mobile suite: "Test Files  50 passed (50) / Tests  736 passed (736)".
- `pnpm typecheck`: pass. `pnpm lint`: pass (no output; I first fixed one lint error about reading a ref in render).
- Before/after check: with Undo put back to a plain toggle, "Undo after the save went another way never saves it again" fails; with `unsave` it passes.
Self-check against the brief:
- Saving from a place page shows the toast: afterSaveMount renders the real RootLayout around PlaceScreen and finds the toast.
- Exactly one host: both tests assert exactly one toast after one save (the layout mounts one host; the wired tests mount one).
- Six screens pass the name: place (`place.name`), event (`event.title`), Explore (search results and rows), Feed, Trending now, Tonight (Right now and For you) all pass `saveNameOf(item)`; non-place/event items pass none, so the tray says "More like this". Tests: place and event name checked in afterSaveWired; the other four are by reading the code (one-line change each), not by their own test.
- Scrolling a wired list closes the tray: afterSaveWired scrolls the place page (real onScroll through react-native-web).
- "Notify me": test shows no toast, no tray with the tray switched on.
- Save, unsave by heart, toast gone; Undo cannot save again: both tested.
- Undo while still saved removes the save: tested.
- Screen reader on: tray open at 8 s, closed at 30 s, announced once: reader.test.
- Screen reader off: tray closes at 8 s; the 10-minute limit, off switch, default-off tests are the older ones and still pass.
- Hand-over `Status: finished` and pushed: see `git log` of this branch.
Known limits:
- The tray is still OFF by default (Q9), so the fixture's made-up places never show to a user. The port is still the fixture.
- Bottom offset in RootLayout is a guess from the tab bar's look (`max(inset,25)+64+12`); on pushed pages it floats a little high. Needs a look on a phone.
- Tonight, Feed, Explore row, Trending screens have no screen test of their own for the name or scroll; same code shape as place.
- Review minors 5, 6, 9 are untouched; 10 is a design note.
What is left or risky:
- A real `MoreLikePort` when `GET /explore` is on main; Q9 for the tray default; a design check of toast position on pushed pages.
- task pui13 also edits TonightScreen.tsx: my edit there is three small changes (import, ScrollView props, two toggle calls).

## Founder said
nothing

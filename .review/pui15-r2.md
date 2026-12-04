Round: 2
Findings: 3
Blockers: 0
Majors: 1

Reviewed: `origin/oracle/pui15` at c69e3a4. Fix diff `git diff 01c0fe3f origin/oracle/pui15` (15 files), with `.review/pui15-r1.md` and `.handover/pui15-fix1.md`.
Reviewer: opus, effort high. A fresh session that did not write this code and did not do round 1.

## Findings

1. [major] apps/mobile/src/features/suggest/afterSave/AfterSaveHost.tsx:37 On the web app, round 1's major 3 is only half fixed, and the 8-second rule is broken for everyone. `apps/mobile` is also the web build (`build:web`), and react-native-web 0.21 does two things here. First, `isScreenReaderEnabled()` always resolves `true` (`react-native-web/dist/exports/AccessibilityInfo/index.js:13-16`; the fix's own test says so at `afterSaveWired.test.tsx:73`). So every web user with the tray switched on gets a 30-second tray, never 8 seconds. Second, `announceForAccessibility` is an empty function there (same file, line 79), and the tray (`AfterSaveTray.tsx:31`) has `role="region"` but no `aria-live`. So a web screen reader user is still never told the tray opened. Case: Chrome with NVDA, tray on, save a place. The tray opens and stays 30 s, and nothing is spoken. Without a reader, the tray also stays 30 s. Fix: on `Platform.OS === "web"`, do not trust `isScreenReaderEnabled`. Keep the 8 s, but pause the timer while the tray has keyboard focus or the pointer is over it (WCAG 2.2.1). Give the tray a polite live region (for example a visually hidden `role="status"` / `aria-live="polite"` line with `WORDS.announce(...)`), as the kit's Toast does. Add a test with `Platform.OS` set to web. Note: the kit's own Toast (`packages/ui-native/src/v2/controls.tsx:364,370`) has the same 30-seconds-for-everyone fault on web. That is outside this row, so it is not counted here. It should go on the kit's list.
2. [minor] apps/mobile/src/features/suggest/afterSave/controller.ts:163 `unsaved()` acts only while the toast is still up. Case: tray on, a slow ideas source (the real `GET /explore` port, not the fixture). The person saves X, the toast ends, the ideas are still on their way, and the person then turns X's heart off. `unsaved` returns at once (no toast), `run` is not moved on, and when the ideas arrive the tray "More like X" opens for a place they just unsaved. The same applies if the tray is already open. Fix: remember the target of the current run. In `unsaved`, if it matches, move `run` on and clear `ready`, whether or not the toast is up. Optionally close an open tray for that target. Add a controller test (save, `toastEnded`, `unsaved`, then let the ideas resolve: no tray). Shown here by a throwaway probe test (not committed): a port that answers late, `saved` → `toastEnded` → `unsaved` → answer, and the tray opened with `name: "X"`.
3. [minor] apps/mobile/src/features/suggest/afterSave/AfterSaveHost.tsx:38 Turning a screen reader on while the tray is open does not lengthen it. `setReader` only changes the flag, and the timer set in `openTray` (`controller.ts:194`) keeps its 8 s. Rare, but it is the moment a person may most need the time. Fix: in `setReader(true)`, if a tray is open, restart its timer with what is left of `TRAY_READER_MS`.

## Round 1 majors

1. **Fixed.** Host mounted nowhere; no scroll; no names.
   - One host: `shell/RootLayout.tsx:101`, beside the root `Stack`. It is the only `<AfterSaveHost` outside tests (grep). Pushed place and event pages are on the root stack, and no route uses a native modal `presentation`, so the toast floats above them (kit `Toast` is `position: absolute`).
   - Test: `src/shell/__tests__/afterSaveMount.test.tsx` renders the real `RootLayout` around `PlaceScreen` and finds exactly one toast after one save. `afterSaveWired.test.tsx` covers the place page (name, one toast, scroll closes the tray) and the event page (title, one toast).
   - The four screens with no test of their own, checked by reading:
     - Tonight: Right now (`TonightScreen.tsx:154`) and For you (`:189`) pass `saveNameOf(item)`. The page `ScrollView` (`:58`) reports scroll. Trending inside Tonight (`:77`) scrolls with that page.
     - Feed: the heart (`FeedScreen.tsx:112`) passes `saveNameOf(item)`. The `FlatList` reports scroll (`:181`).
     - Explore: row hearts (`ExploreScreen.tsx:193`) and search results (`:274`) pass the name. The browse `ScrollView` (`:156`) and the results `FlatList` (`:298`) report scroll. The map view has no hearts.
     - Trending: `TrendingNow.tsx:69` passes the name. It has no list of its own; it sits in Explore's browse page and Tonight's page, which both report scroll.
   - `saveNameOf` gives `name` for places and `title` for events, which matches `PlaceItem.name` and `EventItem.title` in `hub/cards.ts`.
2. **Fixed.** Undo used `toggle`.
   - `AfterSaveHost.tsx:114` now calls `saveStore.unsave`, which only removes a save that is still there (`saves.ts:93`).
   - Turning the same heart off sends `onUnsaved`, and `controller.unsaved` closes the toast with no tray after it.
   - Tests in `afterSaveWired.test.tsx`: "Undo while still saved removes the save", "turning the same heart off closes the toast", "Undo after the save went another way never saves it again". Plus `reader.test.tsx` "unsaved() closes the toast for the same target only".
   - Race checked by reading: the store's toggle is optimistic and blocks a second call while one is pending, so Undo during a pending heart-off is a no-op and cannot save again.
   - Gap: finding 2 (toast already gone).
3. **Fixed on iOS and Android; not on web** (finding 1). With a reader the tray stays 30 s (`TRAY_READER_MS`) and is announced once: "More like <name>, 3 ideas". Test: `reader.test.tsx` (open at 8 s, closed at 30 s, announced once; reader off still 8 s). The announce effect hangs on the `tray` object, which only changes when the tray opens or closes, so it speaks once per tray.

## Minors 7 and 8, changed by the fix

- 7 (controller per phone and person): **fixed.** The controller is built from `kv` and `who` only. `setPort` and `setPersonalised` run from effects. Test: "a new port object on a re-render does not drop the toast". `RootLayout` passes no port, so the fallback fixture port is fixed by `useMemo([])`.
- 8 (`quiet` for "Notify me"): **fixed.** The bell calls `toggle(target, undefined, { quiet: true })` (`FeedScreen.tsx:118`). Quiet sends neither the save nor the unsave event. The heart is hidden on bell rows (`target && !notify`). Test: "Opening soon's Notify me" shows no toast and no tray with the tray on. (The bell still sends `place_saved` analytics; that was there before the fix and is not counted.)

## Looked for, nothing found

- Exactly one host and one toast per save: one host in the root layout, one `onSaved` listener per controller, removed on cleanup.
- Stale listeners and timers:
  - Unmount and a change of person (`who` changes on sign-in or sign-out) run the effect cleanup. It removes the save and unsave listeners, clears `active` and the ref, and calls `dispose()`, which clears the tray timer and moves `run` on so a late answer is dropped.
  - The reader listener is removed. The `isScreenReaderEnabled` answer is guarded by `live`.
  - `announceForAccessibility` runs only from a mounted effect.
- Tray off by default: `DEFAULT_SETTINGS.trayOn` untouched. Default-off tests still pass (see Tests). The place-page test checks no tray after a save by default.
- Scope: the fix touched `RootLayout` and six screens beyond the afterSave files. Each change is the wiring that round 1 asked for in finding 1, and nothing else.
- No secrets, no personal data (fixtures are made up), no `main` change, no workflow change, no vendor name in code.

## Tests

Run here on c69e3a4, in a detached worktree. Steps: `pnpm install --frozen-lockfile --config.strict-dep-builds=false`, then build `analytics`, `fixtures`, `geo` and `huddle-engine` (`pnpm --filter ... run build`, all `Done`). Each step ran under `timeout 900`. Total time was well under 15 minutes.

- In `apps/mobile`: `pnpm exec vitest run src/features/suggest src/features/explore/__tests__/afterSaveWired.test.tsx src/shell/__tests__/afterSaveMount.test.tsx`
  ```
   Test Files  5 passed (5)
        Tests  46 passed (46)
  ```
  This covers round 1 major 1 (`afterSaveMount.test.tsx`, `afterSaveWired.test.tsx`), major 2 (the three Undo and heart-off cases in `afterSaveWired.test.tsx`), major 3 (`reader.test.tsx`), and the older `controller.test.ts` and `screen.test.tsx` (default off, 10 minutes, off switch).
- `pnpm typecheck` (`tsc --noEmit && tsc -p tsconfig.node.json`): pass, no errors.
- `pnpm lint` (`eslint .`): pass, no output.
- Not run:
  - The full apps/mobile suite (the brief says not to).
  - The web build in a browser with a real screen reader. Finding 1 rests on reading react-native-web's source and the fix's own test comment.
  - No test here needs a database. No GitHub Actions.

Tests: pass
Verdict: fix needed

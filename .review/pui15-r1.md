Round: 1
Findings: 10
Blockers: 0
Majors: 3

Reviewed: `origin/oracle/pui15` at 3f516b8 (forked from main at e5260c04), diff `origin/main...origin/oracle/pui15`, and `.handover/pui15-build.md`.
Reviewer: opus, effort high. A fresh session that did not write this code.

## Findings

1. [major] apps/mobile/src/features/suggest/afterSave/AfterSaveHost.tsx:66 Nothing in the app shows this work. `AfterSaveHost` is mounted nowhere. No list calls `notifyAfterSaveScroll`. No screen passes a name to `saves.toggle`. So in the running app a save shows no toast and no tray, "closes on scroll" never fires, and the title can only ever say "More like this". The builder says so plainly (hand-over items 1 to 3), and the files needed (`shell/TabsLayout.tsx` and the six screens) were outside this row's file list. So this is a gap in the plan, not the builder's fault. But the row's goal ("After a save: the toast, then the tray") is not met for a user. Fix: add a wiring row before pui15 counts as done. It mounts the host once in the tab shell, passes `place.name` or `event.name` from the six heart handlers, and adds `onScroll` and `scrollEventThrottle` to their lists. Or widen this row's file list and do it here.
2. [major] apps/mobile/src/features/suggest/afterSave/AfterSaveHost.tsx:91 Undo calls `saveStore.toggle`, which flips the heart and does not simply remove the save. Case: the person saves a place. The toast shows. Within 8 seconds they tap the heart again to unsave it. The toast stays and still says "Saved to Want to go". Then they tap Undo. The toggle saves the place again, without a toast, and the person is left with a save they undid twice. Fix: Undo removes the save only if it is still saved (`if (saveStore.isSaved(t)) toggle`, or a store `unsave(t)`). Also close the toast when the same heart is turned off: `saves.ts` could emit an "unsaved" event that the controller handles like `undo()`. Add a test for each.
3. [major] apps/mobile/src/features/suggest/afterSave/controller.ts:172 The tray closes after 8 seconds even when a screen reader is on, and it is never announced. `AfterSaveTray.tsx:31` has `role="region"` but no live region and no `announce`. A screen reader user is not told the tray appeared. They cannot reach the 3 items, the × or "Don't show after saves" before it goes. So the off switch the row promises "inside the tray" cannot be reached in normal use by that group. The kit's own Toast rule (pui29: 30 seconds with a screen reader, `READER_TOAST_MS`) shows the house standard. Fix: when `AccessibilityInfo.isScreenReaderEnabled()` is true, keep the tray open for 30 seconds (or until closed), and announce "More like <name>, 3 ideas" when it opens. Add a test like the toast's screen reader test.
4. [minor] (brief, not code) The build brief's "Done when" first line is "0.3". That is the plan row's size column, copied by mistake, not a test list. So the round-1 gate ("the build brief has Done when with a test per edge case") was not met by the brief itself. The builder made up for it: they judged against row 133.15's test column (each close path, the 10-minute limit, the off switch, default shows only the toast, shots), and each has a test. Fix: the brief generator should copy the plan row's tests column into "Done when", not the size.
5. [minor] apps/mobile/src/features/suggest/afterSave/controller.ts:121 When the clock is behind the last tray time (`now < last`), the tray is allowed at once. `load()` at line 105 does the same for a stored time in the future. If the phone's clock is set back, or a network time fix moves it back a few seconds just after a tray, a second tray can show inside 10 minutes. Changing the clock gets round the limit. Fix: when `now < last`, move `last` to `now` (start a fresh 10 minutes) rather than allow the tray. The test "a last time in the future does not lock it" would then check that the tray comes back 10 minutes after the clock fix, not at once.
6. [minor] apps/mobile/src/features/suggest/afterSave/controller.ts:140 Ideas that arrive late still open the tray, however late. With the real `GET /explore` port on a slow network, the tray can pop up 20 or 30 seconds after the toast has gone, while the person is on another screen. Fix: if the ideas are not ready within a short time after the toast ends (say 2 seconds), drop them. Add a clock test.
7. [minor] apps/mobile/src/features/suggest/afterSave/AfterSaveHost.tsx:73 The controller is rebuilt whenever `port` or `personalised` changes identity. A toast on screen and a tray waiting to open are then dropped without a word. `setPersonalised()` exists but is never used. Hand-over item 4 tells the wiring row to "pass it as `port`". An inline port (`port={explorePort(api)}`) would rebuild the controller on every render of the tab shell, so the toast would vanish whenever the shell re-renders. Fix: build one controller per `kv` and `who`. Keep `port` in a ref. Call `ctl.setPersonalised()` from an effect.
8. [minor] apps/mobile/src/features/explore/hub/saves.ts:131 Every `useSaves().toggle` that turns a heart on now sends a save event. That includes the "Notify me" bell on the Opening soon feed (`FeedScreen.tsx:117`). Once the host is mounted, tapping "Notify me" will show "Saved to Want to go · Undo" and a "More like this" tray. Those words are wrong for that tap. Fix: let callers opt out (for example `toggle(target, name, { quiet: true })`), or have the bell use its own wording. Fix it in the wiring row.
9. [minor] apps/mobile/src/features/suggest/afterSave/__tests__/controller.test.ts:1 No test checks that unmount stops the timers. There is no test that `dispose()` (or unmounting `AfterSaveHost`) clears the 8-second tray timer and drops a late answer. There is no test of a host remount inside 10 minutes either; the restart test builds a bare controller. The code looks right: `dispose()` clears `trayTimer`, and `saved().then` checks `disposed`. But the brief's "no timer left running after unmount" has no test. Fix: add a controller test (dispose with the tray open, advance 8 s, no state change, `vi.getTimerCount()` is 0). Add a host test (unmount and mount again within 10 minutes, then save: toast only).
10. [low] apps/mobile/src/features/explore/hub/saves.ts:131 The save event is sent only after the server answers. The heart fills at once, but on a slow mobile network the toast "Saved to Want to go" comes a second or more later. That is honest, since it shows only real saves, but it may look slow. Fix: none needed now. Note it for the design check once the host is mounted.

## The build's "Done when", judged

- "0.3": read as row 133.15's test column, as the builder did (see finding 4). **Met at the code level, not in the app.**
  - Each close path has a test. In controller tests: × at line 116, 8 seconds and 7.9 seconds at 122, scroll at 130. In screen tests: × at 105, 8 s at 113, scroll at 123, "Don't show after saves" at 132, opening an item at 143.
  - The 10-minute limit has tests at controller lines 153, 167, 172 and 180.
  - The off switch has tests at controller lines 195 and 210.
  - "Only the toast shows by default" has tests at controller line 38, screen line 53, and the host test with the real save hook at line 175.
  - Shots: `.shots/pui15/{toast,tray}-{light,dark}.png` are on the branch.
  - Not met for a user: the host is not mounted (finding 1).
- "Every older test in the packages you touched still passes. Lint and typecheck pass." **Met on the builder's evidence**: 722 of 722 apps/mobile tests passed, and lint and typecheck had no output. Re-run here: see Tests.
- "The hand-over says Status: finished and is pushed." **Met**: `.handover/pui15-build.md` on `oracle/pui15` at 3f516b8 says `Status: finished`.

## Rules (CLAUDE.md)

- No personal data: the fixture venues and "Lantern House" are made up. Store keys use the user ID only on the phone. Nothing is sent anywhere.
- No secrets, no hard-coded machine paths, no workflow files, no `main` changes, no vendor name in the code or the hand-over text.
- Off by default until Q9: met (`DEFAULT_SETTINGS.trayOn = false`, and a broken saved value counts as off).

## Tests

I ran these here on the reviewed commit, after `pnpm install --frozen-lockfile --config.strict-dep-builds=false`. Each ran under `timeout 900`.

- `pnpm --dir apps/mobile exec vitest run src/features/suggest/afterSave/__tests__/controller.test.ts src/features/suggest/afterSave/__tests__/screen.test.tsx`. The first run failed to load `screen.test.tsx` because the workspace package `@tonightly/analytics` was not built. That is a setup step, not a code fault. After building `analytics`, `fixtures`, `geo` and `huddle-engine` (`pnpm --filter ... run build`), the second run gave:
  `Test Files  2 passed (2)` / `Tests  32 passed (32)`
- `pnpm --dir apps/mobile run typecheck` (`tsc --noEmit && tsc -p tsconfig.node.json`): pass, no errors.
- `pnpm --dir apps/mobile run lint` (`eslint .`): pass, no output.
- Not run: the full apps/mobile suite, which the brief says not to run. No test here needs a database or a browser.

Tests: pass
Verdict: fix needed

# pfp2: phone app shell (M3-01, 02, 06, 10, 11, M5-02, M6-02, M8-02)

Status: finished

22 Dec 2026. Row PF33, group P2. Ran as: the model set in the brief, effort medium. (Model names are left out of committed files, as in `pft.md`; the session's reply gives it.) No helpers were started. Started from group T's branch, with `main` merged in at the start, midway and at the end.

**A new app build is needed.** This adds native libraries and a build-time switch. No phone build was made here, and nothing was tried on a phone.

## What changed, item by item

"Before" and "after" are the marks of `PREMIUM-FEEL-SCORES-2026-12-22.md`, from code, tests and the browser build. "Phone" still needs a real phone.

| Item | What changed | Before | After |
| --- | --- | --- | --- |
| M3-01 | Reanimated 4.7.1, Worklets 0.13.0, Gesture Handler 3.3, FlashList 2.3, `expo-haptics`, `expo-image`: the versions Expo 58 asks for. Touch root and haptics engine mounted in `RootLayout`. Android uses the phone's own touch feedback, so it respects the phone's setting. | No haptics at all | Haptics wired; phone |
| M3-02 | Pages fade in 150 ms under Reduce Motion, from the phone's setting or the app's switch. | Point 9: weak on every pushed page | Point 9: phone (code passes) |
| M3-06 | New shared `Pressable` in `src/ui/press.tsx`. Used by button, icon button, chip, segments, switch, search field, "See all" and "Open source". Thumbs slide on `snappy`. | Point 2: most show nothing, button jumps. Point 5: thumbs jump | Points 2 and 5: pass in the browser; feel needs a phone |
| M3-10 | The header fade runs in Reanimated. `frame.tsx` now takes its motion times from the kit. | Old `Animated` | Reanimated; frames need a phone |
| M3-11 | The tray's close, ideas and "Don't show" answer a press. `FreedAlert`'s buttons and chips got it from M3-06. **Partly wrong in the list:** the error and not-found buttons are kit buttons and already had a press. Nothing to change there. | Point 2: weak | Tray: pass. `FreedAlert`: weak until the kit's stepper has a press (M3-04). Error, not found: already pressed |
| M5-02 | `Screen` takes `list`. The list is the page's scroller and the header still shrinks. | Every row drawn at once | 31 of 1,000 rows drawn, 32 after a long scroll (FlashList, browser) |
| M6-02 | `SharedPhoto` in `src/ui`, the build switch, and page options for place, event and thing. | Point 6: weak | Still weak until P3 (M6-03) and P4 (M6-04) wrap the photos |
| M8-02 | The offline strip opens and closes its room. The tray fades out. Error and not-found content fades in. | Point 7: weak (strip, tray) | Strip and tray: pass in the browser. Error pages no longer pop |

Measured in the browser build:

| | Before | After |
| --- | --- | --- |
| Segment pressed | opacity 1 (nothing) | 0.85 |
| Button pressed | 0.97, no dim | 0.97 and 0.85 |
| Segment thumb | jumps | slides through every position |
| Offline strip | drops in at full height | 0 to 68 points on a spring; closes in about 180 ms |
| The same with Reduce Motion | not measured | thumb, strip and tray do not move; they fade |

## For the other groups

- **P1:** when the kit exports `Pressable` (M3-04), delete `src/ui/press.tsx` and its two lines in `src/ui/index.tsx`. Props here: `haptic`, `feedback="scale" | "dim"`.
- **P3 to P8:** import `Pressable` from `@/src/ui` now. It has no haptic unless you name one. Its `style` cannot be a function.
- **Long pages:** `<Screen header={h} list={(s) => <FlashList {...s} data={rows} renderItem={row} />} />`. Children go above the first row.
- **P3, P4:** wrap the photo on both sides: `<SharedPhoto kind="place" id={id}>`. Only one photo per thing may carry it on a page. The page must draw its photo at once.
- **Tests:** Reanimated is set up in `apps/mobile`. `packages/ui-native`'s test config is not, because no group owns it. P1 will need the same `inline` list.

## Files outside group P2's list, and why

- `apps/mobile/vitest.config.ts`: the new libraries must be inlined or no test loads. No group owns it.
- Snapshots in `features/me` and `features/onboarding`: only the segment thumb is now its own box.

`STATUS.md` was not touched. Suggested line: "pfp2 (phone app shell, M3-01 to M8-02): finished; needs a new app build and a phone check."

## Tests run

Unit tests only. No database tests.

```
apps/mobile          Test Files  110 passed (110)  Tests  1754 passed | 2 skipped (1756)  typecheck 0  lint 0
packages/ui-native   Test Files  16 passed (16)    Tests  1276 passed (1276)              typecheck 0  lint 0
```

New test files: `haptics`, `rootStack`, `screen`, `leaving` (shell), `press`, `sharedPhoto` (ui).

**Three older tests failed once each in full runs and passed on their own:** `pb6` (location off), `thing` (plan window) and `me/reskin` (Take after a plan). The last one waits for the title but not for the tags that load after it. The other two causes were not found. None of the three files was changed by hand here.

Looked at before and after, 390 and 1280 wide, light and dark: place (two tabs), offline, not found, Appearance, Plans. At rest they look the same. The after-save tray was looked at after only. The crash page and Today were not looked at in the browser; the crash page is covered by tests.

## Done when, line by line

- **Every item done or shown to be wrong, with its score:** yes, in the table. M6-02 is set up only; nobody sees it until M6-03 and M6-04.
- **M3-01 first and pushed at once:** yes, `0921a211`.
- **Reduced motion everywhere:** yes for every part changed here.
- **No new colours, nothing untrue on screen:** yes.
- **One commit per item:** yes, plus one commit for the snapshots.

## Known limits

- Not felt on a phone: springs, haptics, frames, and whether each tab keeps its scroll (M6-02 asks for that check).
- The shared-photo move uses a Reanimated feature that is off by default. If it looks broken on Android, set `android: false` in `src/ui/sharedPhoto.tsx`: those pages then fade.
- Today and Explore stay mounted together, so the same place can carry its tag on both. Check this on a phone once P3 adds the tags.
- The offline strip animates a height, which `design/MOTION.md` advises against. The work list allows it, and an overlay would cover Back.
- Switch and segment play `selection`, as `design/MOTION.md` says. The work list says `light`.
- The assigned branch's name does not follow the repo's `cloud/tonightly-<task>` rule (decision 146). Rename it when landing.

## What is left

Nothing in this group. Land the branch, make a new app build, then the phone check.

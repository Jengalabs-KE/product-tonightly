# pfp1: premium feel group P1 (rows PF33 and PF34)

Status: finished
Branch: `claude/tonightly-scores-doc-ftbvpu`, started from `origin/main` 61572e1d. Newer `origin/main` merges with no conflict and touches nothing in the kit or the phone app. It is not merged in here.
Run as: the model set in the brief, effort medium. The model name is in the session's reply, not in a committed file.

**It needs a new app build.** The kit now uses native parts (gesture handler, Reanimated, expo-image, FlashList). An old installed build will not run it.

## Read first: M3-01 came from the P2 branch

`main` does not have M3-01 (the libraries, the gesture root and the haptics engine), and nothing in P1 works without it.
I merged commit `a52cd059` of `origin/claude/product-tonightly-build-7z16cg`. I did not write that part. **Land that branch first, or together with this one.**
It brought: `apps/mobile/package.json`, `RootLayout.tsx`, `shell/haptics.ts`, `haptics.web.ts` and its test, `packages/ui-native/package.json`, `pnpm-lock.yaml`, `.handover/pfp2.md`.

## Items

No item was on `main` already. All files are in `packages/ui-native/`. Tests named "touch" are in `test/touch.test.tsx`.

| Item | What a person gets | Fix | Test |
|---|---|---|---|
| M3-04 | Everything you tap answers the same way | `v2/press.tsx`: shared `Pressable`. 0.97 on `snappy`, slight dim, optional haptic. A grouped row gets a highlight and keeps its size. Every tappable kit part uses it; the dim area behind a sheet stays plain | touch, "M3-04": press and back, reduced, own style kept, haptic, row |
| M3-05 | First-kit buttons, chips, tabs and cards feel like the new ones; thumbs slide | `components/Button, Chip, Tabs, Cards, Misc, Field, Badge` on the shared part. `v2/slide.tsx`: segment thumb and switch knob on a spring | touch, "M3-05": slides through the places between; reduced fades in place; knob moves 20 |
| M3-08 | Photos fade in over a colour or a blurred copy, never a hole | `Photo` in `v2/base.tsx` on expo-image, `blurhash` prop, 180 ms fade (150 reduced), `onError`. The Explore card no longer downloads a photo twice | touch, "M3-08"; `exploreCard.test.tsx`: failed photo, new photo, loaded photo |
| M3-09 | Same look, off the JavaScript thread | `Pop`, the sheet and the Huddle parts on Reanimated (`v2/move.ts` holds the springs) | touch, "M3-09"; the old play and huddle tests pass |
| M5-01 | Long lists stay quick | `v2/list.tsx`: `List` and sideways `CardRow` on FlashList, memoised rows | `test/list.test.tsx`: only the changed row draws again, `extraData`, gaps, sideways |
| M6-01 | The sheet follows the finger, snaps and leaves at the finger's speed | `v2/sheetFrame.tsx`, used by both `Sheet` names. Medium pulls up to tall when there is more to read. Comes back if the screen says no | touch, "M6-01" (7 tests); `test/settle.test.ts` |
| M7-01 | Throw a card to vote, catch it in flight | `SwipeCard` in `components/Huddle.tsx`: tilt, throw, catch, haptic at the line, vote once it has gone | touch, "M7-01" (4 tests); settle |
| M7-02 | The time slider clicks at each step | `TimeRangeSlider` on Gesture Handler, selection haptic each step | touch, "M7-02" |
| M7-03 | Swipe a row, hold a card | `v2/swipeRow.tsx`, `v2/pressMenu.tsx`. A haptic when they arm. Screen readers get the same actions | touch, "M7-03" (5 tests); settle |
| M8-01 | Toasts slide in and out; counts roll | `Toast` in `v2/controls.tsx`; `v2/roll.tsx` on the stepper and the cheers count | touch, "M8-01"; the old toast timing tests pass |
| M9-01 | Loading shapes the size of the real thing | `v2/skeletons.tsx`: card row, list row, place page, form | touch, "M9-01" |

Reduce Motion: every part above obeys the phone's setting and the app's switch. A dragged thing still follows the finger; nothing springs or slides by itself.

`List`, `CardRow`, `SwipeRow`, `PressMenu` and the skeletons are ready in the kit. No screen uses them yet: that is for the rows that own the screens.

## Tests run

- Kit: `Test Files  19 passed (19)`, `Tests  1320 passed (1320)` (before: 16 files, 1276 tests).
- Phone app: `Test Files  105 passed (105)`, `Tests  1707 passed | 2 skipped (1709)`. One full run before my edits had one failure, in the Me screens' snapshots ("Take after a plan"); it did not come back in later runs. I did not find out why.
- Type check clean: kit, phone app, and the phone app's server-test config. Lint clean: kit and phone app.
- The Android JavaScript bundle builds (`expo export --platform android`, nothing uploaded). This found a compile error the tests could not see; fixed. No native build was made.
- In Chromium with a real pointer: sheet (short, long, reduced), vote card, slider, swipe row, press menu, toast, and a list of 2,000 rows (about 35 on the page at a time). This found that a browser also taps the row when a swipe or a hold ends; fixed and tested.
- 326 snapshots were refreshed (320 kit, 6 phone app). I grouped the differences and read the groups: press style, sliding thumbs, the new image part, the sheet's frame.
- GitHub Actions: not run.

## Shared lines, outside `packages/ui-native/src/`

- `packages/ui-native/vitest.config.ts`, `test/setup.ts`, `test/stubs/expo-image.tsx`: the new libraries in jsdom.
- `packages/ui-native/scripts/build-gallery.mjs`: one `define`; without it the gallery page is blank.
- `apps/mobile/vitest.config.ts` (P2 changes it too): stand-in for expo-image, the kit's setup file, FlashList in the inline list. **Keep these when P2 lands, or screen tests will not load.**
- `apps/mobile/tsconfig.node.json`: the same stand-in, so Expo's global types stay out of the server tests.
- Snapshots: `apps/mobile/src/features/me` and `features/plus`.
- `STATUS.md` is not P1's file, so it is not changed. The orchestrator should add the P1 line when it lands.

## Known limits

- A sheet whose content scrolls is dragged by its top bar only, not by the content.
- A toast its screen removes early (for example on Undo) goes at once, with no slide out.
- Voting with the round buttons does not make the card fly.
- Avatars still use the plain image. No screen passes a `blurhash` yet, so photos fade in over a colour.
- `v2/motion.ts` (`usePress`, `useAppear`, `useRoll`) is still on the old animation part. Group T owns it. `Roll` uses it.
- `useAnimatedStyle` must name its shared values in its list, or tests and the gallery do not move. The note is in `v2/move.ts`.

## Needs a real phone (not checked, not claimed)

- The feel of the press, and every haptic.
- Smoothness on a cheap Android phone: sheet drag, vote card, long lists, photos.
- Gestures inside a sheet on Android, and Android back while a sheet is moving.
- On iPhone, a second sheet, the share sheet or the photo picker opening while a sheet leaves.
- The keyboard inside a sheet that can be dragged.
- The slider and the swipe row inside a scrolling page, and hold against tap.
- The photo fade.
- VoiceOver and TalkBack: the row, card and slider actions.
- Reduce Motion on and off, on both systems.

## Done when

- Each item listed with its fix and its test: yes, the table above.
- The type check is clean: yes.
- What needs a real phone is listed, not claimed: yes.

## Left

Nothing in P1. Next: land M3-01, then this; make a new app build; go through the phone list.

## Founder said

Nothing in this session.

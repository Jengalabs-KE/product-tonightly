# pkswipe-p1: swipe, sheet and press faults

Status: finished

Session: pkswipe-p1-a1. Model: Sonnet 5.6 (claude-sonnet-5-6), effort medium.
Branch: `oracle/pkswipe-p1-a1`. Committed, not pushed. No review has been run.

## What changed

| Fault | From | Result | Commit |
|---|---|---|---|
| In the browser a finger could not scroll the page from the vote card (and three other parts) | pfp1-c1 #1 | Fixed in all four: vote card, time slider, swipe row, press menu | c0ca8a8f6 |
| A medium sheet whose content arrives under a finger ended 42 points too low | pfp1-c1 #2 | Fixed | 0d92bbf94 |
| A card taken away at the instant of release lost its vote, and the round buttons stopped | pfp1-c1 #4 | Fixed: the vote is sent once | 0742b0e03 |
| The shared `Pressable` wiped out a caller's opacity or transform | pfp2-r1 #1 | **Skipped: main already has it fixed** | none |
| The search field cut off its text at large text sizes | OPEN-ITEMS, pui01 round 2 #1 | Fixed: a least height of 44, not a fixed one | fc71f4e91 |

Minor 3 of pfp1-c1 (offline vote looks unsent) is in the plan feature: left, as ordered.

- **Scroll:** a gesture's own settings wiped the `touchAction` given to its detector. The setting now also goes into the gesture, from one new file, `packages/ui-native/src/v2/webTouch.ts`.
- **Pressable:** the pfp2 finding was about `apps/mobile/src/ui/press.tsx`. That file is gone. `packages/ui-native/src/v2/press.tsx` keeps the caller's opacity and transform, and `test/touch.test.tsx` ("keeps the caller's own opacity and transform under the press") covers it. One case is left, found by reading only: a transform written as a string (`"rotate(3deg)"`) would still be replaced. No code writes one today.

## Tests

Each new test failed before its fix:

- `test/touchAction.test.tsx`, 4 tests, real gesture library, reads the element's style: all got `none`, expected `pan-y`.
- `test/sheetCatchUp.test.tsx`: the sheet stopped at 400, expected 358.
- `test/voteTakenAway.test.tsx`: no vote sent, expected one.
- `test/searchField.test.tsx`: height `44px`, expected a least height only.

(The last three were first run together in one file, then split so that each commit has its own.)

On the final code:

```
packages/ui-native  10 files (the 4 new, touch, v2, play, behaviour, snapshots, kit3)
                    Test Files  10 passed (10)   Tests  522 passed (522)
apps/mobile         askbar, plan screens, plan flow
                    Test Files  3 passed (3)     Tests  49 passed (49)
typecheck and lint  ui-native and mobile: turbo "8 successful, 8 total" (with the builds they need)
```

No browser test, no full suite, no GitHub Actions.

Changed older tests: one test in `test/v2.test.tsx` now asks for a least height of 44, not a height of 44. 12 snapshot lines were updated (4 in `snapshots.test.tsx.snap`, 8 in `v2.test.tsx.snap`). A script confirmed that each differs only by `touch-action: pan-y` or the search field's `min-height`.

## Done when

- **Each has a test that failed first:** yes for the four fixed faults (above). The `Pressable` one was not changed, so it has no new test.
- **Reduce Motion still gives a fade only:** no animation code changed. The Reduce Motion tests in `touch.test.tsx` pass.
- **Type check clean:** yes, ui-native and mobile.
- **What needs a real phone is listed, not claimed:** below.

## Not checked (needs a real phone or browser)

- Phone browser: drag up from the vote card, a slider handle, a swipe row and a press-menu card. The page should scroll, and sideways drags and holds should still work. Tests only prove the style is set.
- Phone browser: a long press on a press-menu card, now that the page may scroll from it.
- iOS and Android: the gestures now also carry `touchAction`, which the phone apps should ignore. Not tried.
- A medium sheet that loads under a finger.
- A vote card removed just as the finger lifts, on the phone's two real threads. The test holds the message back by hand.
- The search field at the largest iOS and Android text sizes. The text still stays on one line and shortens with "…", as designed.
- No new native library, so these changes need no new app build beyond the one pfp1 already needs.

## For the orchestrator

- **Base:** this branch starts at 76cfb9e5c. origin/main was already ahead at the start. I did not merge it. It has not changed `packages/ui-native`.
- **STATUS.md line** (new section, "swipe, sheet and press faults"): "In the browser a finger can scroll the page from the vote card, slider, swipe row and press menu. A medium sheet that loads under a finger lands right. A card removed as the finger lifts still sends its vote once. The search field grows with large text. The `Pressable` minor from pfp2 was already fixed. Not tried on a phone. Hand-over: `.handover/pkswipe-p1.md`."
- **STATUS.md corrections:** in the pfp1 section, only the offline-vote minor is still open. In the pfp2 section, only the Android VIBRATE permission is still open.
- **docs/OPEN-ITEMS.md:** delete the row "pui01 round 2, #1". No row to add.
- **Seen, not changed:** `apps/mobile/src/features/explore/v3/screens.tsx:329` draws a box with a fixed height of 44 and the same look as the search field. I did not check what it holds at large text sizes.

## Founder said

Nothing in this session.

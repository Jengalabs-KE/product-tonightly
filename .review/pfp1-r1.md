# pfp1, review round 1: the phone component kit

Round: 1
Findings: 11
Blockers: 1
Majors: 3

Reviewed: `origin/claude/tonightly-scores-doc-ftbvpu` (ac684e03) on a local merge, not pushed: `origin/main` (71d9a0ed), then `origin/claude/product-tonightly-build-7z16cg` (0117ff8c), then this branch.
pfp2 has moved past a52cd059 (its tip is now 0117ff8c). The two still merge with no conflict, type check, and pass each other's tests. One thing is left to join: finding 6.

How I checked: read the code and the libraries' source, ran the tests, and drove the real kit in Chromium with a real pointer, touch and keyboard. No phone was used. Where I say "on a phone", it comes from the library source, not from a device.

Paths are under `packages/ui-native/src/` unless they start with `apps/`.

## Blocker

**1. A sheet that closes while a finger is on it never goes away, and the app is frozen.** `v2/sheetFrame.tsx:154, 176-191, 202-205`. Both `Sheet` names, so every sheet in the app.

- Trigger: open a sheet, rest a finger on it, and let the screen close it. Examples: "Lock and decide" in `apps/mobile/src/features/plan/screens/Vote.tsx` closes after the server answers; Android back with a finger on the sheet.
- Result: the sheet stays at its full place, takes no touches, and covers the page. Close, Escape and a tap on the page do nothing. Only opening another sheet or killing the app ends it. Seen in every run with the finger still, with the finger dragging, and with the close asked by Escape.
- In the browser build, Enter on any button in a sheet that closes it does the same, every time. The gesture library treats Enter as a touch.
- Why: closing starts the way out, then sets `enabled: false` on the gesture. The library cancels the live touch, `onFinalize` calls `release(0)`, and that sends the sheet back to its rest. The way out never finishes, so `onLeft` never runs. The web, Android and iOS code of the library all cancel a live touch when a gesture is turned off.
- Smallest fix: a shared value `going`, set to `!open` in the layout effect. `release` returns after `held.set(false)` when it is true, and `onBegin` returns at once. I tried this in a copy: all the cases above then close. Add a test that calls `onBegin`, closes the sheet, then calls `onFinalize`.

## Majors

**2. A swiped vote is sent about 0.6 seconds after the finger lifts, and can be lost or replaced.** `components/Huddle.tsx:124-128, 142-144`.

- The card is off the screen after about 0.15 s, but `onVote` waits for the spring to come fully to rest: 0.62 to 0.65 s in the browser. The old card voted on release.
- Lost: swipe past the line (haptic, "IN" stamp), then leave the screen or switch to the list within that time. No vote is sent and nothing says so. "Done for now" is on the same screen.
- Replaced: swipe In, then tap the round Pass button for the next card. The first place gets Pass, and the In is lost.
- It also makes fast voters wait: a second swipe 0.35 s after the first does nothing. `design/MOTION.md` says nothing takes longer than 350 ms and nobody waits for an animation.
- Smallest fix: send the vote once the card is past the screen edge, and send a pending vote if the card unmounts. Ignore the round buttons' vote for a card that is already flying, or treat it as the next card's.

**3. A flick votes without passing the line.** `v2/settle.ts:33`.

- Trigger: move the card 29 points (the line is at 106 on a 353-wide card) at 650 points a second. It votes In, with no haptic and no stamp. A quick sideways brush is enough.
- The rule in this review's brief is that a swipe votes only past the line, and the old card worked that way. The branch's own test asks for the flick, so it was meant, but it is not in the work list.
- Decided after this review (22 Dec 2026, see the hand-over): a swipe votes only past the line. A flick short of it does not count.
- Smallest fix: return 0 when `voteSide` is 0, and drop the flick from the card's comment (`components/Huddle.tsx:99`) and from `test/settle.test.ts:26-27`.

**4. A swipe the phone cancels still runs the delete.** `v2/swipeRow.tsx:69-77, 91-92`.

- Trigger: pull the row past the full line, then the system takes the touch away (a call, a system gesture). The code passes speed 0, but the row is past the line, so the first action runs. Seen with a real touch cancel: `delete` ran.
- Same root: touch the row again at once after a full swipe, while it is still past the line, and the action runs twice. Seen at 10 ms, not at 40 ms.
- No screen uses `SwipeRow` yet, so nobody can hit it today. It should not reach the screens like this.
- Smallest fix: let `release` run the action only from an `onDeactivate` that was not cancelled. Pass `Infinity` as the full line in every other case. I tried this in a copy: both cases then behave.

## Minors

**5. A sheet that grows under a finger ends up cut off.** `v2/sheetFrame.tsx:106`. While held, a new height is ignored and never read again. A first-kit sheet that grew by 160 points while held ended 160 points below the screen, with its last buttons out of reach until it was opened again. Fix: work out the rest again on release.

**6. There are now two shared `Pressable`s.** `apps/mobile/src/ui/press.tsx` (pfp2) and `v2/press.tsx` (this branch). `@/src/ui` exports pfp2's, and pfp2 tells the screen groups to import from there. A pfp2 `Pressable` inside `SwipeRow` or `PressMenu` gets no screen reader actions and no guard against the browser's extra tap. The types differ too: `feedback="row"` does not compile with pfp2's, and `"dim"` does not exist in the kit's. Fix when landing: add `"dim"` to the kit's, then delete pfp2's file as its own note says.

**7. A closed sheet blocks taps for about 0.6 s.** `v2/sheetFrame.tsx:154`. It is off the screen after about 0.33 s but is removed at 0.62 to 0.64 s. A tap on the page in between is lost. Fix: end when it passes the bottom edge. The same change to the clamped spring in `v2/move.ts:32` would help finding 2.

**8. Reduce Motion: a voted card cannot be caught.** `components/Huddle.tsx:154`. `onBegin` stops `x` but not the fade, so the vote is sent while the finger holds the card. Fix: also stop `seen`, and set it back to 1.

**9. A cancelled swipe leaves the IN or PASS stamp on the card.** `components/Huddle.tsx:161`. The card goes back to the middle and still says IN. No vote is sent. Fix: clear `side` and the stamp there too.

**10. Changing `detent` while a sheet is open does nothing.** `v2/sheetFrame.tsx:83`. The old sheet followed it. I found no screen that changes it while open. Fix: follow the prop, or say so in its comment.

**11. Browser build of the phone app only.** A finger cannot scroll the page when it starts on the vote card (`components/Huddle.tsx:151`): 0 points scrolled, against 309 when it starts beside it. The slider, swipe row and press menu use the same setting. Fix: `touchAction: "pan-y"`. Also, pressing Enter twice on a button in a closing sheet ran it twice.

## What holds

- **Callers:** no caller breaks. Props, `style`, `ref`, `testID`, roles and states are kept, and every caller type checks. No screen passes a `style` function to a kit part.
- **Disabled and busy:** four quick clicks on a button that turns itself off gave one call, for both kits' buttons and the shared press. None stayed pressed in.
- **Runs once:** a normal swipe, full row swipe, menu choice (also on a double click) and hold each ran once. A hold does not also tap the card.
- **Undo:** the toast's action still works, and its 8 and 30 second rules are unchanged.
- **Sheet:** drag to close, reopen, Escape, and coming back when the screen says no all work with no finger resting on it.
- **Reduce Motion:** the phone's setting and the app's switch each gave a fade with no slide.
- **Lists:** keys are required, and a row draws again when its item, place, `extraData` or draw function changes. The kit's `List` fits pfp2's `Screen list`.
- **Photos:** the label reaches the screen reader (checked in the Expo source and in the browser).
- **Snapshots:** compared by role, state and test id. Nothing was lost.
- **Lock file:** this branch adds nothing to pfp2's. Against `main`: FlashList 2.3.3, expo-haptics 58.0.8 and expo-image 58.0.19 are new; Gesture Handler 3.3.0, Reanimated 4.7.1 and Worklets 0.13.0 replace newer versions. All six are MIT. The frozen install is clean.

## Tests

Tests: pass

```
packages/ui-native  Test Files  19 passed (19)   Tests  1320 passed (1320)
apps/mobile 1/2     Test Files  55 passed (55)   Tests  738 passed (738)
apps/mobile 2/2     Test Files  55 passed (55)   Tests  1016 passed | 2 skipped (1018)
typecheck           kit 0, phone app 0, phone app server tests 0
lint                kit 0, phone app 0
gallery             builds, opens in Chromium, no page errors
web bundle          expo export --platform web: 0; starts in Chromium, 4 pages opened, no page errors
Android JS bundle   expo export --platform android: 0 (no account, no native build)
```

The tests pass with finding 1 in place because they replace the gesture library with a stand-in that never cancels a touch.

Not checked: a real phone, a native build, haptics, smoothness, VoiceOver and TalkBack, the keyboard inside a sheet.

Verdict: not ready. Fix 1 to 4, then a short check round.

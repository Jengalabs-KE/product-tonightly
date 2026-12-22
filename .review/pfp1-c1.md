# pfp1, check round (round 2): the fix to the phone component kit

Round: 2
Findings: 4
Blockers: 0
Majors: 0

Checked: `origin/claude/pfp1-fix1-g9vw25` (8bcb53d2) merged locally with `origin/main`, not pushed. Main moved while I worked, from 8f6c21c1 to 8b1ecd66, and that changed the vote screen. It still merges with no conflict. The tests, type checks and exports below are from the newer merge. The browser checks and lint ran on the older one; the kit is the same in both.

How: I read the fix and what it touches, ran the tests, and drove the real kit in Chromium with touch events. The same script ran on the code from before the fix. There it showed the freeze, the late, lost and replaced votes, the flick vote, the delete after a cancel and the double delete, so a pass on the new code means something. No phone was used.

## The blocker and the majors

| Round 1 | Closed | What I saw |
|---|---|---|
| 1 blocker, a sheet closed under a finger | Yes | Both kits, with and without Reduce Motion; finger still, dragging, Escape, Enter twice: 16 of 16 closed, in 0.13 to 0.38 s. The page took the next tap, and the sheet opened again at its right place. Before the fix, without Reduce Motion, it was still there after 1.5 s with the finger still, Escape and Enter. |
| 2 major, a swiped vote late, lost or replaced | Yes | Sent 0.10 s after the finger lifts (0.62 s before). Screen taken down mid-flight: sent once. Round Pass tapped mid-flight: the In stays. A second swipe 0.35 s later votes for the next card. On the real vote screen, leaving at once still sends the vote. |
| 3 major, a flick votes short of the line | Yes | Quick flicks of 60 and 80 points vote In on the old code and send nothing now. The rule itself (`v2/settle.ts:29-33`), run over every place on a 353 point card at speeds up to 8,000: no vote short of the line. The old one gave 22,792. |
| 4 major, a cancelled swipe deletes, or deletes twice | Yes | Cancel past the line: nothing runs, and the row stays open on its buttons. A tap or a swipe 0, 10, 40 and 120 ms after a full swipe: one delete each time. A later full swipe works again. |

## The minors of round 1

- 5 closed for a sheet as tall as its content. A small part is left for "medium": finding 2 below.
- 6 closed. No import of the old file is left. A caller's own opacity, transform and fill stay under the press. A `Pressable` in a swipe row gives a screen reader its own actions and the row's, and each runs the right one.
- 7 closed: gone in under 0.4 s.
- 8 closed by its test and by reading; not tried in the browser.
- 9 closed: the stamp goes with the cancel.
- 10 closed: medium, large, medium and fit each moved to the right place.
- 11 half closed. The double Enter is fixed. The page scroll is not: finding 1 below.

## Findings

**1. Minor. Round 1's finding 11 is still there: in the browser build a finger cannot scroll the page from the vote card.** `packages/ui-native/src/components/Huddle.tsx:231`; the same line in `components/TimeRangeSlider.tsx:82`, `v2/swipeRow.tsx:119`, `v2/pressMenu.tsx:54`.

- Trigger: phone web, swipe view, drag up starting on the card. The page moved 0 points; starting beside the card it moved 364. The card's real setting is still `touch-action: none`. The swipe row and press menu read `none` too. The slider has the same code; I did not measure it.
- Why: `touchAction` on `GestureDetector` is wiped when the gesture sets its own config, and the library does not put it back. The new test (`test/touch.test.tsx:424`) only checks that the prop was passed, so it passes.
- Smallest fix: give `touchAction: "pan-y"` to the gesture as well (`usePanGesture`, `useLongPressGesture`). Tried on the card in a copy: the page then moved 360 points and swiping still voted. The library's types leave the option out, so it needs a cast. Test the element's real style, not the prop.

**2. Minor. A "medium" sheet whose content arrives under a finger ends 42 points too low.** `packages/ui-native/src/v2/sheetFrame.tsx:219`.

- Trigger: open a medium sheet that is loading, rest a finger on it, and let long content load. On an 844 point screen its bottom edge ended at 886. The next small drag puts it right.
- Why: the new catch-up is skipped when the sheet can grow, but its short rest is out of date too.
- Smallest fix: when a height change was missed, work out `short` again on release for a sheet that can grow and is still short.

**3. Minor. Leave the vote screen offline right after a swipe, and that place still looks unvoted when you come back.** `apps/mobile/src/features/plan/data/usePlan.ts:108-116`, reached by `Huddle.tsx:161`.

- Trigger: no internet, swipe In, leave within about 0.1 s, come back. The card is there again. The vote is safe in the outbox. Online it corrects itself after the first refresh. Before the fix this vote was lost, so this is better than it was.
- Why: the vote is sent as the screen goes, when `store` no longer writes to the shared copy.
- Smallest fix: let `store` write to `memory` even when the screen has gone, and skip only `setData`.

**4. Minor. A card taken down in the instant between release and the vote being noted loses the vote, and the round buttons stop working for that place.** `packages/ui-native/src/components/Huddle.tsx:138-141`.

- Trigger: the card goes away (the plan refreshes) in the few milliseconds the release takes to reach the JavaScript side. Shown in a test that holds that message back: no vote was sent, and the round button for the same name did nothing afterwards. The name stays in `flying` until the app restarts or that place is swiped again.
- Smallest fix: remember that the card has gone. In `leaving`, if it has, send the vote at once and do not add the name.

## Notes, not findings

- The known limit in the hand-over (a place with no name) cannot be reached: the swipe queue leaves out places with no target.
- In this browser a press menu opened by touch closed again when the finger lifted, before and after the fix. With a mouse it stays open. No screen uses it yet; try it on a phone before one does.
- `STATUS.md` says all round 1 findings are fixed. Finding 11 is not, so correct that line when landing.

## Tests

Tests: pass

```
packages/ui-native  Test Files  19 passed (19)   Tests  1342 passed (1342)
apps/mobile 1/2     Test Files  55 passed (55)   Tests  739 passed (739)
apps/mobile 2/2     Test Files  55 passed (55)   Tests  1017 passed | 2 skipped (1019)
typecheck           kit 0, phone app 0, phone app server tests 0
lint                kit 0, phone app 0
web export          expo export --platform web: 0
Android export      expo export --platform android: 0 (no account, no native build)
```

Two phone tests each failed once while the machine was busy, and passed when run again:

- `me/__tests__/screens.test.tsx`, "off then on brings WhatsApp back too": then 3 of 3 alone.
- `takes/__tests__/pb7takes.test.tsx`, "a failed delete leaves the card in place": then 4 of 4 alone. It looks for the menu button without waiting for it.

The clean run of the second half above is a repeat, after both. The fix changes neither screen's own code. They look like timing in the tests; I did not see either fail on its own.

The web export from the older merge also opened in Chromium: 4 pages, no page errors.

Not checked: a real phone, a native build, haptics, smoothness, VoiceOver and TalkBack.

Verdict: ready to land. The blocker and all three majors are closed. The four minors can follow.

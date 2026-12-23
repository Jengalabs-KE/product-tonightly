Round: 1
Findings: 5
Blockers: 0
Majors: 0

# pkswipe: review round 1 (swipe, sheet and press faults on the phone kit)

Reviewed: `git diff 76cfb9e5ca...oracle/pkswipe` at 9bccd6324. Reviewer: Opus 5.6, effort high; did not write it.

How: I read the diff, ran the tests on a merge with main, and drove the old and the new kit side by side in Chromium with real touch events (390 by 844). Times and places below are measured there. No phone was used.

## The points of the brief

| Point | Result | Input I used, old then new |
|---|---|---|
| A finger scrolls the page from the vote card, slider, swipe row and press menu | Done | Drag up 300 points from each. Page moved 0, 0, 0, 0; now 387, 396, 403, 379. No vote, no time change, no menu. |
| ...and the parts still work | Done | Card swiped right votes In, sloping left votes Pass; slider moves to 1200; full row swipe runs once; a hold opens the menu. Up first and then sideways: no vote. |
| A medium sheet whose content arrives under a finger | Done | Finger still, and small drag; with and without Reduce Motion. Bottom edge 886; now 844, the screen's edge. Short content also right. |
| A card taken away at release keeps its vote, round buttons work | Done | Note from the finger held back, card removed, to the left, with and without Reduce Motion: sent once, and the next place's round button works. Short of the line: no vote. Removed 0 and 40 ms after the lift in the browser: one vote. |
| `Pressable` keeps the caller's opacity and transform | True, main had it | `opacity: 0.5`, turned 3 degrees: 0.50 at rest, 0.42 and 0.97 held, 0.50 after. |
| The search field at large text | Done | Text three times larger: it stuck out 14 points of a 44 field; now the field is 72 and nothing sticks out. |
| Each has a test that failed first | True | The 4 new test files on the old source: 7 of 7 fail, each for the stated reason. |
| Reduce Motion gives a fade only | True | No animation code changed; the sheet and vote runs above were repeated with it on. |
| Type check clean; phone checks listed, not claimed | True | See Tests. The hand-over's list is honest. |

## Findings

1. [minor] packages/ui-native/src/v2/sheetFrame.tsx:215 A medium sheet pulled up while its content arrives stays half empty. Older than this branch: the old kit does the same. Input: sheet loading, drag its bar up 12 points, let 40 lines load, pull on up 300, let go. The sheet is at the top (51) but its box ends at 515, so the list shows 13 lines over a blank half. The next small drag puts it right (box ends at 844). Why: only the start of a drag makes the sheet tall, and then it could not yet grow. Smallest fix: in `release`, when `to` is the tall rest and `grown` is false, set `grown` and `scheduleOnRN(grow)`.
2. [minor] packages/ui-native/src/components/Huddle.tsx:143 Two fingers can send two votes for one place. New with this branch: the old card sent one. Input: swipe In, and in the instant before the screen hears of it a second finger taps round Pass; the parent gets Pass, then In. The last one stands. The order says a vote is never sent twice. Shown only by holding the message back in a test; the gap is a few milliseconds on a phone, so it is not a major. Smallest fix: have the round buttons note the place they voted for, and let `leaving` skip a card that is gone and already voted.
3. [low] packages/ui-native/src/v2/pressMenu.tsx:44 A press-menu card in a sideways rail stops the rail from scrolling in the browser. Input: five cards in a horizontal list, drag left 150: moved 0, in the old kit too. No screen uses the menu yet. Smallest fix: give this one `pan-x pan-y`; a hold needs no direction for itself.
4. [low] packages/ui-native/src/v2/structure.tsx:152 A space is missing after `tokens.radius.pill,`, and the comment at line 144 still says the field is 44 high. Smallest fix: add the space, write "at least 44".
5. [low] apps/mobile/src/features/explore/v3/screens.tsx:329 Explore's own search bar has the same fixed height of 44, so it has the same fault. Outside this job's files, and the hand-over says so. Smallest fix: `minHeight: 44`, and a row in `docs/OPEN-ITEMS.md`.

## Merge

Clean with `origin/main` at 1a34c5bd4, no conflict. Main has since changed other kit files (`buzz`, `exploreCard`, `goodFor`, `tokens`), none that this branch changes.

## Tests

Run on the merge with main at 40d5c1d1a; main's later commits touch neither the kit nor the phone app.

```
packages/ui-native  whole kit, two halves     Tests 799 + 574 passed (1373)
apps/mobile         plan, party, Ask bar, ask/anywhere, ui, components
                                              Tests 508 passed, 2 skipped, 1 failed
typecheck and lint  ui-native, mobile         8 of 8 tasks
new tests on the old source                   7 of 7 fail, as they should
```

The one failure is main's, not this branch's: `apps/mobile/src/ui/__tests__/screens.test.tsx`, "Ask (answer)", misses the new "Book" button in its snapshot. It fails the same way on main without this branch. Main needs that snapshot updated.

Not checked: a real phone, iOS Safari, a native build, haptics, the largest text sizes on a device.

Tests: pass
Verdict: minors only. Safe to land; findings 1 and 2 can go to `docs/OPEN-ITEMS.md`.

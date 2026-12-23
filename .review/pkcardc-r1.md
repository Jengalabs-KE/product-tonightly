Round: 1
Findings: 3
Blockers: 0
Majors: 0
1. [minor] packages/ui-web/src/v2/exploreCard.tsx:280 Row #3 is fixed for a closed or reloaded tab, not for a phone browser that goes to the background. Input: Not for me, then `visibilitychange` with the page hidden and no `pagehide` (home screen, then the browser is swiped away). `onNotForMe` is called 0 times at that moment, so the choice is lost if the browser is killed. The phone kit handles the same case. No web screen uses this card yet. Smallest fix: in the same effect, also listen for `visibilitychange` on `document` and call `flush()` when `document.visibilityState === "hidden"`.
2. [low] packages/ui-web/src/v2/exploreCard.tsx:273 (ui-native :282) An open menu belongs to the mounted card, not to the item. Input: open More on `itemId="a"`, redraw the same card with `itemId="b"`. The menu stays open under B's title, so the next tap on Not for me hides B. The phone kit did the same before this branch, and the web menu code is unchanged. Smallest fix: keep the item with the open state, as `useNotForMe` does, and treat another item as closed.
3. [low] apps/mobile/src/features/tonight/TillyPicks.tsx:83 Not this job's file, and not new. Not for me chosen from the "Why this?" sheet runs its own 5 second timer, which is told on unmount only. If the app is killed in the background inside the 5 seconds, that choice is still lost. Found by reading, not run. Smallest fix: tell the held cards when `AppState` changes to `background`. Give it to the Today part.
Tests: pass
Verdict: minors only

Safe to land. Reviewed `11a3e8cd56...oracle/pkcardc`, tip 26e7018a0. Nothing was tried on a real phone or in iPhone Safari.

## Each row, with the input used

| Row | Result | Own input |
| --- | --- | --- |
| #1 reused card | Done, both kits | List keyed by position, the parent drops the item when told: A told once, B shows and can be hidden next. Web: A and B swap places during the wait, only A is told |
| #2 Undo at the edge | Done, both kits | Undo at 4,999 ms works. The job's late-tap test fails on the old code. Undo still reaches a screen that holds `hidden` itself |
| #3 page or app goes away | Done, but for finding 1 | Web: two cards waiting, one `pagehide`, each told once. Phone kit: the real web-build `AppState` going to the background, told once |
| #4 warning with no words | Done, both kits | Job's test: unknown values, `constructor`, `toString` |
| #5 personal by code | Already right on main, true | Read `explore/model.ts`: a list of public codes, every other code is personal |
| #6 faces line | Done, both kits | Job's test, four audiences. No caller in the repo sends the social line with `personal: false`, so nothing shown today goes away |
| #7 "0.0" | Done, both kits | Job's test: 0/0, 0/12, 0.5/3, 4.5/0, 4.5/NaN |
| #8 web focus | Already right on main, true | Focus goes to Undo, then to the Hidden row; after Undo it goes to More |
| #9 web long press | Already right on main, true | Job's new test (`contextmenu`, no click) also passes on the old code, as it says |
| #10 long press, no tap action | Already right on main, true | The named tests, in the run below |
| #11 phone long press test | Done | Also passes on the old code, as it says |
| #12 second photo fetch | Already right on main, true | Read: no prefetch, the photo's own `onError`. Web: failed photo, then a new address, gets its own try |
| #13 sold out with tickets | Done, both kits | Job's tests, four warnings by two kinds, and the story |
| #14 block elements | Done, web | Card with four faces, seal, tag and reason: only span, b, svg and path in the button. Chromium, old against new, six cards at three widths: 162 boxes compared, 0 differ |
| #16 contrast by hand | Done, web | Read: `--fill` is `#17181C12` light and `#F3F4F617` dark, so the hand-over's 7% and 9% are right |

## The other "Done when" lines

- Shared block identical in both kits: yes, the parity tests pass.
- Type check clean: yes. Typecheck and lint for ui-web, ui-native and mobile, 10 of 10 tasks.
- What needs a real phone is listed: yes, in the job's hand-over.
- Files: `v2.css`, tokens and index files are untouched. No AI credit in the commits.
- A test that failed first: at the tip, each row fixed in code (#1, #2, #3, #4, #6, #7, #13, and #14 on the web) has a test that fails on the old source for the right reason. The job says itself that its first #2 test was wrong until 1be4ab75e, so that commit alone is red. The tip is not.

## Test runs

- Card tests at the tip: web 184 of 184, phone 176 of 176. Phone app `tillyPicks` and `todayRows`: 69 of 69.
- New tests on the old source: web 48 fail (32 are card snapshots), phone 19 fail. One of the 19, "no accent", only passed its 5 second limit on the busy server.
- My own cases: web 8 of 10; the two that fail are findings 1 and 2. Phone 4 of 6; one is finding 2, the other is the menu not opening under React strict mode in the test set-up. Both phone failures are the same on the old code, and the phone app does not use strict mode.

## Merge

Merges cleanly with `origin/main` at c9c28b49e. Main has not changed either kit since the branch started.

## For the person who lands it

- "Check before you go" is new wording on the card. The job flags it for approval.
- A rating now needs a count of 1 or more. A feed that knows a rating but not its count will show none.

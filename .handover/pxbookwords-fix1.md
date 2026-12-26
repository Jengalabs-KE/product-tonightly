# pxbookwords-fix1

Status: finished

Effort: medium. The model is the one the brief set; it is not named in this repository (rule 8).

Last commit that changes code: 3188c28d0. Report repaired: `.review/pxbookwords-r1.md`.

## For whoever lands it

- The branch first pointed at main, not at 7b69d5b4. The "started" commit went on main; 7b69d5b4 was then merged in (93b7c311d). Nothing was rewritten.
- The assigned branch name does not follow the branch naming rule in the repository's rules. Rename it when landing.

## What changed

All new words are in `apps/mobile/src/features/plan/booking/words.ts`. With the booking switch on, words and steps are as before.

1. Major 1: the booking step of a voting plan now says that the organiser calls or messages the place once the crew has decided. The search pattern in the test also catches the plan, Plansy or the app booking or sending. A search of the app's text for those subjects found no other booking promise.
2. Major 2, switch off:
   - The result's line claims only what the place has: message and call script, one of the two, its website, or no number.
   - In a plan, a place with no number is not told to "Call them or message them", or to "plan with friends".
   - The panel shows "Booked it? Save it here" when there is no route. It opens the booking step, as the same button does for a shut place.
   - The booking step then shows the existing time, party size and name fields with the save button, as for a shut place.
   - The sending, `useBookingForm.ts`, the server, the switch and build files are untouched. The save button needed only to be shown.
3. Minor 6: "Your plan is decided. Call or message X yourself, then tap how it went."
4. Minor 7: "Call X to cancel it.", with no "Cancel booking" button.
5. Minor 10: the "so your crew knows" line shows only inside a plan.
6. Minor 8: tests for the four branches, and the tiles at 320 wide with 2 times text.
7. Minor 4: "Join with a code" scrolls to its button when Android's keyboard takes its room. A new `endOnKeys` setting on the sheet, used by that sheet only. Nothing moves with the keyboard down. Chosen over moving the long note, which moves things at normal text.
8. Minor 3: needs a look on an Android phone.
9. Minors 5 and 9: no code; one row each in `docs/OPEN-ITEMS.md`.

Also: `STATUS.md` entry. The test double `fakePlanApi.ts` now lets one test set a place's numbers and website.

## Tests

On 3188c28d0, in a clean clone, the parts at the same time:

- Phone app, part 1: `Test Files  89 passed (89)`, `Tests  1202 passed (1202)`
- Phone app, part 2: `Test Files  89 passed (89)`, `Tests  1506 passed | 2 skipped (1508)`
- `packages/ui-native`: `Test Files  32 passed (32)`, `Tests  1411 passed (1411)`
- Types and lint, phone app and `ui-native`: exit 0, all four.

No test failed in that run.

While working: one new walk test failed once in a repeated run, because it could read the result page behind the panel. The test was corrected, then its file passed six times in a row (39 tests).

## Done when

- Each repair has a test that failed before:
  - Major 1, major 2, minors 6, 7 and 10: `plan/__tests__/bookingWords.test.tsx`. 8 tests failed on the old code. The "both numbers" and "friend" cases that were already true passed before.
  - Minor 4: `ui-native/test/pxbookwordsKeys.test.tsx` and `plan/__tests__/joinKeys.test.tsx`. Each failed without the change.
  - Minor 8: the code was already right, so each branch was broken on purpose and its test went red, then the code was put back. This covers the two request splits, the organiser's OK line, and the tiles' extra tenth, border and padding, and one-in-a-row width.
- Whole run of the phone app and `ui-native`, types and lint, clean copy, in parts: done, above.
- The walk from the result to a saved table, as organiser and as friend, for both numbers, only a phone, only a website, nothing: done. The crew then sees it as booked.

## Known limits

- Nothing was tried on a phone.
- Join sheet, large text: scrolling to the button may carry the code field out of sight above. Android may also scroll back to the field being typed in. Where Android shrinks the window by itself, the sheet does not scroll.
- With no plan, a place with no number keeps the old panel words, which still say to call or message. The report's finding was about a decided plan.
- The booking step of a place with only a website says there is no number and has no website button. The panel has one.
- If the place's record cannot be read, the booking step says there is no number, as main does.
- That the server accepts a saved table for a place with no number was read in its code, not run against it. The shut-place button already sends the same.

## Left

- A look on an Android phone: minor 3, and the join sheet of minor 4.

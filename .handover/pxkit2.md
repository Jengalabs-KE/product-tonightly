# pxkit2: the box where one writes to Tilly, on the phone

Status: finished

Ran as: the model tier the brief named (the identifier is left out of this pushed file, per the session rule), effort high.

Started from main at 08a821019. The branch this session was assigned does not follow the repository's branch-name rule; give it another name when it lands, and keep the old name out of the merge subject.

## The rows (pui05 round 1), each looked at again on today's code

The table of links and texts was written first, in `packages/ui-native/test/tillyLinks.test.tsx`. On the old box it was 30 red and 14 green. None of #1 to #9 was closed already or wrong, except that part of #8 had been done since.

| Row | What was done | Test |
| --- | --- | --- |
| #1 reported link only forgotten on typing | Closed. A link that has left the field is forgotten, also when the app took it out. The phone app keeps one card per address. | "taken out by the app and pasted again"; phone: "the same address pasted again, after the app emptied the field, …" |
| #2 only the first address | Closed. Each address is reported, once. | "two addresses, pasted in one sentence", "two typed letter by letter"; phone: two cards |
| #3 paste guessed from the length | Closed. The box looks at what the change put in, not at how much longer the text got. | "pasted over one of the same length", "a keyboard suggestion in the middle of typing" |
| #4 edited link reported per key | Closed. An edited link is reported when a space is put after it, when typing goes on elsewhere, or at Send. | the four "edited …" rows |
| #5 reported link lost on close | Closed. The memory lives with the sheet, not with the field. | "the sheet closed and opened, the text kept" |
| #6 closing marks stay | Closed. Brackets the address did not open, quotes, stops, "…" and "'s" are left out; a scheme with no host is no address. The phone uses the same rule. | the bracket, quote and stop rows; `links.test.ts` |
| #7 same text sent twice | Closed. A second Send sends nothing until the text changes. When the app takes nothing (offline, or a question is waiting) it says so and the next tap sends. | "the same text is not sent twice"; phone: "offline: a pasted link and a tap on Send lose nothing; …" |
| #8 box inside the sheet's scroll view | **Left.** The sheet now makes room for Android's keyboard. Still open, from reading the code and not tried on a phone: the box is not held at the bottom; with the keyboard up the first tap on Send, a suggestion, the mic or photo only closes the keyboard; on iPhone the sheet makes no room for the keyboard. It needs `sheetFrame.tsx` (closed to this task) and a footer place in the kit `Sheet` (`structure.tsx`, not one of this task's files). The row in `docs/OPEN-ITEMS.md` now says this. | none |
| #9 mic 34 points | Closed. 36 by 36, inside the field. | "the mic … is at least 36 by 36 points" |

In `docs/OPEN-ITEMS.md` rows #1 to #7 and #9 are taken out and #8 is restated. No other row was touched.

## What changed

- `packages/ui-native/src/v2/tilly.tsx`: the link and send rules; the mic size. `onPasteLink` and `onSend` may answer `false` for "not taken".
- `apps/mobile/src/features/ask/anywhere/`: `shared/links.ts` (the same closing-mark rule), `shared/useLinksAndPosters.tsx` (one card per address), `TillyAnywhere.tsx` (answers "not taken").
- Tests: a new `tillyLinks.test.tsx`; new cases in `links.test.ts`, `links-sheet.test.tsx`, `anywhere.test.tsx`, `ai-gate.test.tsx`.
- `v2.test.tsx.snap`: 8 lines, each only the mic going from 34 to 36. No older test was changed.

## For the owner

**No word on screen changed.** What changes in behaviour:

- A message with two links now shows two cards. The second web link still goes to Tilly inside the words, as before.
- Brackets and "'s" around a link no longer go to Tilly on their own.
- The page reader in the app opens nothing today. When a live reader arrives it will be asked about the second link too.

Nothing more than before leaves the phone. After "Not now", two pasted links get their cards and Send sends nothing (tested).

## Tests run

- Phone kit whole (`packages/ui-native`): `Test Files 35 passed (35)`, `Tests 1481 passed (1481)`.
- Phone app whole (`apps/mobile`), once, with nothing beside it: `Test Files 194 passed (194)`, `Tests 3092 passed | 2 skipped (3094)`.
- Types (`typecheck`, both packages): exit 0.
- Lint (both packages): exit 0, after one fix in the new test file. The kit was run whole again after it.
- Red without the change: the 7 new phone tests failed on the old source (6 with all sources old, the offline one with the old `TillyAnywhere.tsx`). The new table on the old box, as it ended: 32 red, 16 green. The green ones are cases that were right before and must stay right.

No database test, no workflow run.

## "Done when", line by line

- Every row closed with a test or left with its reason: done (#8 left).
- The counts are here: done.
- Changed words listed for the owner: none changed; said above.
- Pushed: yes.
- No test still running: yes.

## Known limits

- Nothing was tried on a phone or simulator. Tests run the box on the web build of the screen parts.
- A keyboard suggestion that holds a dot, slash or colon counts as a paste.
- A paste of one word over a half-typed address waits for a space or Send.
- An address that really ends in "'s" loses those two letters.
- A double tap on a suggested question (not the box) still asks twice; the second stops the first. Not one of these rows.
- If an app keeps the text after Send and does not answer `false`, the same words cannot be sent again until they are changed.
- Closing the sheet in the phone app still drops its text and cards, as before.

## What is left

- #8, with the two sheet files.

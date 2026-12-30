# pxkit2, check round 1 of 2

Reviewed commit: 7a8e11c7e, against main 08a821019 (still the newest main at the end of this check; the branch sits directly on it)
Blockers: 0
Majors: 2 (1 new with this change; 1 also on main, but its open row was taken out too early)
Minors: 5 (3 new, 2 also on main)
Also found, the same on main and not from this work: 3 that fit the brief's word "major". They have rows below and do not hold this branch.
Tests: pass
Verdict: may it land: **no, not yet.** Both majors are small. Apart from major 1, everything compared was as good as main or better.

The brief calls a major: a text sent twice or lost, a link reported that the person did not write, or something sent after a no. That line is used as written.

## The four questions

| Question | Answer |
|---|---|
| 1. The table of links: is each line so? | **Yes.** All 48 tests pass; 32 of them are red on the old box, as the hand-over says. |
| 1. Is it whole? | **No.** Missing: an address that really ends in "'s", a word or ".com" picked from the keyboard while an address is being typed, two changes before one redraw, scripts written with no spaces, a text over 200 letters. |
| 2. Is a text sent twice? | **Not from the box.** Two taps before a redraw send once; main sends twice. A slow answer, then a tap and the send key: once. Closed and opened during a slow answer: once. A double tap on a *suggested question* still asks twice, as on main (old 3). |
| 2. Is a text lost? | Not by Send, offline or a waiting question. It is lost or cut in major 2 and in old 1 and 2. Closing the sheet drops a half-written text, as on main. |
| 3. Does more leave the phone? | **No.** About 251,000 mixed texts went through the old and the new rule. One made-up string sent an address that main holds back; no ordinary text did. With a yes on record both send the same words. No network call in any run. |
| 3. Does a recorded no hold? | **Yes.** With a no kept from before: links pasted, Send twice, the send key, a second question, "Not now". Nothing was asked and nothing was fetched. |
| 4. Largest text, screen reader | The mic is 36 and fits. The rest was read, not seen on a phone: minors 1 and 5. |

## Majors

**1. [major, new] An address that ends in "'s" is cut.** `packages/ui-native/src/v2/tilly.tsx:56`, and the same line in `apps/mobile/src/features/ask/anywhere/shared/links.ts` (`trimAddress`).
- Trigger: paste a page address whose own last letters are "'s", as pages named after a restaurant or bar can have.
- What happens: the card is made for a shorter address, which is another page. Main reports it whole.
- Effect today is small: the card shows the host only, and the app's page reader is closed. It will matter once a reader is live.
- Main gets the opposite case wrong ("Is <address>'s list new?"), which is why the old row asked for this rule.
- Smallest fix: take "'s" off only straight after the host, or not at all. Add a table row for each case. If the owner prefers the present rule, say so in the open items.
- Tried: the fault, yes, in the kit. The fix, no. Main too: no.

**2. [major, also on main] A half-written address is still reported while it is being typed.** `packages/ui-native/src/v2/tilly.tsx:102-108`.
- Trigger, any of three: "https://" typed and then one word picked or swiped; ".com" added in one step; two key presses handled before one redraw, one of them a stop.
- What happens in the app: a card is made for the half address and the field is emptied under the person's fingers. The rest is then sent as a question ("/menu is it open?").
- This is what is left of row #3. The branch closes the case where the word lands inside a host already begun, but takes the whole row out.
- Smallest fix: an address begun by hand and not yet reported waits for a space or Send. In `pasted`, after `old` is found:
  `if (a.at < from && !(old && reported.has(old.url))) return false;`
- Tried: the fault, yes, in the kit and in the app. The fix, yes, on a copy of the kit: the first two triggers come right. Of the 89 kit tests for this box only the row "the scheme typed, the rest pasted" changes; it would then report at the space or at Send. The third trigger was not run with the fix.
- Main too: yes, the same.

## Minors

1. **[minor, new] The same link pasted again later shows nothing.** `apps/mobile/src/features/ask/anywhere/shared/useLinksAndPosters.tsx:134`. Trigger: a link, then a question and its answer, then the same link. The field empties, the one card stays above the answer, and a screen reader hears nothing. On main a second card came at the end. Fix: move the card to the end, or say it is already there. Tried: yes. Main too: no.
2. **[minor, new] No limit on cards.** Same file, `onPasteLink`. A pasted text with 30 links makes 30 cards (main: 1), each spoken, and the box sits under them. A live reader would later be asked 30 times. Fix: cards for the first three, the rest stay words. Tried: yes. Main too: no.
3. **[minor, also on main] Two links and no words.** `useLinksAndPosters.tsx:181`, `links.ts` `wordsWithoutLinks`. Both have a card now, yet the field keeps both and Send asks Tilly the second address on its own. Fix: when only addresses are left, empty the field and ask nothing. Tried: yes. Main too: the sending, yes.
4. **[low, new] Slow on a long row of closing brackets.** `tilly.tsx:51-60`. 8,000 brackets after an address take 0.4 to 0.8 seconds for each change; main about 0.01. Ordinary long texts are fine (20,000 letters: about 0.05 seconds). Fix: count the brackets once, before the loop. Tried: yes. Main too: no.
5. **[to look at, also on main] Largest text.** `tilly.tsx:261,273`. The field is 40 high at every text size, so at the largest sizes the letters may be cut. Fix: a lowest height in place of a fixed one. Tried: no, read only.

## Also on main, not from this work

1. **Scripts written with no spaces.** `tilly.tsx:45`, `links.ts` `WEB_LINK`. A question written straight after an address, as in Chinese or Japanese, is taken as part of the address: the field empties and the question is never asked. Closing marks of other scripts (」 》 ؟ ، । ።) stay in the address too. Fix: end the address at such marks, and add them to the closing marks. Tried: yes, same on both.
2. **A text over 200 letters is cut without a word.** `apps/mobile/src/features/ask/anywhere/context.ts:91`. The field empties and only the first 200 letters are asked. The Ask screen's own field stops at 200; the sheet's does not. Fix: the same limit on this field. Tried: yes, same on both.
3. **A double tap on a suggested question asks twice.** `apps/mobile/src/features/ask/anywhere/TillyAnywhere.tsx:228`. The first is stopped, but both go out. The hand-over says so; it had no row. Fix: the box's rule for the suggestions. Tried: yes, same on both.

## The rows taken out of docs/OPEN-ITEMS.md

| Row | Is it closed? |
|---|---|
| #1, #2, #4, #5, #7, #9 | Yes. Each has a test that is red on the old code. For #5 the memory now outlives the field; the phone app still drops text and cards on close. |
| #3 | **Not wholly.** Major 2. |
| #6 | Yes for the marks it named, but the "'s" part brought major 1. |
| #8 (kept, reworded) | The new words fit the code as read. |

## Tests

New tests red without their change, run here:
- Kit table on main's box: `Tests  32 failed | 16 passed (48)`.
- Four phone files on main's sources: `Tests  6 failed | 167 passed (173)`. The seventh, the offline one, is red with only `TillyAnywhere.tsx` old: `Tests  1 failed | 43 passed (44)`.

Older tests: none removed or changed; the test files only gained lines. The snapshot differs in 8 places, each only the mic going from 34 to 36.

Whole runs on 7a8e11c7e:
- Phone app, once, in two halves side by side: `Test Files  97 passed (97)`, `Tests  1403 passed (1403)` and `Test Files  97 passed (97)`, `Tests  1689 passed | 2 skipped (1691)`. Together 194 files, 3092 passed, 2 skipped, as in the hand-over.
- Phone kit: `Test Files  35 passed (35)`, `Tests  1481 passed (1481)`.
- Types, both packages: exit 0. Lint on the changed files and folder: exit 0.

No switch, no database step, nothing sent: the change touches the box, its two helpers, tests and documents only.

## Not checked

- A real phone or simulator, a real keyboard, real dictation, a real screen reader. Everything ran on the web build of the screen parts; dictation and picked words were played as changes of several letters.
- The largest text on a screen.
- A live page reader: there is none yet.
- Signed-in people for the recorded no: the no was tried signed out. The rule that keeps it is not touched by this change.
- Lint of the untouched files.

## Ready rows for docs/OPEN-ITEMS.md

If both majors are fixed in round 2, leave out the first two.

| Source | Where | What | Level |
| --- | --- | --- | --- |
| pxkit2 round 1, major 1 | packages/ui-native/src/v2/tilly.tsx:56; apps/mobile/src/features/ask/anywhere/shared/links.ts | An address that really ends in "'s" is cut, so its card is for another page. To be settled before a page reader is live. | major |
| pui05 round 1, #3 (what is left; pxkit2 round 1, major 2) | packages/ui-native/src/v2/tilly.tsx:102 | An address still being typed is reported half-written when a word or ".com" is added in one step, or two keys arrive before a redraw; the app then empties the field. | major |
| pxkit2 round 1, minor 1 | apps/mobile/src/features/ask/anywhere/shared/useLinksAndPosters.tsx:134 | The same link pasted again later empties the field and shows or says nothing. | minor |
| pxkit2 round 1, minor 2 | apps/mobile/src/features/ask/anywhere/shared/useLinksAndPosters.tsx:141 | A pasted text with many links makes a card for each, with no limit. To be settled before a page reader is live. | minor |
| pxkit2 round 1, minor 3 | apps/mobile/src/features/ask/anywhere/shared/useLinksAndPosters.tsx:181 | Two links and no words: both have a card, yet Send asks Tilly the second address on its own. | minor |
| pxkit2 round 1, minor 4 | packages/ui-native/src/v2/tilly.tsx:51 | Thousands of closing brackets after an address make each key press slow. | low |
| pxkit2 round 1, minor 5 | packages/ui-native/src/v2/tilly.tsx:261 | The box is 40 points high at every text size: at the largest the letters may be cut. Read, not seen on a phone. | to look at |
| pxkit2 round 1, older 1 | packages/ui-native/src/v2/tilly.tsx:45; apps/mobile/src/features/ask/anywhere/shared/links.ts | In scripts with no spaces, a question straight after an address is taken as part of it and is not asked; closing marks of other scripts stay in the address. Older than pxkit2. | major |
| pxkit2 round 1, older 2 | apps/mobile/src/features/ask/anywhere/context.ts:91 | A text over 200 letters in the Tilly sheet is cut to 200 without a word; the Ask screen's field stops at 200. Older than pxkit2. | major |
| pxkit2 round 1, older 3 | apps/mobile/src/features/ask/anywhere/TillyAnywhere.tsx:228 | A double tap on a suggested question asks twice; the first is stopped. Older than pxkit2. | major |
| pxkit2 round 1, older 4 | apps/mobile/src/features/ask/anywhere/TillyAnywhere.tsx:65 | Closing the sheet drops a half-written text and its cards. Older than pxkit2; the owner's choice whether to keep them. | low |

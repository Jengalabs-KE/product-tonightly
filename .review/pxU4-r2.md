# pxU4, check, round 2 of 2

Reviewed commit: 21a370d2c (`claude/pxu4-fix-xu3s2e`), against 6acc68816 (where the repair began) and `origin/main` f6747b16b. The branch parts from main at c4c1100f9. Read with `.handover/pxU4-fix1.md` and `.review/pxU4-r1.md`. Report only: nothing was repaired.

How it was looked at: both trees built and run side by side with made-up data (the phone app's web build, and the web app's privacy page). Ask at 393 light, 393 dark with letters twice the size, 320 dark and 320 with letters twice the size, signed in and signed out. The two buttons also at 320, 360, 393 and 430 with letters 1.2 to 2 times. The error pages: 43 addresses, each signed in, signed out and waiting to be deleted.

## Blockers:

None.

## Majors:

None. The three of round 1 are closed.

1. **Ask, before the first question: closed.** The whole agreed title and text stand open, on the page and on Tilly's sheet, in every size above. No words of our own stand there. Nothing is sent or kept before the yes. After "Not now" no question goes out, and the next question brings the whole text again. After the yes, the answer is kept first, with the version of the text in view, and then the question goes. Near forms: a yes that was not saved (no question goes, the text stays), answers that can not be read, a yes to older words, and a no from before: each shows the whole text first.
2. **Ask, the answers: closed.** Fourteen kinds side by side. Every find on the web says "Found on ..." and never "checked": with a link, with no source, with a hidden link, three hours old, and one that calls itself verified. Our own keep "Checked ..." or "Not checked yet, seen in a source ...". "Unconfirmed" stays on each that has it. See minor 2.
3. **"Your votes and plans are safe.": closed.** Signed in, it stands on the pages that failed with the shared error, once each. Signed out and waiting to be deleted: on none. On the delete page: for nobody.

## Minors:

1. **App, Ask, the two answers with large letters. Minor. New in this piece; main has them equal.** `apps/mobile/src/features/ask/components/AiAsk.tsx:17`.
   Trigger: letters 1.2 times at 360 wide, 1.35 times at 393, 1.5 times at 430. "Allow and ask" takes two lines and "Not now" one, so the first is 60 to 92 high and the second 44 to 52 beside it (132 and 92 at 360 with letters twice the size). `docs/legal/07` rule 3 wants the same size. At 320 they stand under each other and are equal. At the usual letter size they are equal everywhere. Round 1 did not see this: it measured the usual size at 393, and 320.
   Not called a major: both answers are in one row, with the same width, colour and letters, the text is whole, and nothing is sent before the tap.
   Smallest fix: `minWidth: space[16] * 2 * fontScale`, with `fontScale` from `useWindowDimensions()`. The two then go under each other before the words wrap. Tried in a running build: equal in all 20 sizes. Not repaired. No test holds it.
2. **App, Ask, our own event with the mark "found". Minor. New in this piece; main shows the mark.** `apps/mobile/src/features/ask/components/OptionCard.tsx:71` and `:86`.
   Trigger: our own verified event beside our own found one. Both now read "Checked 2 days ago · the Plansy listing". Main says "Verified" on one, "Found" on the other. The event's own page still says to check the details before buying. The line is so (the server gives the date of the check), and round 1 and the hand-over both name this and keep it, so it is not raised again as a major. By its measure "looks surer than it is" it is the nearest thing to one here: the owner may want to choose.
   Smallest fix: for our own with the mark "found", say "Checked 2 days ago · seen on a public page", as Explore's cards name their source. Seen in a running build, both trees; the fix was not tried.
3. **App, Explore, Trending now when one of its two kinds fails. Low. New.** `apps/mobile/src/features/explore/components/TrendingNow.tsx:54` and `:65`. By reading, not tried. If a row above it failed too and the other kind did load, a second full error stands on the page. If every other row failed, Trending is left out with the kind that did load. Fix: count the kind that loaded as loaded, and show the one line in place of the second error.
4. **A comment that is no longer so. Low.** `apps/mobile/src/features/ask/AskScreen.tsx:339`: "its facts and both answers stay in view". There are no facts now, and with large letters the answers are below the first screen (on main too, and further down).

### The minors of round 1

| Round 1 | Now |
| --- | --- |
| 1, the safe line for somebody not signed in | Closed. Tried. |
| 2, Explore when nothing loads | Closed. Tried: one error and one "Try again" (main: eight), which asks for every row that failed. Three rows that load: one error and five short lines. See minor 3. |
| 3, web privacy, answers that do not load | Closed. Tried, also waiting to be deleted: one error, one "Try again", and "These didn't load either." |
| 4, the map with large letters | Open, main too, with a true row in `docs/OPEN-ITEMS.md`. |
| 5, the search hint | Closed. Tried at six sizes: the words fit the field each time, by 1 point at the tightest (320 wide, letters 1.14 times). |
| 6, Contacts on the web | Closed. Tried with a yes, a no and no answer. |
| 7, the words of a switch | Closed. Tried: at the tap the switch moves and the words stay; when the server has it they change; when it says no the switch goes back. |
| 8, the weekend | Closed. By its tests and by reading. |
| 9, text and version | Closed with major 1. |

## The five questions

1. **The three majors:** closed, above.
2. **The minors called closed:** they are.
3. **Changed sentences:** none was found that is not so in one state. "We couldn't load Explore" is said only while no row has loaded. "This didn't load either." stands only under an error. "Try again, or go back to Today." has both buttons. "You said yes." is said only with a yes on record.
4. **Sign-in, consent and what is sent:** the same as main but the look. No file of sign-in, first visit, session, consent record, shared contract, server or database differs from main, and no package list. What Ask sent before and after each answer was compared on both trees: the same calls, the same fields, the same version. At 320 in the dark on main the second yes could not be tapped by the script, so that one size was compared up to the no. The one look that is less good than main is minor 1.
5. **New tests:** red without their change, below. Older tests: none is weaker. Those that changed now name who is signed in, or hold the new sentence. The two cases about "Read more" went with it, and a stricter one took their place: the text in view is the text of the agreed document.

## Tests: pass

Phone app, whole, once, in four parts:

```
 Test Files  53 passed (53)
      Tests  722 passed (722)
 Test Files  52 passed (52)
      Tests  771 passed (771)
 Test Files  52 passed (52)
      Tests  1115 passed (1115)
 Test Files  52 passed (52)
      Tests  867 passed | 2 skipped (869)
```

Together 209 files, 3475 passed and 2 skipped, as the hand-over says. A first run was stopped by its own time limit while other work ran beside it. It gave no count, and it showed no failure.

Phone kit, whole:

```
 Test Files  35 passed (35)
      Tests  1442 passed (1442)
```

Web, My account, its privacy page and the kit rule:

```
 Test Files  15 passed (15)
      Tests  174 passed (174)
```

The new tests on the code from before the repair (6acc68816), red as they should be:

```
phone:  Test Files  8 failed | 1 passed (9)    Tests  39 failed | 145 passed (184)
web:    Test Files  1 failed (1)               Tests  3 failed | 2 passed (5)
```

The hand-over says 38. The one more is an older case about the place page that ran out of time on a busy machine. Run alone on the same code it passes (`Tests  2 passed | 62 skipped (64)`).

## Not checked:

- A real iPhone or Android phone, and a screen reader. Large letters were made in the browser by making every text larger.
- The party pages in a running build: they are switched off in it. By their shared part and its tests.
- The whole web app's tests, types, lint and the size of the first screens: not run again. The hand-over has them.
- Database tests: nothing there changed.
- The branch joined with today's main was not built. The two meet in one file only, `STATUS.md`, where both added lines at the top.

## Verdict:

May it land: **yes**. Minor 1 is one line in one file and touches a consent, so it is best repaired as it lands or in the next piece that holds Ask.

## Rows for docs/OPEN-ITEMS.md

| Source | Where | What | Weight |
| --- | --- | --- | --- |
| pxU4 round 2, minor 1 | `apps/mobile/src/features/ask/components/AiAsk.tsx:17` | With large letters the yes is higher than the no beside it. Let the lowest width grow with the letters, so that they go under each other. Add a test. | minor |
| pxU4 round 2, minor 2 | `apps/mobile/src/features/ask/components/OptionCard.tsx` (`Proof`) | Our own event with the mark "found" reads like a verified one. Name the public page as its source, or leave it. | owner's choice |
| pxU4 round 2, minor 3 | `apps/mobile/src/features/explore/components/TrendingNow.tsx` | One kind fails and the other loads: a second error, or a loaded list left out. | low |
| pxU4 round 2, minor 4 | `apps/mobile/src/features/ask/AskScreen.tsx` | A comment speaks of facts that are gone. | low |

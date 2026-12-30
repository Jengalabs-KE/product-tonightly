# pxkit2-fix1: the box where one writes to Tilly, repair of round 1

Status: finished

Ran as: the model tier the brief named (the identifier is left out of this pushed file, per the session rule), effort medium.

Started from 7a8e11c7e. The check it answers is `.review/pxkit2-r1.md`. The branch this session was assigned does not follow the repository's branch-name rule; give it another name when it lands, and keep the old name out of the merge subject.

## What was closed

| Item | What was done |
| --- | --- |
| Major 1, "'s" | Taken off only straight after the host. A path, a query and "host/'s" keep it. Same rule in both files; one test runs both over one table (`links.test.ts`, "the box and the app read an address the same way"). |
| Major 2, half-written address | An address whose scheme was already written, and that the app has not taken, waits for a space or Send: a picked word, ".com", two changes before one redraw. |
| Minor 1, a link that comes again | Its card moves to the end without being read again, and is spoken. |
| Minor 2, many links | Cards for the first three of a text. The others stay words. |
| Minor 3, links and no words | The field empties and nothing is asked. With more than three, the field keeps them and Send asks only those with no card. |
| Minor 4, many brackets | Counted once. |
| Minor 5, largest text | A lowest height for the field and its row. Looked at in the web build with the letters enlarged about three times: whole now, clipped with the old fixed heights. |
| Older 1, scripts without spaces | An address ends where such a script begins; closing marks of other scripts are left out. A host name written in such a script is kept. |
| Older 2, over 200 letters | The sheet's field says so and stops at 200. A longer change is not taken at all, so nothing is cut. An address that moves into its card does not count. |
| Older 3, double tap on a suggestion | Asks once while the first is being answered. |
| Row #8 | Stays a row, not touched. |

## The table of links and texts (rows added; all in `packages/ui-native/test/tillyLinks.test.tsx`)

A = a made-up address with a path, H = a made-up host with no path.

| Text or steps | Reported |
| --- | --- |
| A path ending in 's or ’s | whole, with the 's |
| H's, H’s and a stop | H |
| H/'s | whole |
| Scheme typed, the rest pasted | nothing; A at a space or Send |
| A word or ".com" picked while typing; two changes before one redraw (with a stop, after the scheme) | nothing |
| The same, then typed on and a space | the whole address, once |
| A whole address pasted over words that start the same | A |
| Chinese, Japanese or Thai straight after, pasted or typed | the address only |
| 「A」, （A），, A؟, A، , A।, A。 | A |
| A host written in Chinese | whole |
| Two addresses with only a Chinese word between | both |
| Over 200 letters, no link | nothing |
| One address over 200 letters | whole |
| Four links, also with a repeat, also with Send | the first three |
| Many closing brackets | the address; 40,000 take under half a second |
| Two links and no words | both |

In the sheet (`links-sheet.test.tsx`): the card that comes again, four links, two links and no words, a half-typed address beside a paste, the double tap.

## For the owner: words on screen that are new

- "200 letters at most." (under the field when it is full)
- "Not added: 200 letters at most." (when a longer paste or one more letter is not taken)
- "The card for {site} moved to the end." (spoken only; not seen)

Choices to know about:

- A paste that would pass 200 letters is not taken at all. The Ask screen's field cuts it instead.
- Three cards is per message, not per sheet.

## Tests run

- Phone kit whole (`packages/ui-native`): `Test Files  35 passed (35)`, `Tests  1517 passed (1517)`.
- Phone app whole (`apps/mobile`), once, with nothing beside it: `Test Files  194 passed (194)`, `Tests  3123 passed | 2 skipped (3125)`.
- Types (`typecheck`, both packages): exit 0.
- Lint (`lint`, both packages): exit 0.
- Red without the change, on the source of 7a8e11c7e:
  - kit table (the two new limit numbers added to the old file so it loads): `Tests  29 failed | 55 passed (84)`.
  - `links.test.ts` and `links-sheet.test.tsx`: `Tests  22 failed | 135 passed (157)`.
  - The new tests that were green there are cases that were right before and must stay right.

Changed older tests, all written on the build branch or snapshots: the "'s" cases now expect the new rule; "scheme typed, the rest pasted" now waits; the mic test reads the lowest height. `v2.test.tsx.snap`: 10 entries, only the two heights becoming lowest heights and the empty line for the limit.

No database test, no workflow run.

## "Done when", line by line

- Major 1 closed with a test: done.
- Major 2 closed with a test: done.
- Minors 1 to 5 closed with tests: done (minor 5 also looked at, as above).
- The three old ones closed with tests: done.
- The table and the counts are here: done.
- Changed words listed for the owner: done.
- Pushed: yes.
- No test still running: yes.

## Known limits

- Nothing was tried on a phone or simulator: real keyboards, input methods, dictation, screen readers and system text sizes are not seen.
- A path or query written in raw letters of a script without spaces (not percent-encoded) ends the address there, so the card is for a shorter page. This follows the brief's rule; a browser's copied address is usually encoded.
- Words written straight after an address in such a script are now asked (before, they went with the address). This also holds after a social link, whose own address still does not travel.
- A host name in such a script with words straight after it stays whole.
- A whole address pasted over a half-typed one waits for a space or Send.
- At exactly 200 letters, typing a new address by hand is refused until it reads as one; pasting it works.
- With more than three social links and no words, Send empties the field and the fourth gets no card (social addresses are never asked).
- A tap on the same suggestion after its answer has arrived asks again.
- Closing the sheet still drops its text and cards, as before (the check's ready row "older 4" is the owner's choice).

## What is left

- Row #8, with the two sheet files.
- `docs/OPEN-ITEMS.md` is as the build left it: none of the check's ready rows for what is closed here needs adding.

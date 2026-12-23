Round: 1
Findings: 8
Blockers: 0
Majors: 1

1. [major] apps/mobile/src/features/ask/anywhere/TillyAnywhere.tsx:214 A message sent while offline locks. Input, in the real app sheet: connection off, type "Rooftops in Westlands", tap Send, connection back (the offline line is gone), tap Send, press Enter: 0 asks, the words stay, nothing is said. Main's sheet with the same steps: 1 ask. Only editing the text frees it. Cause: the kit now blocks the same text until `onSend` answers `false`, and the app answers nothing. Smallest fix, the first fix round's job: line 214 `return;` becomes `return false;`, with a test that turns the connection off and on again. Tried in a throwaway copy together with finding 2: all four offline cases work, `anywhere.test.tsx` and `links-sheet.test.tsx` pass, app type check clean.
2. [minor] apps/mobile/src/features/ask/anywhere/TillyAnywhere.tsx:225 A link pasted offline is lost. Input: connection off, paste `https://www.lantern-house.example/menu`, connection back, tap Send: the field empties, no card, no ask. Main does the same, so it is not new. But on main a Send tapped while offline rescued it (1 card after reconnecting); now that case locks too. Fix in the same job: `if (!shared.onPasteLink(url)) return false;`, then `setText(...)`.
3. [minor] apps/mobile/src/features/ask/anywhere/shared/links.ts:115 The app still trims addresses the old way, so kit and app disagree. Input: paste only `https://www.lantern-house.example/menu…` (also with `'s`, `]`, `>` or `”` at the end): the card is made, but the link stays in the field, where main empties it. Fix: `linkIn` uses the kit's `findWebLink` (export it from the v2 index).
4. [minor] apps/mobile/src/features/ask/anywhere/shared/links.ts:127 Every link now gets a card, but only the first is taken out of the words. Input: paste `<link A> <link B>` and send: 2 cards, and Tilly is asked "https://tickets.example/jazz", which spends an ask. Main asked the same, with 1 card. Fix: take out every address in `wordsWithoutLinks`.
5. [minor] packages/ui-native/src/v2/tilly.tsx:100 A keyboard correction in an address still being typed is taken for a paste. Input: type `https://lanternhuose`, the keyboard changes it to `https://lanternhouse.`: a card for the half address (main: none). The hand-over names this limit, but not that it is new. Fix: in `pasted`, when an address already stood in that place and was never reported, wait for the space or send.
6. [low] packages/ui-native/src/v2/tilly.tsx:56 A real address that ends in `'s` is cut: `https://en.wikipedia.example/wiki/McDonald's` is reported as `.../McDonald`. The first review asked for this cut and text alone cannot tell the two apart. Fix: none in code; name it under the hand-over's limits.
7. [low] packages/ui-native/src/v2/tilly.tsx:247 An app that learns later that a send failed cannot free the text: an `onSend` that resolves to `false` counts as sent (probe: 1 send, then locked). The app does not do this today. Fix: say in the prop note that the answer must come at once.
8. [low] .handover/pktilly-p1.md:65 It says the "pui05 round 1" #9 row can be deleted, but that finding also covers the chip's "×" and the prompts, still 36 high with a touch margin their box cuts off. Fix: replace the row with one for those two.

Tests: pass
Verdict: fix needed

## Each point of the brief

| Point | Result | Input used |
|---|---|---|
| #2 every address is reported | Done | Three at once in brackets, quotes and `<>`: 3 reports, in order |
| #3 a paste is told from what changed | Done, one new gap (finding 5) | Pasted over a longer one, in front of another, after a typed `https://` |
| #4 an edit does not report at each key | Done | Path deleted with words after it: 1 report, at send |
| #5 close and reopen | Done | The job's test; the real app drops the draft on close, so people see no change |
| #6 closing marks | Done in the kit, not in the app (finding 3) | 17 addresses of my own |
| #7 the same text is not sent twice | Done, but it causes finding 1 | Tap then Enter, also in strict mode; the same words sent again after a clear: 2 sends, right |
| #9 the mic | Done: 40 in a 44 field | Sizes read from the drawn sheet |
| #1 a link the app takes out | Not done, and says so. Right: the app would draw a second card | A, B, A: 2 cards, the last A stays in the field (main: 3 cards) |
| #8 the box scrolls away, #11 Close on the left | Not done, and says so. True: both need `structure.tsx`, another task's file | Read |
| #12, #13 listed only | Done | Read |
| "Done when": several addresses, each once, nothing twice | True in the kit | Its test, and my own |
| Type check clean | True, also joined with main | See below |
| What needs a real phone is listed | Done | Read |

Hand-over claims: the offline warning is true (finding 1). "The mark goes to Tilly" is not: with `…`, `'s`, `]`, `>` and `”` Tilly got only "is open?".

## Merge with today's main

Clean at 40d5c1d1a: no conflict, snapshots included. The sheet has one caller in the app, `TillyAnywhere.tsx`. Only the kit, its tests and the hand-over changed; no AI credit in the 13 commits.

## Tests run, on this work joined with main (throwaway copy, removed)

- Kit: `vitest run test/tilly test/v2.test.tsx` with my probe: 11 files, 376 tests, all pass (13 are mine).
- App: six test files of `src/features/ask/anywhere`: 227 tests, all pass. None of them brings the connection back, so none sees finding 1.
- My app probe, 9 cases: 3 fail with this work (findings 1 and 2), 1 fails with main's sheet (finding 2), 0 fail with the two-line fix.
- Type check and lint of the kit and the app: 8 of 8 tasks pass. With the trial fix: app type check passes, lint not run.
- The 25 new tests on main's sheet: 20 fail, 5 pass. Each fixed item has at least one that fails there. The 5 guard cases that already worked.
- Not checked on a real phone. Keyboard corrections and pastes were made as text changes.

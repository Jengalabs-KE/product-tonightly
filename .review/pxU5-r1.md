# pxU5: check, round 1 of 2

The Ask page on the web, sign-in on web and phone, the phone's first visit and sign-up.

Reviewed commit: 5797a2fa5 (`oracle/pxU5-join`: the piece 7c961f117 joined with the checked repair 9984ea262), against 14a90f3ab (main, also the merge base) and the piece's own start b9789fe21.

Blockers: 0
Majors: 2 (one new with this piece, one on main too)
Minors: 5

Verdict: may it land: **no**, not before major 1 is mended. It is one line and one test. Major 2 is on main too; its fix is as small and is in a file of this piece, so take it along.

## Majors

### 1. An Ask card gives our check date to a page that nobody checked then (new)

- Where: `apps/web/app/(consumer)/ask/model.ts:82` (`proofOf`).
- Trigger: any place of ours with a website, or any event of ours with a ticket page.
- What is seen: "Checked 10 days ago · their website", "Checked 10 days ago · the ticket page", and "Not checked yet, seen in a source 20 Dec · their website".
- Why it is not so: the server gives the website and the ticket page no date (`apps/api/src/modules/ask/catalog.ts:373` and `:464`, `seenAt: ""`). Its own note says that the check date is our listing's and not the ticket page's. The first source has the date, for example OpenStreetMap. The card takes the first source with a web address, finds no date there, and puts the listing's date beside it.
- It also takes the name of the data source off the card whenever there is a website. Sources are to be credited (CLAUDE.md, rule 1).
- On main: no. Main said "Checked 10 days ago", "Found on OpenStreetMap, checked 10 days ago" and "Found on Their website" apart (U45). The phone is right: it takes the first source.
- No test turns red: in `apps/web/test/ask-page.test.ts` and `ask-tilly.test.ts` each source that is drawn has a date of its own. No test has the server's real shape.
- Smallest fix: beside the date only a source with its own date: `o.sources.find((s) => safeHttpUrl(s.url) && readable(s.seenAt)) ?? o.sources[0]!`. The website stays on the place's own page, or comes as a second link without a date. Add one test with the two sources as `catalog.ts` gives them.
- Tried: yes. The line then says "Checked 10 days ago · OpenStreetMap" and "Checked 10 days ago · the Plansy listing". All 105 tests of the Ask page and sign-in stay green. A find from the web keeps its link.

### 2. A new code that is refused is not said (main too)

- Where: `apps/web/src/consumer/session/SignIn.tsx:348` (`codeError` needs `codeWrong`).
- Trigger: on the code page, "Send a new code" while the server refuses it (too many asked for) or there is no connection.
- What is seen: nothing at all. "We sent six digits to …" stays, so the person waits for a code that never comes. After a wrong code the page says "That code didn't work. Too many codes asked for. Try again in an hour. Check the last text …", which mixes two things.
- On main: yes, the same. The phone says it.
- Smallest fix: show `error` under the field also when `codeWrong` is false, without "That code didn't work."; and set `codeWrong` to false when a new code is asked for. Add one test.
- Tried: the first half, in the tests only (the same 105 stay green). Not looked at in a browser. The second half was not tried.

## Minors

1. `apps/web/app/(consumer)/ask/model.ts:55` (`sourceWords`). Trigger: sources named "Checked by Plansy", "Plansy members" or "Overture Maps". The card says "Checked 3 days ago · the checked by Plansy", "the Plansy members", "the Overture Maps". Fix: a short list of the server's labels with their words. Not tried. New. It shows more often once major 1 is mended.
2. `apps/mobile/src/features/ask/components/AiAsk.tsx` (`minWidth`). Trigger: phone letters above about 2.3 times at 320 wide, or 2.75 times at 393. The letters stop at twice the size, the room asked for does not, so both answers run past the card. At 3.1 times and 393 wide they end at 430. Both stay readable and equal. Fix: `Math.min(fontScale, 2)`. Tried: its 15 tests stay green. New. Measured in the app's web build with the letter setting put in by hand.
3. `apps/mobile/src/shell/RootLayout.tsx:105` (`darkTop`). Trigger: first open in the light theme. The page is dark now, but the clock turns light only on `/welcome`, so it is dark on dark for a moment. By reading, not tried. New.
4. `apps/web/app/(consumer)/ask/model.ts:120`. Trigger: an event of ours whose venue is words only, with no place of ours behind it. Main's card had "Directions". Now the card has none, and the event's own page draws it only with a linked place. Fix: keep the link on the card when the event has no linked place, or draw it on the event's page. By reading, not tried. New.
5. `apps/web/src/consumer/lib/askHold.ts:47`. Trigger: a question near 200 letters, then a tap on one of Tilly's words. The word is added at the end and cut off, so the same question goes again. Fix: cut the question, not the word. By reading, not tried. New.

## Point by point

1. **The faults it calls closed.** Looked at in running builds: Ask, sign-in and sign-up on the web, and First open, Welcome, number, code, name, taste and the last page of the phone app's web build. 320 and 393 wide (web also 1440), light and dark, letters at twice the size. Each card fact stands once, one filled button at most, errors stand under their field, there is a way on when nothing came, and nothing runs over an edge at twice the size. Closed as said, but for the source line (major 1).
2. **Changed sentences.** Options, a question back, nothing found (with and without words), a saved food need, today's asks used, refused, off topic, server down, 429 and 403: right in each. "Try again" stands only where it can help. Not right: major 1 and minor 1.
3. **Sign-in and consent.** No page says whether an account exists. Codes can not be asked for or tried more often than on main. Food needs: title, text, tick, Save and Skip are word for word, Save without the tick is refused, Skip sends a no, Back sends nothing, and both answers look the same. The texts for food needs, picks and Tilly are the same as on main. On the phone both answers to Tilly are the same button.
4. **Shared parts.** 17 addresses (13 pages, 4 not found) at 320, 393 and 1440 against main: the same pixels on the first screen, and the same boxes down the whole page, but for the longer text on `/privacy`, which is the repair's. Explore and Plans look the same when reached from Ask or from sign-in. The Ask field of the top bar is hidden on Ask only and is back on the next page.
5. **Who sees whom.** Nothing more of anybody than on main was found. The phone's follow buttons now wait for the list and show less, not more. Another person's waiting question is neither sent nor shown.
6. **Tests.** Without the change, 41 web tests and 17 phone tests are red. Older tests were changed for the new look. One became weaker in effect: the one about the source's date (major 1).
7. **The join.** Both parts are there in `AskAnswer.tsx`, and "Try again" and Tilly's own words ask again whether they may go. In the running build, signed in:
   - a no in a second tab that could not be saved: the privacy page says "Off, not saved yet", and the first tab's next tap sends nothing and shows the card; a new page does the same;
   - a yes on another device after that no: no question goes, the card asks;
   - a no on another device, then "Try again" here: nothing is sent, the card comes;
   - the server's own no: the card comes back once, and the first tap on yes is enough;
   - "Not now" that can not be saved: it says so, and the next question waits at the card.

   `ask-consent`, `said-no`, `tilly-last-word` and `tilly-answer` are green on the joined commit.

Tests: pass, but for one test that is red on main too

```
apps/web, whole app, part 1 of 2
 Test Files  130 passed (130)
      Tests  1661 passed (1661)
apps/web, whole app, part 2 of 2
 Test Files  1 failed | 128 passed (129)
      Tests  1 failed | 1921 passed (1922)
apps/mobile, whole app, parts 1 to 4
 Test Files  53 passed (53)       Tests  751 passed (751)
 Test Files  53 passed (53)       Tests  789 passed (789)
 Test Files  53 passed (53)       Tests  1123 passed (1123)
 Test Files  52 passed (52)       Tests  868 passed | 2 skipped (870)
size check of the web app
 First screens: 67 measured, 0 over 300.0 KB; biggest /takes at 295.0 KB.
next build with types: passed
```

The one red: `apps/web/app/(consumer)/_lib/test/consumer.test.ts:166` wants a date without its year, and the year has turned. It is red on main too and has a row.

Without the change (the files of b9789fe21 under the new tests):

```
web    Test Files  8 failed (8)    Tests  41 failed | 194 passed (235)
phone  Test Files  9 failed (9)    Tests  17 failed | 163 passed (180)
```

## Not checked

- A real phone: all phone pages were seen in the app's web build. It does not follow the letter setting, so large letters were put in by hand.
- The real API and its database. A stand-in gave made-up answers in the shapes of `catalog.ts`. The repair's own server part was not read again and its database tests were not run.
- The browser specs f02, f04 and ask-source-link were read, not run.
- The sign-up pages "What do you like?" and "food needs" were measured here, not against main.
- A screen reader was not used; the names and roles in the page were read.
- The report `.review/pxL1-r6.md` is not on this branch and was not read.

## Rows for docs/OPEN-ITEMS.md

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxU5 round 1, major 1 | `apps/web/app/(consumer)/ask/model.ts:82` (`proofOf`) | The card puts our listing's check date beside the website or the ticket page, which have none, and drops the data source's name. Beside the date only a source with its own date, and a test with the server's two sources. | major, before it lands |
| pxU5 round 1, major 2 (main too) | `apps/web/src/consumer/session/SignIn.tsx:348` | "Send a new code" that is refused says nothing, and "We sent six digits" stays. Show the error under the field without "That code didn't work." | major |
| pxU5 round 1, minor 1 | `apps/web/app/(consumer)/ask/model.ts:55` (`sourceWords`) | "the checked by Plansy", "the Plansy members", "the Overture Maps". A short list of the server's labels with their words. | minor |
| pxU5 round 1, minor 2 | `apps/mobile/src/features/ask/components/AiAsk.tsx` | Above about 2.3 times (320 wide) the two answers run past the card. `Math.min(fontScale, 2)`. | minor |
| pxU5 round 1, minor 3 | `apps/mobile/src/shell/RootLayout.tsx:105` | First open is dark in the light theme too, and the clock on it stays dark. Not seen on a phone. | minor |
| pxU5 round 1, minor 4 | `apps/web/app/(consumer)/ask/model.ts:120` | An event whose venue is words only has no way there any more, on the card or on its own page. | minor |
| pxU5 round 1, minor 5 | `apps/web/src/consumer/lib/askHold.ts:47` | With a question near 200 letters Tilly's word is cut off, and the same question goes again. | minor |

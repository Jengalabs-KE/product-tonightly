# pxU5-fix1: the source line on an Ask card, and a new code that is refused

Status: finished
Model and effort: opus, medium
Branch: claude/pxu5-fix1-aqp7u6, from 5797a2fa5 joined with origin/oracle/pxL2-land (5b926ee8f, newer than main and with main in it). Round 1 of 2, read against `.review/pxU5-r1.md` of the check's branch.

## The join

- `privacy/page.tsx`: the line about table bookings is pxL2's; the lines about Tilly and about this browser are pxU5's.
- `STATUS.md` clashed too: both entries stay.

## What changed

1. **Major 1, the source line** (`ask/model.ts`). Beside the date stands only a source with a date of its own. A place says "Checked 10 days ago · OpenStreetMap", an event "Checked 10 days ago · the Plansy listing". The website does not come as a second link on the card: it stands on the place's own page, and the ticket page has its "Get tickets" button. A find from the web keeps its link.
2. **Minor 1, the server's labels** (`ask/model.ts`). "the Plansy team" for "Checked by Plansy"; "Plansy members"; "Overture Maps"; "a partner of ours"; "a data partner"; "a listing". The others read well already. A test reads the labels out of `catalog.ts`, so a new one there turns it red.
3. **Major 2, a new code that does not come** (`SignIn.tsx`). The reason stands alone under the field, with the focus in it. "That code didn't work." goes as soon as a new code is asked for. Nothing says whether an account exists. The words are the server's and the page's own from before.
4. **Minor 2** (`AiAsk.tsx`): the room asked for stops growing at twice the letters, so both answers stay in the card.
   **Minor 3** (`RootLayout.tsx`): mended, one line. The clock is light on first open too.
   **Minor 4** (event page): an event whose venue is words only has "Directions" on its own page, a map search for those words as the card had it. The card can not tell if a place is linked, so it is not drawn there. A linked place that can not be read gets none.
   **Minor 5** (`askHold.ts`, `AskAnswer.tsx`): a long question loses whole words from its end; Tilly's word always goes.

No consent word, no limit and no server file changed.

## Tests

Web, the whole app once, in two parts, then its size check:

```
Test Files  131 passed (131)              Tests  1677 passed (1677)
Test Files  1 failed | 129 passed (130)   Tests  1 failed | 1944 passed (1945)
First screens: 67 measured, 0 over 300.0 KB; biggest /takes at 295.0 KB.
```

The one red is `consumer.test.ts`, a date without its year. It is red without this work too, and has its row (pxL1-fix5, seen).

Phone, the folders of the changed files (ask, shell, onboarding):

```
Test Files  72 passed (72)   Tests  1227 passed (1227)
```

Types and lint: clean for web and phone.

Without the change, the new tests on the old code:

```
web    Test Files  4 failed | 1 passed (5)   Tests  19 failed | 48 passed (67)
phone  Test Files  2 failed (2)              Tests  2 failed | 33 passed (35)
ask-consent, the new test alone              Tests  1 failed | 107 skipped (108)
```

Four new tests are green on the old code too, as they hold what must stay: the list of labels, a word after a short question, a wrong code still says so, and no directions without words. No older test was made weaker. The clock's test got one more page; the event page's stand-in can now say which venue it has.

In a browser (the dev server, made-up answers), 320 and 393 wide: too many asked for, no connection, a wrong code, and both after a wrong code. The right words stand under the field each time, the focus is there, and nothing runs over the edge. The Ask page with a place, an event and a place checked by us: each line as above.

## Done when

- 1 to 4 are done: yes.
- The counts are here: yes.
- Pushed: yes.
- No test runs any more: yes.

## Known limits

- The check says a phone button's letters stop at twice their size. In the code nothing stops them. The room asked for now fits the card at any size; above twice the size the words may take a second line.
- When no source of an answer has a date, the card still shows our listing's date beside the first one, as before; an older test holds that. The server always dates the first.
- A phone, and the event page's new link, were not looked at on a screen. The browser specs were not run; `ask-source-link` was read and still fits, its made-up source has a date.

## What is left

- One new row in `docs/OPEN-ITEMS.md`: the phone's words for a source.
- Round 2 of the check.

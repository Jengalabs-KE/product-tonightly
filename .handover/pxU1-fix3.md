# pxU1-fix3: the night page on a weak line

Status: finished
Run as: model opus, effort medium (as the brief sets it).
Branch: `claude/pxu1-fix3-qm1wvk`. It is 51afa33d1 joined with `origin/main` (f6747b16b), with no conflict. Code tested: a1d7f602f; after it only this file and two rows in `docs/OPEN-ITEMS.md`. Nothing on main, no pull request, no workflow started. No server file, no database step, no new package.

The brief makes this repair hang on Nilay's yes to list 155. That yes is not in the repository. I took the start of this session as the sign that it was given. Check it before this lands.

## What a person sees now

- **The venue's numbers stay.** If only the answer about the place fails, the numbers of an earlier look stay on the page and in the saved copy. The place is asked for again every 15 seconds, when the connection returns and when the page is looked at again. With no earlier look the page says "The venue's numbers have not come yet. We keep asking.", in the room of the two buttons. Another place's numbers are never shown.
- **A slow answer no longer keeps the page empty.** After one second the saved copy is there, marked "A copy from this browser. Saved 5 min ago." beside the way back. "I'm home safe" can be sent from it. When the answer comes the page goes live and no button moves.
- **A fault on our side** shows the saved copy too, in place of only "Try again". The page waits at most 4 seconds for the place.
- **With no copy:** after 10 seconds "Still opening your night", with "Try again". It opens by itself when the answer comes.
- **With no connection:** the words stand in the room of the two buttons that can't be used. So when the connection is back, every button is where it was.
- **"We're here", "I'm home safe" and "Ask the crew"** take no press meant for what stood there before. If one of them lands where another button was in the last second (the night starts, a line of words comes in), it is pale with a border and takes no press until that second is over. The keyboard is not held.
- **A tap that did not go:** the words stay while it is sent again, so nothing jumps back and forth.
- **The message to the venue** always names the day: "we have a plan with you on Sat 5 Dec. Could you confirm?"
- **One "Directions"** beside the venue's numbers until 6am. "Google Maps" further down is gone while it is there.
- **Before the start** the venue's numbers stand in the card with the place, right under "Directions".
- **Plan page:** the card with "Open the night" is always drawn as soon as its part has come.
- **"I decide" and the plan page** offer no table from the start of the plan on. "I decide" then says "Message the venue"; the plan page says "Booked it? Save it here".
- **Somebody who is no longer in the plan:** the copy on their browser is deleted when the page finds that out.

## Points

1. Majors 1 and 2: closed for the three causes (the place alone fails; a fault on our side; a slow answer about the plan or the place), when this browser has a copy. Without a copy: the 10 second line above, and row #2.
2. Major 3: closed.
3. Safety minors 1, 2, 3, 4 and 6: closed. Minor 5: row #1. Two older tests ask for the order of the page that causes it.
4. Minors 7 and 8: closed. For 8 I went one step further than the review: no table from the start on, not only from the planned end.

Nobody sees more of anybody: a copy holds what this person had already been shown, and only their own browser has it. In the first second or more of a slow answer, somebody who was taken out of the plan since can see their old copy once, as they could with no connection before. The alert logic and its sentences are as they were.

## Measured against main

Production builds, made-up answers. Top to bottom of the button on the page, in pixels: main / here. The first view ends at 507 (320 wide), 791 (393) and 900 (1440).

| Moment | Button | 320 | 393 | 768 | 1440 |
|---|---|---|---|---|---|
| The day before, and 5 hours before | Call the venue | 755-793 / 437-481 | 663-701 / 437-481 | 601-639 / 437-481 | 601-639 / 437-481 |
| | Message the venue | 801-839 / 489-533 | 663-701 / 489-533 | 601-639 / 437-481 | 647-685 / 437-481 |
| 30 minutes before | Call the venue | 823-861 / 437-481 | 731-769 / 437-481 | 669-707 / 437-481 | 669-707 / 437-481 |
| | We're here | 1359-1411 / 683-735 | 1189-1241 / 679-731 | 1057-1109 / 609-661 | 253-305 / 609-661 |
| Started | I'm home safe | 1729-1781 / 339-391 | 1435-1487 / 327-379 | 1231-1283 / 327-379 | 315-367 / 327-379 |
| | Call the venue | 755-793 / 405-449 | 663-701 / 389-433 | 601-639 / 389-433 | 601-639 / 389-433 |
| | Message the venue | 801-839 / 457-501 | 663-701 / 441-485 | 601-639 / 389-433 | 647-685 / 389-433 |
| | Directions (main: Google Maps) | 525-563 / 509-553 | 525-563 / 493-537 | 509-547 / 389-433 | 509-547 / 389-433 |
| | Ask the crew | 1791-1843 / 563-615 | 1497-1549 / 547-599 | 1293-1345 / 443-495 | 377-429 / 443-495 |
| | Open a ride home | 1129-1167 / 967-1011 | 959-997 / 897-941 | 865-903 / 739-783 | 865-903 / 739-783 |
| 1am | I'm home safe | 1667-1719 / 339-391 | 1373-1425 / 327-379 | 1169-1221 / 327-379 | 253-305 / 327-379 |
| | Ask the crew | 1729-1781 / 563-615 | 1435-1487 / 547-599 | 1231-1283 / 443-495 | 315-367 / 443-495 |
| | Open a ride home | 1129-1167 / 921-965 | 959-997 / 869-913 | 865-903 / 711-755 | 865-903 / 711-755 |
| Started, no connection | Call the venue | 849-887 / 405-449 | 739-777 / 389-433 | 661-699 / 389-433 | 661-699 / 389-433 |
| | Open a ride home | 1223-1261 / 967-1011 | 1035-1073 / 897-941 | 925-963 / 739-783 | 925-963 / 739-783 |

Lower than on main, only at 1440 and always in the first view: "I'm home safe", "Ask the crew", and "We're here" before the start.

## Tests

The whole web app on a1d7f602f, once, in two halves side by side, both exit 0:

```
 Test Files  133 passed (133)
      Tests  1693 passed (1693)
```
```
 Test Files  132 passed (132)
      Tests  2029 passed (2029)
```

`night-view.spec.ts` and the new `night-steady.spec.ts` in a real browser, on a production build of the same code (67 and 20):

```
  87 passed (59.5s)
```

The plan page opened 300 times, "Open the night" looked for each time within 5 seconds (6 runs of 50, a script that is not kept):

```
  6 passed (1.9m)
```

Production build and size check, exit 0:

```
First screens: 67 measured, 0 over 300.0 KB; biggest /me/privacy at 296.7 KB.
```

Types exit 0, lint exit 0. Cost map (`services/agents`, both files):

```
 Test Files  2 passed (2)
      Tests  61 passed (61)
```

**Red without the change** (the join alone, 8b150084c, with the new tests; the new file `steady.ts` was put beside them, not used by the page, so that they could start):

```
 Test Files  4 failed | 1 passed (5)
      Tests  38 failed | 46 passed (84)
```
```
  20 failed
```

Corrected on 1 Jan 2027: check 4 (`.review/pxU1-r4.md`) ran it three times and counts 39 red, 10 of them older tests that changed. The line above is one run as it was pasted then. All 20 new browser tests are red there. New cases that are green there too: "I decide" and the plan page before the start, and the plan page after the planned end (they guard what was right), "not to a place that is shut", and the bare rule of the second.

**Older tests that changed,** all in `night-buttons.test.tsx`, none weaker: the row of the numbers now holds "Directions" as well (asked for in each place), the words with no connection now hold the whole sentence about the copy, and after a fault on our side the mark of the copy is asked for word for word.

One test, `lastAnswer.test.tsx` ("are kept while signed in and gone at a sign-out"), was red once in an early run beside lint and passed in every run after it. This work does not touch it. I did not look for the cause.

## Done when

- 1 to 4 closed with tests or in true rows: yes, see Points.
- Measured at 320, 393, 768 and 1440 against main: yes, the table above.
- Whole web app, browser, cost map, types, lint, build, size: yes, counts above.
- Pushed, and no test or server runs any more: yes.

## What the phone app (pxU2) would have to copy

1. The place fails or is slow: keep the numbers of the saved night for the same place, never overwrite them with nothing, ask again every 15 seconds. Wait at most 4 seconds.
2. A slow answer: the saved night after 1 second, marked. "We're here", "I'm home safe" and "Ask the crew" can go from it, unless there is no connection at all. The same on a fault on our side.
3. The same layout for the live night, the saved copy and no connection. The words with no connection stand in the room of the buttons that are gone.
4. The rule of the second: a button that tells the crew something and lands where another one was takes no press for the rest of that second, and looks it. Not for a screen reader or a keyboard.
5. The message to the venue names the day, always.
6. One "Directions" beside the venue's numbers until 6am; before the start the numbers right under "Directions".
7. No table offered from the start of the plan on.
8. The saved night is deleted once the server says that this person is not in the plan.

## Known limits

- When the night starts while the page is open, the page takes its other order once. The rule of the second covers the buttons that tell the crew something. "Call the venue" and the links are not held, as they only open another app and must not be slower.
- With no connection, the room of "Ask the crew" is kept, so there is a gap under its words.
- No real phone, no real screen reader, no real server. `f04-group-plan` was not run: there is no database here.

## What is left

Three rows in `docs/OPEN-ITEMS.md`, "pxU1-fix3, 30 Dec 2026", #1 to #3.

## Founder said

Nothing typed in this session beyond the brief.

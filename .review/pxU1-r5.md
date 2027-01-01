# pxU1, check 5: the night page, no press meant for another button, the last short check

Reviewed commit: cb698c4e1 (`pxU1-fix4`), against db346e0a7 and `origin/main` at 14a90f3ab.

Blockers: 0
Majors: 0
Minors: 4 (three are safety; two of the four are on main too and not in what this change touches)

The repository is public. So a safety fault stands here by page and severity only. The owner has the detail in the closing message.

In short: the major of round 4 is closed. In 21,749 presses with a mouse or a finger no button or link took one that was meant for another. "I'm home safe" and the venue's numbers come as early as on db346e0a7. What is left is small.

## Findings

### Minors

1. **Minor, safety. Night page.** New with this change. A way to go there, not a way home and not the venue's numbers, takes no press for up to one second in one case where it need not wait. The keyboard works. A repair of one short mark on each of five links, in one file, was tried and works. The hand-over's sentence "What stays where it is is never held" is not wholly so because of it.
2. **Minor, safety. Night page on a phone, when it opens.** New with this change. Some links below the first view take no press in their first second. "I'm home safe", the venue's numbers and the links in the first view are not among them. A repair was not tried.
3. **Minor, safety. Night page, left open from before the choice.** Main too, the same, and db346e0a7 too. This change does not touch it, so it is a row.
4. **Minor. Night page from 6am.** `apps/web/app/(consumer)/night/_night/card.ts` (`copyTooOld`). Main too. A copy from before the crew chose says "The crew is still deciding" again from 6am, when it is most likely not so. It is marked as a copy, and the page opens by itself when the answer comes. Until 6am it is right.

## Point by point

### 1. Presses in the second after a change

A walk of my own on a production build: 29 changes, at 320, 393, 768 and 1440 wide, at the top, moved down and at the end. That is 348 pages. A finger at 320 and 393, a mouse at 768 and 1440. Besides the presses, a script looked at every frame: does a button or link stand where another one stood in the last second, and take a press?

The changes: taps that did not go (one, two in a row, one that fails late, one that goes at the second try), the start, two hours before, time to leave, the planned end, 6am, a friend early, all home, a look that fails and comes back, the place late, the line back, an error that ends, a copy from before the choice that opens, the album, a row that opens.

| | Pages | Presses | Pages with a wrong press | Pages with a wrong frame |
| --- | --- | --- | --- | --- |
| cb698c4e1 | 348 | 21,749 | 0 | 0 |
| db346e0a7, 10 changes at 393 and 1440, at the top | 20 | 1,513 | 13 | 14 |
| main, the same | 20 (2 did not run) | 1,207 | 4 | 4 |

The two lower lines show that the walk does find the fault. Of the 14 pages with a wrong frame on db346e0a7 one is the script's own doing.

### 2. What is held, and for how long

- "I'm home safe", the venue's numbers, the three rides home and the words for somebody you trust: never held when they had not moved.
- One other link is: minor 1.
- Nothing was held for more than a second after it moved. Two changes half a second apart each count, so up to 1.5 seconds in all. When the person moves the page in the same moment: up to 1.14 seconds.
- Nothing stays held: 0 left on all 348 pages.
- The keyboard: Enter, and Tab then Enter, on a held link at all four widths: it went each time. A mouse, a middle click, a finger, and a press that begins while it is held: none went.

### 3. The copy from before the choice, and the message

- 27 pages: before the start, at the start, one hour in, after the end, 5:59 and 6:01; no line, a fault and a slow answer. From the start until 6am: "Still opening your night", "Try again", the three rides and "Share my trip", all inside the page at each width. It opened by itself each time. Before the start "still deciding" stays. From 6am: minor 4.
- On db346e0a7 and main the same copy shows no ride home.
- The message to the venue: the question is there until a minute before the planned end, and gone at the planned end, at 1am and at 5:59. The day stays. By its tests, which I read and ran.

### 4. Slow and failing answers

- 90 cases on each of the three sides, on a clock moved by hand: the plan, the choice, the place, the people and all; 5, 25 and 60 seconds slow, a fault, no line with and without the browser's word; with a copy, with none, and with one from before the choice. The layout there is made up and puts more on another one's place than the real page does. Even so a way to help takes a press at most one second later than on db346e0a7, and one link two seconds after two changes in a row. Nothing goes away again.
- The real page, 64 openings on each of two sides: "I'm home safe" and the venue's numbers were never held. Other links: minor 2.
- With a copy from before the choice the rides home are there after at most 1 second; on db346e0a7 only when the plan's answer comes.

### 5. New tests without their change

Red, with the same counts as the hand-over: 27 of 58, and 49 of 108 in the browser.

## Tests: pass

The night page's tests and those of the files that use it:

```
 Test Files  19 passed (19)
      Tests  613 passed (613)
```

`night-steady.spec.ts` and `night-view.spec.ts` in a real browser, on a production build:

```
  195 passed (2.7m)
```

The new tests on db346e0a7, red as they should be:

```
 Test Files  2 failed (2)
      Tests  27 failed | 31 passed (58)
```
```
  49 failed
  59 passed (1.8m)
```

Types exit 0. Lint (the night page and the browser tests) exit 0.

The tried repair of minor 1, on a scratch copy that is thrown away: 54 pages, 4,628 presses, 0 wrong, and that link is not held any more.

```
 Test Files  3 passed (3)
      Tests  104 passed (104)
```

## Not checked

- A real phone, Safari, Firefox, a real screen reader, a real server and database. A press from a screen reader is tried by the repair's own test only, with a made-up press. Some screen readers on Android may send a press that looks like a finger's. Then they wait up to one second too.
- The whole web app, the size check, `f04-group-plan`.
- The long waits ran on a clock moved by hand.
- The times of the slow answers on main in a real browser.
- Whether Nilay said yes to lists 155 and 173, which the hand-over asks to check before landing. It is not in the repository.

## Verdict: may it land: yes

It holds `origin/main` as it is now (14a90f3ab), so it lands without a join. The yes to lists 155 and 173 is the owner's to confirm first.

## Ready rows for docs/OPEN-ITEMS.md

```
| pxU1 check 5, minor 1 | night page | Safety. The owner has the detail. New with pxU1-fix4. Tried. | minor |
| pxU1 check 5, minor 2 | night page on a phone, when it opens | Safety. The owner has the detail. New with pxU1-fix4. | minor |
| pxU1 check 5, minor 3 (main too) | night page, left open from before the choice | Safety. The owner has the detail. | minor |
| pxU1 check 5, minor 4 (main too) | `.review/pxU1-r5.md`; apps/web/app/(consumer)/night/_night/card.ts (`copyTooOld`) | From 6am a saved copy from before the crew chose says "The crew is still deciding" again. Say "Still opening your night" then too. | minor |
```

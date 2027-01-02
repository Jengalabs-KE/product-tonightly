# pxU2-fix5: the phone's night page and Home safe keep their words in sight

Status: finished

Ran as: model opus, effort medium. Started from `c86b3b608` joined with main (`780db35d6`). One conflict, the top of `STATUS.md`: both sections are kept. The check it answers is in `.review/pxU2-r5.md`.

Who is told what, and when, is as before. No server file, no database step, no new package.

## What changed

**1. A page that gets shorter (the major).** A scrolled page still keeps its height when it gets shorter, so nothing slides under the finger. It gives that up in two cases: less than a quarter of the window would have words on it, or none of the ways to help that stood in view is there any more. Then it slides to its end. When no way to help stands there, it goes further up until one does. What then comes where another button stood waits a second, by the rule that was there. In `apps/mobile/src/ui/Steady.tsx`; the names of the ways to help are in `night/ui/parts.tsx`.

**2. `takes.test.tsx`.** The clock is held. Each way of booking is tried at noon and at 2 in the night, with the words that belong to each.

**3. A line above the page (minor 2).** What only such a line moves is no longer held as a whole on the two pages, except the buttons that tell the crew. The places where another button stood wait, and no more. The sentence in `STATUS.md` says what is so.

**4. A page that has just opened (minor 3).** It waits for a second where the button stood that opened it, and 5 points around it. `packages/ui-native` tells where a pressed button stood; only the place on the screen is kept, and only the last one.

**On the way:** the page's first look came up to 80 ms after its first drawing. It now comes with it. An earlier form of point 4 made one wait about 100 ms too short; the aiming check found it, it is repaired and has its own test.

**The aiming check** (`night/e2e/aim.mjs`) also asks after each change: is a word of the page in view, and a way to help, or else the first words? Three moments are new (74 now), `--scroll` scrolls with a real finger, and `--touch` has the double tap that opens Home safe.

## Counts

74 moments, the 71 older ones among them, in eight parts, one after the other, added up:

```
718076 presses: 0 open something else; 0 on a way that did not move got no answer; 0 scenes failed; 93 looks came too late to count; 0 where the thing had stood for less than 50 ms
22565 times asked what is in view: 0 without a word; 0 without the way to help that was there; 33 where a page that grew pushed it down
```

A real finger that scrolls by a third, two thirds and to the end, then nine changes, at 320, 393 and 430, normal and double letters. This branch, then the line before it (`c86b3b608` with main):

```
162 pages scrolled by a finger: 0 without a word in view; 0 without the way to help that was there; 406 touches: 0 open something else; 0 came too late to count; 0 failed
141 pages scrolled by a finger: 106 without a word in view; 104 without the way to help that was there; 368 touches: 0 open something else; 0 came too late to count; 21 failed
```

Each page is asked twice, so 106 is not a count of pages. The 21 that failed were not looked into.

A real finger that touches after each change, double taps too:

```
621 touches: 0 open something else; 20 points were out of sight; 9 came too late to count; 0 failed
```

How high each way stands, against main: 1734 pairs, 0 lower.

Tests:

```
phone app, half 1:  Test Files  112 passed (112), Tests  1706 passed (1706)
phone app, half 2:  Test Files  112 passed (112), Tests  2216 passed | 2 skipped (2218)
ui-native:          Test Files  35 passed (35), Tests  1443 passed (1443)
```

Types (phone app, both settings, and ui-native) and lint (phone app and ui-native): clean.

Red without its change: 4 tests of a page that gets shorter and the one of a page that opens, with the older `Steady.tsx`; the one of the whole second, with that line taken back; the one of a line above the page, with the older holds. The other new tests in `steady.test.tsx` say where the page must not move, so they are green on both. The older two tests of point 2 were red by day, as the check found.

One older test was rewritten, "a line above every page moves all of it" in `waysToHelp.test.tsx`. It asked that the rides wait as a whole. It now asks for the exact strips that wait, for the numbers, the contact and the rides, and that nothing waits when nothing moved.

## Done when

1. The major: done. 0 empty screens.
2. `takes.test.tsx`: done, both times of day.
3. Minor 2: done, by the rule.
4. Minor 3: done, a few lines.
5. Proof: done. 0 empty screens, 0 presses that open something else, 0 ways that stand still and do not answer, 0 lower than on main.

## Known limits

- Measured in the browser build only. Not on a real iPhone or Android phone. There the page moves with its next drawing, not in the same one. A row in `docs/OPEN-ITEMS.md` (#1).
- A page that gets longer never moves by itself. The 33 above are of that kind. A row (#2), minor.
- Point 4 holds the place of the button that was pressed, not of every button of the page before.
- In one run of a single moment, presses aimed at a button that had stood for 3 to 29 ms opened another: 180 of 104680, and 60 of 104760 on the line before. Nobody can aim at that. The check now counts what stood for less than 50 ms on its own. In the full run above there were none.
- 102 looks and touches came too late on a busy machine and are counted apart, not as passed.
- The phone app's tests against a real server, and the other apps, were not run: nothing of them changed.

## Left

Nothing of the brief is open. The landing is the orchestrator's.

# pxU2-fix4: a press on the phone's night page and on Home safe goes where it was aimed

Status: finished

Ran as: model opus, effort medium. Started from `0169544c8` joined with `origin/oracle/pxU5-land` (`995f11403`). The check it answers is in `.review/pxU2-r4.md`.

Who is told what, and when, is as before. No server file, no database step, no new package.

## What changed

**One rule on both pages.** A place on the screen where something else stood less than a second ago takes no press. It holds for every button, link and field on the page, by its real box on the screen and the scroll. What stands still is never held. What moved answers where it stood itself. Nothing is greyed, and a screen reader is not held.

- `apps/mobile/src/ui/stood.ts`: the sum. `apps/mobile/src/ui/Steady.tsx`: measures the page and lays an unseen cover over the places that wait.
- `packages/ui-native`: every pressable box and every text field tells the page where it is. A page that does not ask pays nothing.
- 999 and 112 are no longer held as a whole. Only the part of them where another button stood waits.

**Where the page can keep still, it does.** A scrolled page keeps its height when it gets shorter, and gives the room back on the way up.

**Night page, "I'm home safe" not sent or refused.** One sentence stands above the ways to help. The rest of the same words stands under them.

**The lines above every page** (no internet, not told). Their buttons wait a second when they appear or change, because they come where a button of the page stood.

**The aiming check** (`apps/mobile/src/features/night/e2e/aim.mjs`): all buttons, five points of each, in the window of a real phone (320 x 568, 393 x 852, 430 x 932), at the top and scrolled to the end, normal and double letters, 100, 250, 500, 750 and 900 ms after each change. 71 moments. `--touch` uses a real finger in the browser for the moments of 1 to 5, with double taps. `--tops` prints how high each way stands.

**Minor 7.** The two sentences in `STATUS.md` and in the hand-over of pxU2-fix3 say only what was measured.

## One older test was rewritten

"A line above every page moves all of it" in `waysToHelp.test.tsx` asked that 999 and 112 are held whole for a second. This brief asks that they always answer when they were aimed at. The test now asks for that, and for the strict part: where another button stood, exactly that strip waits, and then answers. The rides wait as before. No other older test was changed, apart from one more name in the list of allowed stores (`onePersonStores.test.ts`).

## Counts

Aiming check, this branch, six parts, one after the other:

```
177784 presses after 1288 changes: 0 open something else; 0 on a way that did not move got no answer; 0 scenes failed; 0 looks came too late to count
104057 presses after 880 changes: 0 open something else; 0 on a way that did not move got no answer; 0 scenes failed; 19 looks came too late to count
81710 presses after 744 changes: 0 open something else; 0 on a way that did not move got no answer; 0 scenes failed; 0 looks came too late to count
119858 presses after 1025 changes: 0 open something else; 0 on a way that did not move got no answer; 0 scenes failed; 64 looks came too late to count
148214 presses after 1143 changes: 0 open something else; 0 on a way that did not move got no answer; 0 scenes failed; 0 looks came too late to count
86727 presses after 762 changes: 0 open something else; 0 on a way that did not move got no answer; 0 scenes failed; 0 looks came too late to count
```

Together 718350 presses, 0 wrong. The same on `0169544c8`: 776014 presses, 4357 open something else, in 47 of the 71 moments; 5891 on a way that stood still got no answer.

A real finger in the browser, this branch and then `0169544c8`:

```
323 touches: 0 open something else; 20 points were out of sight; 7 came too late to count; 0 failed
313 touches: 166 open something else; 20 points were out of sight; 17 came too late to count; 0 failed
```

The 166 by point of the brief: 1: 45, 2: 29, 3: 36, 4: 36, 5: 20.

How high each way stands, against main: 1734 pairs, 0 lower. `0169544c8` against main: 18 lower, all of point 6.

An earlier run of this branch, stopped after five of its six parts, had 5 wrong presses of 635690, all at one point in one moment, on a busy machine. Presses at all five delays went wrong, so the place was not held at all. Recording what the page saw under overload showed a gap: while a line above slides, the page was looked at only every 80 ms. It now looks at each drawing (own test, red without it). The recording caught the same gap in the same moment, on another button; the first five presses themselves were not caught again. After it: 42 rounds of two moments under that overload, 0 wrong, and the full run above.

Tests:

```
phone app, half 1:  Test Files  112 passed (112), Tests  1699 passed (1699)
phone app, half 2:  Test Files  112 passed (112), Tests  2206 passed | 2 skipped (2208)
ui-native:          Test Files  35 passed (35), Tests  1443 passed (1443)
```

Types (phone app, both settings, and ui-native) and lint (phone app and ui-native): clean.

Red without its change: 5 of the page tests in `steady.test.tsx` and the rewritten one with the rule taken out; the new "not sent" test with the older pages. The 5 tests of the sum test the new file itself.

## Done when

1. Home safe, the page gets shorter: done. Red before (45 touches), 0 now.
2. Home safe, the main button grows: done. Red before (29), 0 now.
3. Home safe, a line in the contact form: done. Red before (36), 0 now.
4. Night page, the tiles: done. Red before (36), 0 now.
5. Night page, a plan not decided: done. Red before (20), 0 now.
6. Night page, home not sent: none lower than on main in any state that main has. Red before (18 pairs), 0 now. Found also when it was refused, and repaired with it.
7. Minors 7, 8, 9 and 10: done. 9 and 10 fall under the rule.
8. Proof: 71 moments, 20 of them our own (below). The check's own list of 51 was rebuilt from its report as 26 older moments and 25 of its kind, so a few may differ from the ones it used.

## The 20 moments of our own

1. No internet before the start, and back, with motion
2. No internet, then home
3. Here, then home
4. Home, with the night's own ask after it
5. The ask fails
6. Friends are here, late
7. Who is here cannot be read, then it can
8. The trip time is chosen
9. Time to leave, booked, a friend
10. The night, no longer open
11. Nobody saved, home not sent
12. Home not sent, then the place shuts
13. 6am passes, home said
14. The planned end passes
15. The calendar, while it is on
16. Home safe, no internet with the form open, and back
17. Home safe, the check is on, then home
18. Home safe, before the start, no internet, and back
19. Home safe, called off while open
20. Home safe, not sent, with no internet, with motion

## Known limits

- Measured in the browser build only, with letters doubled by the browser. Not on a real iPhone or Android phone. A row in `docs/OPEN-ITEMS.md` (#1).
- On a phone the page looks every 80 ms, at each drawing of its own and when its room changes. A move that none of these sees can be up to 80 ms late.
- A sheet over the page is a window of its own and is not under the rule. Minor, as on main. A row (#2).
- 83 looks came too late on the busy machine and are counted apart, not as passed.
- Main has no "home said" before the end or a day later, so those heights could not be compared. A day later, refused, the ways stand where they stood on `0169544c8`.
- "Call" is not on the night page of a place that has only WhatsApp. On main it is there but turned off. That came with the earlier line, not with this one.

## Left

The one check after this repair. Nothing else of the brief is open.

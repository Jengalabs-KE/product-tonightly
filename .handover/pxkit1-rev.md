# pxkit1-rev: check of pxkit1, round 1 of 2

Status: finished

Model and effort: as the brief sets them (effort high).

## Founder said

(nothing)

## In short

May it land: **yes**. No blocker, no major. 5 minors and 3 low, all older than this work but for one row it took out too early and one low about the new ring. The report is `.review/pxkit1-r1.md`.

## What changed

Two files: `.review/pxkit1-r1.md` and this one. No code was changed. Trial fixes were made in throw-away copies, which are gone.

## Tests run

On `542b0d13c`:

```
packages/ui-web                 Test Files  31 passed (31)     Tests  1408 passed (1408)
packages/ui-native              Test Files  34 passed (34)     Tests  1436 passed (1436)
apps/web                        Test Files  232 passed (232)   Tests  3114 passed (3114)
apps/web, size of every page    67 measured, 0 over 300.0 KB
apps/mobile                     Test Files  194 passed (194)   Tests  3085 passed | 2 skipped (3087)
types and lint of those four    8 of 8 clean
```

- The first `apps/mobile` run could not load 130 files: a shared package was not built yet on this machine. Built, then the whole run again: the line above.
- 36 faults put back one at a time, each with its own test file: 36 of 36 red.
- In a browser, beside `main`: 128 website pictures and 68 phone app pictures, no difference that stays.

## Done when

| Line | Result |
| --- | --- |
| Each row by its trigger, web and phone | Yes, 20 of 20. Three phone points by test only: background, long press on a real phone, screen reader |
| Undo at the edge, two in a row, page closed, list drawn anew | Yes |
| Size of every page against main | Yes, 67 pages, none over, limit untouched |
| Keyboard, screen reader, largest text, 320 wide, light and dark | Yes in a browser. Spoken names were read from the page, not with a screen reader |
| The whole website and phone app once each | Yes, tests and pictures |
| New tests red without their change, older ones none weaker | Yes |
| No switch, no database step, nothing sent | Yes |
| Report pushed | Yes |
| No test runs any more | Yes |

## Known limits

- No real phone, no Safari, no Firefox.
- Finding 4 (the menu closing when the finger lifts) is seen only where touch is imitated.
- The phone app was seen without a sign-in and with made-up picks.

## What is left

- Landing, by the orchestrator.
- The rows at the end of the report go into `docs/OPEN-ITEMS.md`. The most useful is the third: it puts back the half of pui03 #5 that is still open.
- Rows pui03 #14 and #16 and pui04 #8 and #9 can be taken out.

# pxU2-chk2: check of the phone's pages, round 2 of 2

Status: finished

Model and effort: the ones the brief sets (effort high), no helpers. The name is left out because this repository does not name tools.
Reviewed: `origin/claude/pxu2-fix1-geuww0` at `bc79aedbf`, against `origin/main` at `f6747b16b` and `cf6fcff1f`.
Report: `.review/pxU2-r2.md`.

## Founder said

Nothing typed in this session beyond the brief.

## What changed

Two files: the report and this hand-over. No product code. The fixes that were tried stood in a scratch copy outside the repository and are gone.

## The answer

May it land: no. No blocker, 5 majors: 3 new with the piece, 2 on main too. 9 minors. All five majors are about safety, so only the page and the severity stand in the report. The detail is in the closing message.

## Tests run

```
apps/mobile, the whole app once, at bc79aedbf, half 1
 Test Files  105 passed (105)
      Tests  1577 passed (1577)
apps/mobile, half 2
 Test Files  105 passed (105)
      Tests  2046 passed | 49 skipped (2095)
packages/ui-native
 Test Files  34 passed (34)
      Tests  1437 passed (1437)
apps/mobile, stage.test.ts with the website's rule put in for one run
      Tests  95 passed (95)
```

New tests on the old code: 96 red (night 30 and 17, plan 23 and 11, place 14, kit 1). Types and lint clean.
In the app's own web build: about 700 page loads against a made-up server, this piece and main side by side.

## Done when

- The report is pushed: yes, with this file.
- No test runs any more: yes. No server either.
- Each finding of round 1 tried again: yes. 9, 10, 11, 19, 20 and part of 12 by their tests only.
- The clock, three people, a slow line and none: yes. Slow and failing answers at 393 wide only.
- The table of moments against the website: yes for the rule and the words. The website's own pages were not built.
- Ways of booking times contacts: yes on the result and booking pages. The place page by its tests.
- Who is told what, and when: unchanged.
- The whole phone app once, on exactly the reviewed commit: yes.

## Known limits

- No real phone, no simulator, no real server. Letters were doubled in the browser.
- The place, event and vote pages were not opened in the browser this round.
- The tried fixes are sketches: they show that the place works. They were not looked at as a design.

## What is left

- Majors 1 to 3 of the report, in two files, before landing. 1 closes 4 as well.
- Major 5 is on main today and is next.
- Ten rows for `docs/OPEN-ITEMS.md` stand ready in the report. They were not put in, because this was report only.

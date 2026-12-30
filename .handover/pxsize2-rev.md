# pxsize2-rev: check of the room on /activity and /plans, round 1 of 2

Status: finished

Model and effort: the ones the brief names (effort high). The model is not written here, because this repository names no AI tool.

## Founder said

Nothing was typed in this session beyond the brief.

## What changed

Only two files: this one and the report `.review/pxsize2-r1.md`. No code was changed.

Result: 0 blockers, 0 majors, 3 minors. May it land: yes. Finding 1 (a button that stays busy when the line fails twice in a row) is new with this piece and has a small fix that was tried.

## Tests run

The whole web app and the size check, once each, on `6995ae6b5`:

```
 Test Files  255 passed (255)
      Tests  3349 passed (3349)
67 pages measured, 0 over 300.0 KB. Budget kept.
```

Types and lint of apps/web: exit 0. New tests with the old callers: 5 failed | 2 passed (7). With both tried fixes, in a throw-away copy: 135 passed in the 11 web files they touch, 13 passed in the contracts file.

The checker's own, not kept: 114 answers and 14 cases of a broken line, offline and a change of person on both builds; 10 slow-line cases on both; 150,000 damaged plans; 15 small breaks of the new code.

## Done when

| line | result |
|---|---|
| 1. Sizes built here: both at 275 KB or less | 255.4 and 255.5 |
| 1. No other page bigger | yes, but for 110 bytes on /takes and 3 bytes on one more |
| 2. At least 30 broken answers, refused wherever they were before | yes; none is taken now that was refused before |
| 3. Slow line, broken line, offline | yes, but for finding 1 |
| 4. Signed out, signed in, another person | yes, nobody saw a plan of somebody else |
| 5. New tests red without their change, older none weaker, whole web app once | yes |
| Report pushed, no test running | yes |

## Known limits

No real phone, no other browser, no real server. The rest is under "Not checked" in the report.

## What is left

- The writer or the lander: findings 1 and 2, one small change each.
- The three ready rows for `docs/OPEN-ITEMS.md` are at the end of the report.

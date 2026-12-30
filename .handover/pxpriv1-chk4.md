# pxpriv1-chk4: short check of the last repair (round 4 of 4)

Status: finished

Model and effort: as the brief names them. The session can not read its own effort setting. The model is named in the closing message, not here, because no tool is named in this repository.

Report: `.review/pxpriv1-r4.md`. Reviewed commit: ef48d509a.

Verdict: may it land: yes. Blockers 0, majors 1 (main too, wider there; one sentence, tried), minors 1.

## What changed

Only the report and this file. No page, test or document was touched.

## Tests run

```
website, all                                  # tests 61   # pass 61   # fail 0
website, the major's fix tried                # tests 61   # pass 61   # fail 0
website, types and lint                       0 errors, 0 warnings, 0 hints. Lint clean
web app, pages and saved link                 Test Files  16 passed (16)   Tests  174 passed (174)
web app, deletion, terms list, signed out     Test Files  7 passed (7)     Tests  67 passed (67)
web app, the major's fix tried                Test Files  1 passed (1)     Tests  8 passed (8)
web app, types; lint of the changed folders   clean
red wanted, website, all old pages            # tests 28   # pass 23   # fail 5
red wanted, web app, old web pages            Tests  5 failed | 14 passed (19)
```

The red runs page by page are in the report.

## Done when

- The report is pushed: yes, with this file.
- No test runs any more: yes.

## Known limits

- I did not have the author's brief. "Not named by the task" was judged by the hand-over and round 3.
- Whether a person does the monthly work can not be seen in the repository.

## What is left

- The one sentence of the major, in three places.
- The two ready rows in the report, for `docs/OPEN-ITEMS.md`.

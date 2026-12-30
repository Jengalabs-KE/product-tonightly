# pxpriv1-chk2: check of the privacy pages repair, round 2

Status: finished

Model and effort: run on the model the brief names. Its name is left out of this public file. This session can not read its own effort setting.

Reviewed: 37168d7c1 against aea666a6d and `origin/main` at 31dbdfcc9. The report is `.review/pxpriv1-r2.md`.

## The answer

- May it land: **yes**.
- Blockers 0. Majors 1 open, on the website's `/takedown`, on main too. Minors 6.
- Both majors of round 1 are closed. The minors 1 to 4 and 6 are closed; one more small thing was found near minor 4. The minors 5, 7, 8 and 9 have rows.
- With every provider switched on, nothing left our servers without a saved yes, in 50 cases. The server change lets nothing out that did not go out before.

## What changed

Only this file and the report. No code, no page, no row.

## Tests run

```
website, all                                  # tests 56   # pass 56   # fail 0
website, trial merge with main                # tests 56   # pass 56   # fail 0
web app: privacy, settings, ask, sign-in      Test Files  13 passed (13)   Tests  91 passed (91)
services/agents, all                          Test Files  61 passed (61)   Tests  2913 passed (2913)
api, ask (two runs)                           Tests  45 passed (45)   Tests  157 passed (157)
api, consents and table requests              Test Files  6 passed (6)     Tests  84 passed (84)
api, guests by plan link                      Test Files  12 passed (12)   Tests  191 passed (191)
```

Red without the change: website 5, web app 2, api 6. My own table of 50 cases: 0 wrong now, 10 wrong on the old server files.

## Done when

- The report is pushed: yes, with this file.
- No test runs any more: yes. The local database and its container service are stopped.

## Known limits

- The live settings, the forms host and the mail box were not looked at. The report lists what the owner must look up.
- No running phone app. Its side was read in code.
- The table of 50 cases was a test file outside the repository's branch. It is not kept.

## What is left

- The one line on `/takedown`. The owner has the detail in the closing message.
- The ready rows at the end of the report.

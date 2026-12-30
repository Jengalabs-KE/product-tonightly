# pxwalk14-rev: check of pxwalk14, round 1 of 2

Status: finished

Branch: the one assigned to this session.
Model and effort: the model the brief set (not named, as the repository is public). Effort: high.

## Result

May it land: no. Blockers 0, majors 2, minors 9. The report is `.review/pxwalk14-r1.md`.

1. Sign-in: after one wrong code, "Use another email" and "Send again" do not work until a reload.
2. Categories: the second of two people is not told. The message is gone in under a tenth of a second.

Both have a small fix, tried in a browser. The fixes are not committed: this check only reports.

## What changed

Only `.review/pxwalk14-r1.md` and this file. No code.

## Tests run (local, made-up data)

```
API staff tests, fresh database        Test Files  6 passed (6)    Tests  139 passed (139)
API, near the staff actions            Test Files  6 passed (6)    Tests  85 passed (85)
Console, unit and database             Test Files  43 passed (43)  Tests  635 passed (635)
Venue claims                           Test Files  2 passed (2)    Tests  58 passed (58)
Collections                            Test Files  7 passed (7)    Tests  100 passed (100)
Browser specs, main                    20 passed (2.0m)
Browser specs, claims                  4 passed (9.9s)
Browser specs, collections             5 passed (22.0s)
Production build                       exit 0
Types and lint, console                exit 0, exit 0
New tests without the change           Test Files  4 failed (4)    Tests  46 failed | 15 passed (61)
```

The main browser specs were started twice: the first start found no browser and ran nothing. My own small browser checks came on top and are not committed.

## Done when

- The report is pushed: yes.
- No test runs any more: yes. The local console, database and container service started here are stopped.

## Known limits

- The console with the API switched on, a production build in a browser, the light theme and a real second step were not checked.
- The hand-over of pxwalk14 does not name its 8 API files, so my choice of API tests may differ.

## What is left

- A fix round for the two majors, each with a test, then round 2 on those two.
- The nine rows for `docs/OPEN-ITEMS.md` are ready in the report. I did not add them.

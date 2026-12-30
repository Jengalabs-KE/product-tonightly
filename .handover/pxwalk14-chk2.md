# pxwalk14-chk2: check round 2 of 2, the staff console and its sign-in page

Status: finished

Branch: the one assigned to this session. Its name does not follow the repository's branch-name rule; it was used as assigned.
Reviewed: `claude/pxwalk14-fix1-gzjdvj` at fd7fbfad2, against 2c7ea4757 and main 62f5eddc1.
Model: the one the brief set (not named, as the repository is public). Effort: high, as the brief set.

## Result

May it land: **no**, not until one major is mended. The report is `.review/pxwalk14-r2.md`.

- Both majors of round 1 are closed, tried by their own steps in a browser on the new and the old code.
- New major: a place with a short, common name may no longer be found by its whole name, in three searches. Main finds it. The fix is one condition in five queries and a test. It was tried in a copy and works.
- 4 minors. One is a privacy point on the sign-in page, on main too; its detail went to the owner in the closing message.
- No right was given or taken away.

## What changed

Only the report and this file. No product code. The fixes tried were in copies that are gone.

## Tests run (local stack, made-up data)

```
Console, unit                    Tests  368 passed (368)
Console, database                Tests  287 passed (287)
Venue claims                     Tests  58 passed (58)
Collections, unit and database   Tests  47 passed (47), 53 passed (53)
Browser specs, main              1 failed, 2 did not run, 19 passed; then the failed one 3 of 3, the other two 2 passed
Browser specs, claims            4 passed
Browser specs, collections       5 passed
Types, lint, production build    exit 0, exit 0, exit 0
New tests on the old code        20 of 20 fail (19 unit, 1 database)
```

The browser test that failed is wrong in itself (minor 4 in the report): it can not pass when the first item's name ends in "e".

## Done when

- The report is pushed: yes, with this commit.
- No test runs any more: yes. The console, the database stack, the second sign-in service and the container service started here are stopped, and the working copies are removed.

## Known limits

- How many real names set off the major was not counted. It was shown with 55 made-up names.
- The live sign-in service, the second step with an authenticator app, and the console with the API switched on were not tried.

## What is left

- Mend the major, with its test. Then it may land.
- The ready rows for `docs/OPEN-ITEMS.md` are at the end of the report. They were not added, as this session only reports.

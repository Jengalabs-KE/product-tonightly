# pxwalk14-chk3: short check of the one more repair of the staff console

Status: finished

Branch: the one assigned to this session. Its name does not follow the repository's branch-name rule; it was used as assigned.
Model: the one the brief set (not named, as the repository is public). Effort: high was asked for; the session can not read its own setting.

## What changed

Only `.review/pxwalk14-r3.md` and this file. No code.

Result: 0 blockers, 1 major (main too, not opened by the repair), 3 minors. May it land: yes.

- The major of round 2 is closed in the five searches it was found in, and minors 1 and 4 are closed.
- The major left is in the pickers of Editorial and Collections. The code there is the same as on main.

## Tests run (local stack, made-up data)

```
Console, unit                         Test Files  32 passed (32)   Tests  371 passed (371)
Console, database                     Test Files  14 passed (14)   Tests  346 passed (346)
New tests on the old code, database   Tests  59 failed | 17 passed (76)
New tests on the old code, unit       Tests  6 failed | 365 passed (371)
Browser specs 1, 4 and 5              20 passed (1.6m)
Browser, own steps                    4 passed (33.8s), 1 passed (7.5s)
Types, lint                           exit 0, exit 0
```

Own checks: 184 names in every search, 886 typed forms, speed on 25,888 places. The scripts are not committed.

## Done when

- The report is pushed: yes, with this commit.
- No test runs any more: yes. The console, the database stack and the container service started here are stopped.

## Known limits

- Not run: browser specs 2 and 3, those of claims and collections, their unit and database tests, a production build.
- The email limit and the outage were played by a small stand-in.
- How many real names set off the major left was not counted.

## What is left

- The rows at the end of the report go into `docs/OPEN-ITEMS.md`; the first takes the place of the branch's own row on the pickers.
- A small repair of the three pickers.

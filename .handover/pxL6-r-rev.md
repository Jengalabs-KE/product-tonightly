# pxL6-r-rev: independent check of pxL6-r, round 1 of 2

Status: finished
Ran as: opus, effort high
Reviewed commit: 717fe56ec

## Result

The report is `.review/pxL6-r-r1.md`. **May it land: no**, until three small fixes are in (findings 1, 2 and 3). Finding 4 should go with them.

Blockers 0, majors 5, minors 8. Two of the majors are on main too, and one of those is already an open item for the next release.

## What changed

Only two files, both on this branch: the report and this hand-over. No program, test or database step was changed.

## Tests

On 717fe56ec, in local throwaway databases with made-up data:

```
API, part 1                 Tests  980 passed (980)
API, part 2                 Tests  952 passed | 9 expected fail (961)
API, part 3                 Tests  1 failed | 883 passed (884)
  parties.test.ts alone     Tests  34 passed (34)
API, Ask                    Tests  213 passed (213)
Ingest                      1276 passed in 23.80s
Discovery                   2883 passed, 1 skipped, 0 failed (counted from the dots)
Venue pages                 198 passed, 0 failed (counted from the dots)
SQL, supabase/tests         88 files, 6362 ok, 0 not ok
SQL, packages/ranking       total 299 checks, 0 failed, 0 files with problems
Admin                       382, 46 and 47 passed; with the database 349 passed
Web, two files              Tests  56 passed (56)
Phone, one file             Tests  42 passed (42)
```

The one failed test passed alone on a fresh database. I did not find out why it failed in the full run.

My first API run gave many false failures. Its three parts shared one made-up counter file. I stopped it, gave each part its own folder and database, and ran it again. The counts above are from the second run.

## Done when

- The report is pushed: yes, `.review/pxL6-r-r1.md`, in the same commit as this file.
- No test runs any more: yes, looked at after the last run.

## Known limits

- Not run: the whole website and phone suites, the first screen check, admin in a browser, some API parts with their own set-up, `services/agents`, Tilly with a real model, real place data.
- 37 of the 105 reading paths never gave a good answer in the sweep. I tried two of them apart (the link-out and the venue's form); the others are not proved.
- The list of 200 names is made up and has no kinds from a source. The real numbers will differ.
- The times for 70,000 places were taken with other tests running beside them.
- `turbo` does not start on this machine, so I built each package with `pnpm`.

## What is left

- The builder: findings 1 to 4, each with a test.
- Round 2: those fixes, their tests, and the loads again.
- The owner: should an event's ticket link follow the same rule as a place's web address (finding 9)?

# stack-1224d-test

Status: finished

Model and effort: sonnet, medium (as set in the brief).

## What changed

Report only. Added `.review/stack-1224d.md` and this file. No code, workflow file or setting changed.

## Result

`7debf0ce3f` is **RED**. `81f9c1eee` (nightfacts: into stack d) breaks it: the web night page no longer shows the venue's "can't be booked" note.

## Tests run

All on `7debf0ce3f`, in parallel parts with their own databases where the tooling allows. The API, admin, contracts, agents, notify, whatsapp, ranking, web and phone runs were whole package runs, which is wider than the changed files alone.

- `Tasks: 24 successful, 24 total` (type check and lint)
- pgTAP `Files=73, Tests=5807`, `Result: PASS`
- admin db `Tests 250 passed (250)`; admin unit `Tests 200 passed (200)`
- api `Tests 2191 passed | 10 expected fail (2201)`; module runs 88, 125, 31, 143, 39, 20, 20, 6 passed
- agents `2685 passed`; notify `278 passed` and database `116 passed`; whatsapp `870 passed`
- contracts `362 passed`; ranking unit `353 passed`; phone `2180 passed | 2 skipped`
- web `Tests 1 failed | 2597 passed (2598)`; first screen `Budget kept.`
- ranking database `3 passed | 135 skipped` as is; `138 passed` with one trigger off

## Done when, line by line

- Test files added or changed and their neighbours: done.
- Database tests including admin `test:db` and pgTAP: done. Warehouse not run.
- New database steps twice in a row: done. The consent step fails on the second run.
- Type checks of touched packages and dependents: done, pass.
- Web and phone tests: done. One web failure.
- Tests of each service touched (agents, notify, whatsapp): done, pass.
- Web first-screen check: done, pass. Plan page 297.2 of 300.0 KB.
- Failures checked on `43482c62a0` and plain main: done.
- `.review/stack-1224d.md` written: done.

## Known limits

- Warehouse tests not run (image build failed here).
- The ranking database pass needed a trigger switched off in a throwaway database.
- The assigned branch name does not follow the `cloud/tonightly-` naming rule in the repository's rules file. I pushed to the assigned branch, as the brief says.

## What is left

Fix the night page note and its test. Decide on the consent step. Separately, on main: ranking fixture loader, two ranking rights checks, admin un-apply script.

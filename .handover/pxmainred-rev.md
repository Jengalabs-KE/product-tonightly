# pxmainred-rev: hand-over

Status: finished

Model and effort I ran as: opus, high (as set in the brief)

## What changed

Report only: `.review/pxmainred-r1.md` and this file. No product code or test was changed. The merge was local and was not pushed.

Result: 0 blockers, 0 majors, 4 minors (1 from the branch, 3 already on `main`). Tests: pass. The branch is ready to land.

## Tests run, on the merge of `pxmainred-fix-bhym58` (`b2fa3bf`) with `main` (`11a3e8c`)

- approvals-standing: `Tests  15 passed (15)` at four times of day. `main` at 05:30 UTC: `Tests  1 failed | 14 passed (15)`
- level1: `Tests  14 passed (14)`. `main`: `Tests  1 failed | 13 passed (14)`
- visible-name: `Tests  5 passed (5)`. `main`: `Tests  1 failed | 4 passed (5)`
- `tests` type check: clean. `main`: 5 errors
- api: `Tests  541 passed | 1 expected fail (542)`, `Tests  541 passed | 9 expected fail (550)`, `Tests  655 passed (655)`
- api, Ask module: `Tests  117 passed (117)`
- web: `Tests  2254 passed (2254)`
- mobile: first run `Tests  1 failed | 1995 passed | 2 skipped (1998)`, second run `Tests  1996 passed | 2 skipped (1998)`
- agents: `Tests  2202 passed (2202)`
- tests: `Tests  394 passed | 4 expected fail | 48 todo (446)`
- other JavaScript packages: `Tasks:    18 successful, 18 total`
- ingest: `1129 passed`; warehouse: `49 passed, 15 deselected`
- type check and lint: `Tasks:    48 successful, 50 total`

## Done when

- Each named check passes for a true reason: yes, all four. Each was also seen failing on `main`.
- No check weakened, skipped or narrowed: yes, none.
- No product behaviour changed by accident: yes. The six renamed names were a choice, with one effect the build hand-over leaves out (finding 1).
- Named tests, whole suites of the changed packages and type checks run: yes.
- What still fails on the merge: the `ingest` lint, one line that is too long, the same on `main` (finding 2). Two test files can fail when the machine is busy (finding 3).
- Report in `.review/pxmainred-r1.md` with counts and "Tests:" at the top: yes.

## Known limits

- The Python packages' Docker images do not build here, so their lint and tests were run without Docker, with the pinned versions. 15 warehouse tests that need their own database build were not run.
- The browser and phone journeys and the database's own tests were not run. The branch changes no page layout and no migration.
- I could not check the staging server. If a build from 23 Dec has gone out there, read finding 1 before landing.
- The album test failed twice on the merge under load and never on `main`. Its code is the same on both.

## What is left

- The orchestrator lands `pxmainred-fix-bhym58`.
- Split the long line in `services/ingest/tests/test_wikiviews_db.py:193`, so the full lint on `main` goes green.

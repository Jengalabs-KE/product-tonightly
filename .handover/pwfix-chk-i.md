# pwfix-chk-i

Status: finished

Model and effort: the model the brief set, high effort. The model is not named here, because the brief and decision 146 say not to name any AI tool.
Report: `.review/pwfix-chk-i.md`

**Result: 0 blockers, 0 majors, 11 minors. Tests: pass.** All five fixes close their majors.

## What changed

- Merged onto `origin/oracle/stack-1224d-land` (`232fbb6a3`), in this order: askhalal, guestbill, guestpages, planstates, resend. The merge is `e56ddcc45`.
- Clashes: none. `packages/contracts/src/plans.ts` was changed by planstates and resend in different places; both changes are there.
- Added this file and the report. No product code was changed.

## For landing

- Release order: database step, then API, then web and phone.
- `.handover/pwfix-guestpages.md` line 5 names the AI model. The branch names, this one too, name the vendor. Both break decision 146.

## Tests run

- API: `Tests 309 passed (309)`, `Tests 283 passed (283)`, Ask `Tests 128 passed (128)`
- Database: `Files=73, Tests=5807`, `Result: PASS`
- Notices: `Tests 279 passed (279)`, with a database `Tests 116 passed (116)`
- Agents: `Tests 166 passed (166)`, `Tests 527 passed (527)` (some files are in both)
- Contracts: `Tests 362 passed (362)`
- Web: `Tests 1111 passed (1111)`, `Tests 218 passed (218)`
- Phone: `Tests 597 passed (597)`
- Type checks and lint of the changed files: clean
- First screens: `62 measured, 0 over 300.0 KB`, biggest 297.5 KB

## Done when

| Line | Result |
| --- | --- |
| All five merged with the land branch and pushed to this branch | Done |
| Each clash said | Done: there were none |
| Each fix closes its majors | Done: yes for all five; the new tests fail on the old source |
| Nothing broken | Done: no failure in the tests run |
| Database steps twice | Done |
| Tests of changed files and neighbours, database tests, type checks, first screens | Done |
| Report with counts for each fix and "Tests: pass/fail" | Done |

## Known limits

- The full suites and browser end-to-end tests were not run, as the brief asks. Nothing was walked by hand.

## What is left

- The 11 minors, if wanted. None holds up landing.

## Founder said

Nothing typed in this session.

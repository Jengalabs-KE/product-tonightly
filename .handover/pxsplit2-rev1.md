# pxsplit2-rev1: first check of the bill split notices

Status: finished
Model: opus, effort: high
Checked: `origin/oracle/pxsplit2` at `acee9e1e7`, merged in a scratch copy with `origin/main` at `dfcf13d55` (not pushed).

## Result

Fix needed: 0 blockers, 2 majors, 2 minors, 1 low. The full report is `.review/pxsplit2-rev1.md`.

1. Major: on an "I decide" plan where the organiser keeps their name off the link, a guest is told the plan has no organiser. It has one, and that organiser can start the new bill.
2. Major: one of the branch's own tests fails once main is merged in, because main now keeps a deleted person's part of the bill. One line in the test. Tried, and it passes.
3. Minor: one badly timed clash can now stop every deletion of that night, not only one. The next night repairs it.
4. Minor: with a head count set by hand, the notice does not change when people are added to the split.
5. Low: one merge conflict with main in `squareup/routes.ts`. Keep main's two lines.

## What changed

Two files: the report and this hand-over. No code.

## Tests run, on the merge

- API: `pxbill-square-up` `Tests  1 failed | 7 passed (8)`; three neighbours `Tests  44 passed (44)`; four more `Tests  117 passed (117)`
- Web: `Test Files  65 passed (65)` `Tests  1194 passed (1194)`
- Phone: `Test Files  9 passed (9)` `Tests  224 passed (224)`
- Contracts: `Test Files  26 passed (26)` `Tests  359 passed (359)`
- Database, six files: `Files=6, Tests=2111` `Result: PASS`
- Type check of contracts, api, web and mobile, and lint of the changed folders: exit 0

## Done when

- Each "Done when" line of the build brief checked against the code: yes, in the report's table.
- Main merged in a scratch copy and the merged result tested: yes. The one failing test is new in the branch, so plain main does not have it. Run on main's code it fails too.
- Public repository checked for keys, real people and a test site address: yes, none.
- Report written with a verdict: yes.

## Known limits

- The full suites, the web build, a real browser and a real phone were not run.
- The clash in finding 3 was made with plain database locks, not with the reminder job itself.
- The calculator half of finding 4 was read, not run.

## What is left

A fix of findings 1 and 2, with 3 to 5 in the same go if wanted, then a second check. The migration number is still to be given at landing.

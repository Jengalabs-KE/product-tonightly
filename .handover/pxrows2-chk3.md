# pxrows2-chk3

Status: finished

Model and effort: as set in the brief (effort: high). Not named here, as the repository is public and names no AI tool.
Kind: review, round 3 of 3. Report: `.review/pxrows2-r3.md`.

## Result

Reviewed: 9b1976a9e against 9b1aa537b. Blockers 0, majors 0, minors 7. **May it land: yes.**
One minor is new in this work (finding 1). Main has the other six too.

## What changed

Only two files: the report and this hand-over. No code. The throwaway tests and trial fixes were in private copies, which are removed.

## Tests run

The whole phone app once, nothing beside it, on 9b1976a9e (main is still 37d60549e, so this is the join):

    Test Files  190 passed (190)
         Tests  2991 passed | 2 skipped (2993)

Then side by side on a clean copy:

    services/agents, the two cost-map test files   Test Files  2 passed (2)     Tests  61 passed (61)
    apps/mobile types (both tsconfigs)             exit 0
    apps/mobile lint (eslint .)                    exit 0

Trial merge with 4335797bb (private, not pushed):

    apps/mobile, the test files of both pieces     Test Files  20 passed (20)   Tests  409 passed (409)
    apps/web, the test files of the other piece    Test Files  7 passed (7)     Tests  179 passed (179)
    apps/mobile types (both tsconfigs)             exit 0

My own cases:

    the orders of "Allow" and a withdrawal         Tests  25 passed (25)
    single cases and the session                   Tests  2 failed | 23 passed (25)   (findings 3 and 4)
    with the trial fixes, and all of features/ask  Test Files  25 passed (25)   Tests  522 passed (522)

Twelve changes taken out, each alone: every one turned its tests red.

## Done when

- The report is pushed: yes, with this commit.
- No test runs any more: yes.
- Point 1, every order on two pages and in Permissions: yes, 364 runs and six single cases.
- Point 2, one case of my own for each: yes.
- Point 3, the write in between with a sign-out, another sign-in and the under-18 switch: yes.
- Point 4, the three rows judged: yes, all three stay rows.
- Point 5, older tests, and at least eight new ones red without their change: yes, twelve changes.
- Point 6, whole phone app, cost map, types, lint, trial merge: yes.

## Known limits

- Nothing was looked at on a phone, a simulator or a browser.
- The two API test files of the other piece were not run on the trial merge: they need a database. This piece changes nothing there.
- The whole phone app was not run on the trial merge.
- The assigned branch's name does not follow the naming rule in the repository's rules file. It was used as assigned.
- `STATUS.md` was not touched: the orchestrator lands the work.

## What is left

- Landing, by the orchestrator. The rows for `docs/OPEN-ITEMS.md` are ready at the end of the report.
- Findings 1, 2, 3, 4 and 6 as one small piece: a few lines each, all tried.

# stack-1224a-test

Status: finished

Ran as: sonnet, effort medium (as the brief set).

## What changed
Only two files: this hand-over and `.review/stack-1224a.md`. No code, workflow or setting changed.

## Result
**RED.** 9f6e3dfc7f (pt5) puts the web `/me` first screen at 300.1 KB against a 300.0 KB budget. It is 299.9 KB on plain main and on the commit before pt5.
Every other failure also happens on plain main ce15cfbc15. Details and errors are in `.review/stack-1224a.md`.

## Tests run (count lines)
The brief asked for the wide set, so it was run; all count lines are in the report.
- API main run: Test Files 1 failed | 150 passed (151); Tests 1 failed | 1967 passed | 10 expected fail (1978)
- API module suites: all passed
- pgTAP: Files=73, Tests=5798, PASS
- Type checks: 21 packages, 21 passed
- Web: Tests 2566 passed (2566). Phone: 1 failed | 2159 passed | 2 skipped (2162). Contracts: 359 passed (359)
- Journey: 18 passed
- First-screen: 63 measured, 1 over

## Done when, line by line
- Commit 9f6e3dfc7f checked out exactly: done.
- Parallel parts, each with its own database: done.
- Every test file added or changed by the diff, and neighbours: done (run as whole packages and services).
- All API tests including each module with its own settings: done.
- Database tests: run. Ranking and warehouse tests that need loaded data could not load it, on this commit and on main.
- Type checks for every package: done.
- Web, phone and contracts tests: done.
- Tests of each service the diff touches: done.
- Web first-screen check: done, RED.
- The two known failures named apart and checked on plain main: done, both fail there too.
- Report with commit, count lines, every failure, Passed / Failed / Not run / Verdict, and the breaking commit: done.

## Known limits
- Ranking database tests (135 skipped) and warehouse data tests prove nothing until the made-up data loads again. This is broken on main.
- The warehouse container image was built by hand outside the repository.
- Branch: this session was assigned a branch whose name does not follow CLAUDE.md's branch naming rule (decision 146). It was pushed there as assigned. Rename it, or take only these two files, when landing.

## What is left
- Take at least 0.1 KB off `/me` (or drop pt5), then run the first-screen check again.
- Separate from this stack: fix the other failures that are on main (report, items 2 to 11).

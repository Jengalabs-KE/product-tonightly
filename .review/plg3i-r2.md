# Review: plg3i, round 2 (draft, tests not yet run)

Reviewer: a fresh session (Opus 5.5, effort high) that did not write this code and did not do round 1.
Reviewed: `git diff 29d4ccf..70a755a` on `oracle/plg3i` (the fix for round 1), `.review/plg3i-r1.md`, `.handover/plg3i-fix1.md`.

Round: 2
Findings: (in progress)
Blockers: 0
Majors: 1 (round 1 major 1, still open)

1. [major] .handover/plg3i-fix1.md:13-21 Round 1 major 1 is still open: none of the database test files this part adds or changes has run (the fix's own new guard cases in `apps/api/test/guests/guest-routes.test.ts` included). Fix: run the listed files on jenga-cloud and paste the output in a hand-over.

Round 1 major 2: fixed (details to follow).

Tests: (running)
Verdict: fix needed

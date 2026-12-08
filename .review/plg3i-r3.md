# Review: plg3i, round 3 (final branch)

Reviewer: a fresh session (Opus 5.5, effort high). It did not write this code and did none of the earlier reviews or checks.
Reviewed: `origin/oracle/plg3i` at 8a563968, against `origin/main` at 5da80a5e (merge base 69504b0e).
Status of this file: first draft, written before the test runs. Tests still running.

Round: 3
Findings: 1
Blockers: 0
Majors: 0
1. [minor] packages/contracts/test/guests.test.ts:27 The branch does not land on `main` without a conflict. `git merge-tree --write-tree origin/main origin/oracle/plg3i` stops with "CONFLICT (content): Merge conflict in packages/contracts/test/guests.test.ts". Both sides changed the same test from seven to eight routes since the merge base: `main` (fix-up 405c6e9c) titles it "(plg3i adds We're here)"; the branch (part fixm) drops that and adds `expect(names).toContain("hereGuestPlan")`. The behaviour is the same; the branch's version checks a little more. Suggested fix: at landing, take the branch's side of this hunk (or merge `main` into `oracle/plg3i` first and keep the branch's lines).
Tests: fail
Verdict: minors only

(Tests: not yet run; updated below once they have.)

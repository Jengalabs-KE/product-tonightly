Round: 3
Findings: 1
Blockers: 0
Majors: 0
1. [minor] packages/ranking/sql-tests/b25_001_rights_test.sql:5,14 (draft, probes still running) Two of 14 checks fail on the branch and on main: `ranking.refresh_activities` and `private.activity_has_source` (pex_01) are not in the lists. Fix: add both names to the two lists.
Tests: fail
Verdict: minors only

Draft: probes of the round 1 and 2 majors are running. This file is replaced when they finish.

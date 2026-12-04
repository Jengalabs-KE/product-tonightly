# Hand-over: plsdemo rev1 (round 1, build and fix1 together), Mac seat

Status: finished
Model and effort: opus, high
Branch: oracle/plsdemo-rev1-mac. This branch already held a first round-1 report on the build alone (17f69e09, at c5a6adc0); this commit replaces it with the review of 323439c1. No `claude/plsdemo-rev1-*` branch exists.

Report: .review/plsdemo-r1.md. Round 1, 5 findings: 0 blockers, 1 major (migration version 20261207130000 is also pbp32's), 2 minors, 2 lows. Tests: pass (guard 9/9). DB and SQL tests are pending (server DB). Verdict: fix needed.
The first report's major (production seed) is fixed by fix1.

Incident: a first test run without TEST_DB_REUSE=1 dropped and half-rebuilt `tonightly_api_test` in the local supabase_db_tonightly container. The Plansy seats were told to rebuild it.

Files changed on this branch: .review/plsdemo-r1.md, .handover/plsdemo-rev1.md only.

## Founder said
nothing

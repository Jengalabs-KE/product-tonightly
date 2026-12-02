# Hand-over: p1wire rev1 (review round 1)

Status: finished
Model and effort I ran as: opus, high
Branch: claude/p1wire-rev1-a1-yeaevv

What I did: I reviewed `oracle/p1wire` against `main` at b4e373b (B42 steps 1 and 2: the route table and every listed route). The report is in `.review/p1wire-r1.md`.

Result: 9 findings: 0 blockers, 3 majors, 4 minors, 2 lows. Verdict: fix needed.
- Major: the notify drain is not in any build or documented deploy entry, so notifications stay queued.
- Major: the upload route (`POST /uploads`) does not match the phone's `POST /me/uploads`.
- Major: the buckets are private and nothing signs a read link, so no uploaded photo can be shown.

Tests (cloud container, local Supabase stack): @tonightly/api typecheck, lint and tests pass (17 files, 189 tests). Contracts and Takes suites pass. The Ask module suite has 1 failure that is there with the base app.ts too, so it was not caused by this change. I made 26 attack probes; the 4 that got through are minors 4 to 7.

Limits: I could not read the part brief, because it lives in the orchestrator's repo. Nothing ran on the Oracle server.

Changes made: none to the code. I added only this file and the report.

## Founder said

nothing

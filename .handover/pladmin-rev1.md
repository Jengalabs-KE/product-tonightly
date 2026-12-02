# Hand-over: pladmin rev1 (review round 1)

Status: finished
Model: opus (claude-opus-5-5), effort: high
Branch: claude/pladmin-rev1-a1-v8vyut
Reviewed: origin/oracle/pladmin at 25bffdf against main at 3b27c1240

Result: fix needed. 7 findings: 0 blockers, 2 majors, 5 minors. Report: `.review/pladmin-r1.md`.

Majors:
1. The queue keyboard e2e and the new collections browser spec were never run, so one "Done when" line is unmet. Run both on jenga-cloud and paste the output.
2. A venue that opted out (messaging opt-out or discovery opt-out) can be added and published. collections.toml says it is never featured. Fix it in `admin_collection_problems` and add tests.

Tests I ran: typecheck, lint, build, console unit (21) and database (99) tests, collections unit (33) and database (40) tests. All pass on a local Postgres 16 stand-in that I built in this container. I could not run the Playwright suites here (no Docker, no local Supabase).

Nothing in the code was changed. My probe test was deleted, not committed. The local Postgres I started on port 54422 is stopped.

## Founder said

(nothing)

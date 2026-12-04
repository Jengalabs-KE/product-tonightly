# plg3cm rev1 hand-over

Status: finished
Model: opus, effort: high
Part: plg3cm, review round 1, attempt 1

## Result

Report: `.review/plg3cm-r1.md`. Reviewed `origin/oracle/plg3cm` at `18383b0b` (forked from `main` at `801de84d`; a dry merge with today's `main` `db796e5` is clean).

7 findings: 0 blockers, 2 majors, 3 minors, 2 lows. Verdict: fix needed.

- Major 1: a person who joined a Crew by link can never use "Same as last time" on a Crew Plan (`keptCrew` forces the Crew back in, and `createLoopPlan` then refuses with 403).
- Major 2: when the owner leaves, the first link joiner can become owner, and that gets round the D1 rule.

## What ran

- Install, build of `huddle-engine` and `geo`, then typecheck of `@tonightly/contracts` and `@tonightly/api`, and lint of both: all pass.
- Migration stamp check on the dry-merge tree: no shared stamp, and both crew link migrations sort last.
- Not run (no Docker, no pgTAP): `apps/api/test/contract/crews-link.test.ts`, `supabase/tests/001_coverage_test.sql`, `crewlink_01_test.sql`, `crewlink_02_test.sql`. None of these is counted as passed.

Only `.review/plg3cm-r1.md` and this file were written. Nothing was fixed (report only).

## Founder said

(nothing said in this session)

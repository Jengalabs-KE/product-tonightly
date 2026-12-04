# Hand-over: pbp62 rev1 (review round 1)

Status: finished
Model: opus (claude-opus-5-5), effort: high
Branch: claude/pbp62-rev1-a1-vi9q8k (from oracle/pbp62 at 91679f16)
Started: 4 Dec 2026, 16:04 UTC

What I did: reviewed `git diff fb84ca2a 91679f16` (8 files) and the build hand-over against the plan row and spec 20. I wrote the report and fixed nothing.

Report: `.review/pbp62-r1.md`. It has 9 findings: no blockers, 2 majors, 5 minors and 2 lows. Tests: pass. Verdict: fix needed.

The two majors:
1. A pitch added after the plan is made (`addLoopPitch` in `apps/api/src/modules/pitches/routes.ts`) can still be an ended or cancelled event, or a closed place. So "an ended card cannot be pitched" holds only when the plan is made. That file is outside this part, so the fix needs its own row (or a widened file list for the fix round).
2. A card's `reason` is free text from the caller, kept and shown to every member of the plan. Spec 20 says personal reasons never appear on a Plan. Take a reason code and word it on the server, or drop the line.

Done when (the plan row):
- Five fields and 3 pitches with sources: not checked. The code reads right, but the database test that covers it has not been run.
- An ended card cannot be pitched: met when the plan is made; not met for a pitch added later (major 1).
- Older plan tests pass: the contract and pure tests pass; the older database tests were not run.

Tests run: the contracts test and typecheck, and the three API test files (40 tests). All pass. The API files need `TEST_DB_REUSE=1`, and the geo and huddle-engine packages built first, in a fresh container. Not run: the database tests (`apps/api/test/contract/plans-from-request.test.ts` and the older plan tests). They wait for the server's database gate.

Next: a fix round for majors 1 and 2 (and minors 3, 4 and 7 if cheap), then run the database tests on the server.

## Founder said

(nothing in this session)

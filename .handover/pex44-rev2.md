# pex44 review, round 2: hand-over

Status: finished
Model: opus, effort high

## Result

Report: `.review/pex44-r2.md`. Verdict: fix needed. Findings: 4 (0 blockers, 1 major, 3 minors).

- Round 1's blocker and three majors: R1-1, R1-2 and R1-4 are fixed. R1-3 is fixed for the measured case, but the fix opened a new gap (finding 1, major): with kids or outdoors set, the asked-for words are dropped from the search. A word plus kids found 0 of 3 matching places, and a word plus outdoors found 2 of 3, where the word alone finds 3 of 3.
- Two of the fix's own find-things tests fail every night between 00:00 and 05:00 Nairobi time, because the test helper picks the day by the calendar, not by the city day that starts at 05:00 (finding 2). The seam is right: the same cases pass when seeded on the city's own tomorrow.

## What ran

- Fresh `pnpm install`. Built `@tonightly/huddle-engine` and `@tonightly/geo` so the API typecheck could run.
- explore-rules.test.ts: 31 of 31 passed. Agents and API typecheck: pass.
- Ask database tests on my own throwaway database `tonightly_pex44r2` (built by `apps/api/scripts/test-db.sh` on the shared Supabase container, never the shared `postgres` database). find-things alone: 11 passed, 2 failed. All four Ask files: 59 passed, 2 failed (the same two).
- A scratch probe outside the repo for findings 1 and 2 and for re-running round 1's attacks.
- All heavy commands went through the heavy-test gate. Nothing pushed, as the brief says. No file changed outside the two in my list.

The database `tonightly_pex44r2` is left on the shared container. It is a test copy with made-up rows only. Drop it when convenient.

## Founder said

(nothing)

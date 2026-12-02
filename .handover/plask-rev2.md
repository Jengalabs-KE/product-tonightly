# Hand-over: plask rev2 (review round 2)

Status: finished
Model and effort: opus (Opus 5.5), high
Branch: claude/plask-rev2-a1-8x6vlp (report only, no code changed)

## What I did
- Read the round 1 report (.review/plask-r1.md), the three part hand-overs, and the fix diff (7042857..5914775 on oracle/plask).
- Checked each round 1 blocker and major for a fix and a test. Then probed the changed rules with extra Asks to find anything the fix broke. The probe was a throwaway test file, deleted afterwards and never committed.
- Wrote .review/plask-r2.md. Verdict: fix needed. 0 blockers, 3 majors, 3 minors, 1 low.

## Round 1 findings, checked
| Round 1 | Now |
|---|---|
| 1 major: stream.ts not wired | NOT fixed (left out by the builder: not on its file list). Still a major (r2 #1). |
| 2 major: live finds dropped | Fixed. `cardPasses` keeps live cards on the model route only. Tests in agents and api. |
| 3 major: "out of town" = CBD | Partly fixed. "outside of town" and "nje ya town" still give CBD cards (r2 #3). |
| 4 major: database suite not run | NOT fixed: no Docker in either cloud session (r2 #2). |
| 5 minor: going-out words | Fixed with a test. The new "night" word causes r2 #4. |
| 6 minor: area alone beats refusal | Fixed with a test. |
| 7 minor: level 2 on the rules route | Fixed with tests (router skips level 2 when `rulesOnly`). |
| 8 minor: intro count | Fixed with a test. The same gap is left for the closest line (r2 #6). |

## Tests I ran (cloud, on the branch as merged at 5914775)
- `pnpm --filter @tonightly/agents test`: `Test Files 16 passed (16)`, `Tests 396 passed (396)`
- agents `tsc --noEmit`: no errors. agents `eslint .`: no output.
- API level 1 tests (vitest on `src/modules/ask/test/level1*.test.ts` without the database set-up): `Tests 12 passed (12)`
- NOT run: the Ask database suite (31 tests) and the API database suite. There is no Docker or Supabase container here, and `test-db.sh` needs one. The full suite must be run on jenga-cloud (r2 #2).
- Done-when lines: the rooftop Ask, the hub id and checked date, nothing-yet with the closest, the refusal, the cap with a set clock and the 27-of-30 table each have a passing test at the finder and `askLevel1` level. None of them goes through the real `POST /ask` route (r2 #1).

## What happens next (decision 144)
This was a normal build's round 2, the last allowed round. Each major left (r2 #1, #2, #3) gets one fix and one targeted check (.review/plask-c1.md). Minors #4 to #6 and low #7 go to OPEN-ITEMS.md.

## Founder said

(nothing)

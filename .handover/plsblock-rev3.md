# plsblock rev3 hand-over (review round 1)

Status: finished

Model: opus. Effort: high.

Branch: claude/plsblock-rev3-a1-m6i0iu, based on origin/oracle/plsblock (126db3e2). Main at review time: 78d1ac25.

## What I did

Reviewed oracle/plsblock against main, as a fresh reviewer. Report only; nothing fixed. Report: `.review/plsblock-r1.md` (Round: 1).

15 findings: 1 blocker, 1 major, 10 minors, 3 lows. Tests: fail. Verdict: fix needed.

- Blocker: after the merge, `20261205150000_plsblock_02_plan_messages.sql` has the same version as main's `20261205150000_g2_04_review_fixes.sql`. The Supabase migration log keys on the version, so `db reset`, `supabase start` and `db push` stop with a duplicate-key error. Fix: rename both plsblock migrations after main's newest version.
- Major (old major 1, still open): the builder never ran the database tests. I ran them on a local stand-in and they fail as written: 4 of 20 API tests and 3 of 10 pgTAP checks. Every failure is a test bug (camelCase columns, a generated column, a first-look time safety reports never get, a fixture message the pgTAP count forgot).
- Old major 2 (block and shared plans and Crews): fixed. The four new API tests pass, and the plan chat policy's behaviour checks pass.
- Old minors: 4 to 10 still hold; old 3 is smaller than reported (400 with a generic message, not 500), now low. New minors: party co-host updates not hidden across a block, removal from booked plans leaves the head count, a blocked pair still see each other's names in a shared plan, the web "Report a problem" still says reports open soon.
- Nilay's choice from fix1 (removal from the blocker's plans and Crews, versus hide only) is repeated in the report, with the open question on booked plans.

## What ran

On a local Postgres 16 with PostGIS, pgvector 0.8 (built from source) and pgTAP, stubbed Supabase schemas and roles. All 50 branch migrations applied, and the merged set of 54. Not the Supabase image, so a pass is strong evidence, not final.

- `apps/api` plsblock + route-table + coverage: 27 passed, 4 failed (plsblock 16 of 20).
- Throwaway corrected copy of the report tests (deleted, never committed): 4 of 5 passed; the fifth only on the first-look expectation.
- pgTAP plsblock_01: 11 of 11. plsblock_02: 7 of 10 (3 test bugs). Same on the merged database.
- `apps/mobile` `src/features/me`: 87 of 87.
- No CI, no full suite. The local Postgres I started is stopped. Two throwaway test files were deleted; the working tree is clean apart from this part's two files.

## Founder said

(nothing typed in this session)

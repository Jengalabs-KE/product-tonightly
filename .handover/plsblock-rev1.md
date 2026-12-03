# plsblock rev1 hand-over

Status: finished
Model: opus. Effort: high.
Branch: claude/plsblock-rev1-a1-4n3t4g, from oracle/plsblock at d159adf7.
Started: 2026-12-03 23:30 UTC.

## What I did

Reviewed round 1 of plsblock (report and block for user content) against main (`git diff 7eff3f8a...d159adf7`) and the builder's hand-over. Report only; nothing fixed.

Report: `.review/plsblock-r1.md`. 10 findings: 0 blockers, 2 majors, 6 minors, 2 lows. Verdict: fix needed.

- Major 1: the API database tests (16) and pgTAP checks (11) that prove the server side were never run, by the builder or here. The migration was never applied.
- Major 2: a block does not reach plans and Crews the pair already share; a blocked person who is already in the blocker's plan keeps reading and posting in its chat. Needs Nilay's call, or a fix on block plus a block rule on plan messages.

## What ran

- Mobile `rules.test.ts` and `screens.test.tsx`: 2 files, 87 tests passed.
- Typecheck of `@tonightly/api` and the mobile app: clean. Api lint: clean.
- Api `route-table` and `coverage` tests (no database): 11 passed.
- Not run: `apps/api/test/contract/plsblock.test.ts` and `supabase/tests/plsblock_01_comment_blocks_test.sql`. This session has the Docker client but no Docker daemon, so no database. They must run on jenga-cloud before merge.

## Founder said

Nothing typed in this session.

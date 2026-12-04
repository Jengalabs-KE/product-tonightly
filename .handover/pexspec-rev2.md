# Hand-over: pexspec rev2 (review round 2)

Status: finished
Model and effort: opus, high
Branch: claude/pexspec-rev2-a1-fch5oh (from oracle/pexspec at cdcbd0e2)

## Result

Report: `.review/pexspec-r2.md`. Round 2, 6 findings: 0 blockers, 1 major, 4 minors, 1 low. Tests: pass. Verdict: fix needed.

The three round 1 majors:
1. Round 1 not earned: fixed (definition of done and pasted output are in `.handover/pexspec-fix2.md`).
2. "One bar, one card": not fixed. The double card is gone for bars with a live `Bars and clubs` thing to do. But line 56 says bar categories "never match the place", and Ask 7 now sends `kinds: [activity]`. Together they drop every bar that is only a place from bar searches, and "rooftop bars tonight" shows only the hand-made rooftop rows (finding 1, major).
3. Tonight order: fixed. Places and things to do are ranked together by the weighted score; no other line or Ask keeps the old order.

## Tests run

Only `unit/explore-spec-bars.test.ts` with vitest (4 passed), `tsc --noEmit` (clean) and eslint on that file (clean), all in `tests/`. Not the full suite. No GitHub Actions.

## What is next

This was the last review round for a normal build. One major is open, so the founder (or the orchestrator) decides whether to run another fix round for finding 1. That fix would also cover findings 2 to 4, and the "One bar, one card" rule should be marked as a proposal for Nilay to confirm.

## Founder said

Nothing.

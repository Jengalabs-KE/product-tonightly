# Review: plplace, targeted check 2 (fix3)

Check: 2
Fixed: 1
Still open: 0
Tests: pending (database runs not done yet; this is the first write, from reading the code)

## The major of round 2: fixed (from reading; tests to follow)

Both callers now search twice and merge by id before the engine scores the places:
`searchOpenFirst` (apps/api/src/modules/ask/suggest.ts:25-29) runs `ranking.search` with `openAt`
(places known to be open at the window's start, however far down they rank) and without it (keeps
unknown hours). Used by "Let Tilly pick" (apps/api/src/modules/plans/tilly-pick.ts:137-142), Tilly
picks for a Plan (suggest.ts:41-46) and the wider search (suggest.ts:59). The widening count runs on
the merged list (suggest.ts:58).

Findings and test results follow in the next write.

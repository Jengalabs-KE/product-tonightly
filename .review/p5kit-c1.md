# p5kit targeted check 1 (after round 3)

Check: 1
Fixed: 1 (draft, probes not yet run)
Still open: 0
Tests: not yet run

Reviewer: fresh session, opus, high. Read only the fix (`git diff 684f142 8e52e2c`), its tests and the two callers.

## Findings

1. [major, round 3] `reactionLine` said "1 person" for every nameless count.
   Fixed (draft, from reading the code). `!first` now has its own branch: 1 gives "1 person …", any other
   positive count gives "<count> people …". Named calls are unchanged. Both `play.ts` copies are byte-identical
   (`cmp` printed nothing). Probe output and test lines follow once run.

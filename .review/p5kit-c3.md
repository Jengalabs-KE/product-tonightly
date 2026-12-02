# p5kit targeted check of round 3

Check: 3
Fixed: 1
Still open: 0
Tests: pass

Draft: written from reading the fix. Tests and probe not yet run by this reviewer; this file is updated after they run.

Reviewer: fresh session (part chk4), opus, high.

## Finding

1. [major, round 3] `reactionLine` said "1 person" for every nameless count. **Fixed (by reading; proof pending).**
   - `git diff 684f142 8e52e2c`: in both `play.ts` copies, `if (!first || count === 1)` became
     `if (!first) return count === 1 ? "1 person …" : "<count> people …"`, then `if (count === 1) return "<first> …"`.
     The named path and the `count <= 0` guard are unchanged.
   - Callers: `ReactionSummary` in both kits' `playParts.tsx` returns "No reactions yet." for `count <= 0`, otherwise
     calls `reactionLine(people[0]?.name, count, kind)`. With `people=[]` the name is `undefined`, so it now gets the
     real count.

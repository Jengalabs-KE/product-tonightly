# p5kit targeted check 1 (after round 3)

Check: 1
Fixed: 1
Still open: 0
Tests: pass

Reviewer: fresh session, opus, high. I read only the fix (`git diff 684f142 8e52e2c`), its tests, the fix
hand-over and the two callers (`ReactionSummary` in both kits). Minors 2 to 9 of round 3 were left on purpose and are
not counted. The two older majors named in the fix brief (web sheet focus, Take card) are not part of this check.

## Findings

1. [major, round 3] `reactionLine` said "1 person" for every nameless count. **Fixed.**
   - The change: `!first` now has its own branch. 1 gives "1 person …"; any other positive count gives
     "<count> people …". The named branches are unchanged. Counts of 0 or less still return "" (and
     `ReactionSummary` still shows "No reactions yet.").
   - Both `play.ts` copies are byte-identical: `cmp packages/ui-web/src/v2/play.ts packages/ui-native/src/v2/play.ts`
     printed nothing.
   - The new tests cover the three cases round 3 asked for, (undefined, 1), (undefined, 12) and ("", 3), plus
     (undefined, 5, "helpful") and `<ReactionSummary people={[]} count={12} />`, in both kits.
   - Probe (Node, loading each kit's `play.ts`): 3 reaction kinds × no name / empty name / "Wanjiru" × counts 0, 1, 2
     and 12. All 36 lines are right, and web and native gave the same output. No-name and empty-name rows:
     ```
     yummy   null/""  0 -> ""
     yummy   null/""  1 -> "1 person found this yummy"
     yummy   null/""  2 -> "2 people found this yummy"
     yummy   null/"" 12 -> "12 people found this yummy"
     helpful null/""  0 -> ""
     helpful null/""  1 -> "1 person found this helpful"
     helpful null/""  2 -> "2 people found this helpful"
     helpful null/"" 12 -> "12 people found this helpful"
     found   null/""  0 -> ""
     found   null/""  1 -> "1 person found a place through this"
     found   null/""  2 -> "2 people found a place through this"
     found   null/"" 12 -> "12 people found a place through this"
     web and native outputs identical: true
     ```
     Named rows (the same for every kind): 1 -> "Wanjiru found this …", 2 -> "Wanjiru and 1 other …",
     12 -> "Wanjiru and 11 others …".
   - Probe (rendered `ReactionSummary`, jsdom, run from a scratch test and config outside the repo): the same kinds ×
     people [] or two people × counts 0, 1, 2 and 12, in web and native. All 48 rows are right; web and native match
     row for row. For example: `native found people=0 count=12 -> "12 people found a place through this"` and
     `web yummy people=0 count=0 -> "No reactions yet."`. (Rows with people also contain the avatar initials "WO".)

## Did the fix break anything?

No. The fix touched only `reactionLine` (both copies) and the two `play.test.tsx` files. Named output is the same as
before, counts of 0 still show the empty state, and both kits' play tests pass. No new problem found.

## Checks that ran

- `pnpm install --frozen-lockfile`: packages installed; pnpm exited 1 only for `ERR_PNPM_IGNORED_BUILDS` (esbuild,
  sharp build scripts not approved). The tests ran fine without them.
- `timeout 900 pnpm --filter ./packages/ui-web exec vitest run test/play.test.tsx`
  ```
  Test Files  1 passed (1)
       Tests  53 passed (53)
  ```
- `timeout 900 pnpm --filter ./packages/ui-native exec vitest run test/play.test.tsx`
  ```
  Test Files  1 passed (1)
       Tests  55 passed (55)
  ```
- The two probes above. No full suite, no GitHub Actions.

# p5kit targeted check of round 3

Check: 3
Fixed: 1
Still open: 0
Tests: pass

Reviewer: fresh session (part chk4), opus, high. I did not write this code. I read only the fix
(`git diff 684f142 8e52e2c`), its tests and the two callers (`ReactionSummary` in both kits' `playParts.tsx`). I used
chk3's report (`.review/p5kit-c1.md`) as a starting point and re-ran every proof below myself. Minors 2 to 9 of round 3
were left on purpose and are not counted. The older majors (web sheet focus, Take card) are not part of this check.

## Scope confirmed

`git diff --stat 8e52e2c HEAD` (HEAD = oracle/p5kit at 9c36269 plus this part's own files) lists only
`.handover/p5kit-chk3.md`, `.review/p5kit-c1.md` and this part's `.handover/p5kit-chk4.md`. No code changed after
the fix.

## Finding

1. [major, round 3] `reactionLine` said "1 person" for every nameless count. **Fixed.**
   - The change, the same in both `play.ts` copies: `if (!first || count === 1)` became
     `if (!first) return count === 1 ? "1 person …" : "<count> people …"`, then `if (count === 1) return "<first> …"`.
     The named path (`"<first> and N other(s) …"`) and the `count <= 0` guard (returns "") are unchanged.
   - Callers: `ReactionSummary` in both kits shows `PLAY_COPY.reactionsEmpty` ("No reactions yet.") for `count <= 0`,
     otherwise renders `reactionLine(people[0]?.name, count, kind)`. With `people=[]` the name is `undefined`, which
     now reaches the `!first` branch and gets the real count. No other caller exists in `src/`.
   - Tests: both kits add (undefined, 1), (undefined, 12), ("", 3), (undefined, 5, "helpful") and a rendered
     `<ReactionSummary people={[]} count={12} />` expecting "12 people found this yummy". The old code returned
     "1 person found this yummy" for (undefined, 12), so these tests would fail on it; they pass now.
   - `cmp packages/ui-web/src/v2/play.ts packages/ui-native/src/v2/play.ts` printed nothing: the copies are identical.

## Did the fix cause a new problem?

No. Named output is unchanged for every kind and count, counts of 0 or less still give "" and the empty state, and
web and native give identical output on the whole grid below. One note, not a finding: a non-integer or NaN count
would now print as given ("NaN people …") where the old nameless path hid it as "1 person"; counts are integers from
the data layer, and the named path already printed such values before the fix, so this is not a real case.

## Checks that ran (this session, cloud container)

- `pnpm install --frozen-lockfile`: all 1192 packages added; exited with `ERR_PNPM_IGNORED_BUILDS` only (esbuild,
  sharp build scripts). Tests ran fine.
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
- `cmp` of the two `play.ts` files: no output (identical).
- My own probe: a Node script in the session scratch folder (outside the repo) that imports both kits' `play.ts`
  directly. The three asked cases:
  ```
  web    reactionLine(undefined, 1) -> "1 person found this yummy" OK
  web    reactionLine(undefined, 12) -> "12 people found this yummy" OK
  web    reactionLine("", 3) -> "3 people found this yummy" OK
  native reactionLine(undefined, 1) -> "1 person found this yummy" OK
  native reactionLine(undefined, 12) -> "12 people found this yummy" OK
  native reactionLine("", 3) -> "3 people found this yummy" OK
  ```
  Then a grid of 3 kinds x (undefined, "", "Wanjiru") x counts -1, 0, 1, 2, 12 (45 lines per kit). Sample:
  ```
  grid yummy   undefined  -1 -> ""
  grid yummy   undefined   0 -> ""
  grid yummy   undefined  12 -> "12 people found this yummy"
  grid helpful ""          2 -> "2 people found this helpful"
  grid found   undefined   1 -> "1 person found a place through this"
  grid found   ""         12 -> "12 people found a place through this"
  grid yummy   "Wanjiru"   1 -> "Wanjiru found this yummy"
  grid yummy   "Wanjiru"   2 -> "Wanjiru and 1 other found this yummy"
  grid helpful "Wanjiru"  12 -> "Wanjiru and 11 others found this helpful"
  asked cases wrong: 0
  web and native identical: true
  ```
  All 45 lines were right.
- The rendered `ReactionSummary people={[]} count={12}` case is covered by the new test in each kit, which passed in
  the runs above; I did not write a separate render probe.
- Not run: the full suite, typecheck, lint, any GitHub Actions.

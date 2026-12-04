Round: 1
Findings: 6
Blockers: 0
Majors: 1

Reviewed: `git diff 16c15746...0aae4ca1` (oracle/pbp32b against main), against plan row `pbp32`
(`plan/PLANSY-BUILD-PLAN-2026-12-03.md` line 848) and doc `docs/product/21-trending-and-good-for.md`
(part 2 guards, line 53, lines 394 to 419, line 634). Reviewer: Opus 5.5, effort high, fresh session.

Was round 1 earned (decision 144 (6))? Yes. The builder's hand-over `.handover/pbp32b-build2.md` has a
self-check against each done-when point, a test named for each edge case, and the count lines of the ranking
and analytics tests, typecheck and lint. The database tests are named as not run (no Postgres), not counted
as passed.

Scope: the change does what the row asks and nothing extra. The share cap, the jump flag and the `trending`
feed name are in. The database halves (grace and jump-hold columns, settings, refusing auto-publish for a held
entry) are left to `pbp33`, as doc 21 line 634 says. `min_people` was already built by `pltrend` and was
rightly left alone. `git merge-tree` against current main (e5260c04) is clean.

1. [major] packages/ranking/src/trending.ts:409 (and test/trendingJob.test.ts:50) The jump hold lets through
   the case it exists for. `jumpHeld` holds nothing when the earlier score is 0 or missing, and `holdJumps`
   treats an item that is missing from `scoresDayBefore` the same way. A burst on an item that had no activity
   (or was below the list) yesterday is the usual jump: from 0 to anything is more than ten times. Doc 21
   says such a jump is "held for a person, even once the score rule is on". The database keeps scores only
   for items on the list (`ranking.trending_lists`), so an unlisted item will almost always have no earlier
   score. Once `pbp33` stores the flag and `pbp133` turns the score rule on, a brand-new spike is
   auto-published. The test at trendingJob.test.ts:50 ("holds nothing when the earlier scores are all 0")
   fixes this in place. Spec example T4 (doc 21 line 524, score 3 to 41) works only if a score is supplied for
   an item that was not on the list.
   Fix: when `scoresDayBefore` is given, hold an item whose earlier score is 0 or missing. Hold nothing only
   when the whole input is absent (no 24-hour data yet). Change the test to match. Or work out the 24-hour-old
   score in the job from the same observations (score at `hour - 24h`, no guards), so it does not depend on
   stored history. If holding every new item is too strict for the score rule, it is Nilay's call (decision
   22). Write the choice in doc 21 part 2 before `pbp133`.

2. [minor] packages/ranking/src/trending.ts:393 The grace rule is only a helper, and nothing calls it.
   `keepInGrace` is exported and tested, but neither the job nor the database uses it.
   `ranking.store_trending` still ends an entry in the same run its item leaves the list
   (`20261206130000_pltrend_01_trending_now.sql` lines 271 to 275). So the row's done-when ("an item off the
   list for 2 hours stays published") is true only for the helper, not for the app. Doc 21 lines 416 and 634
   put the database half in `pbp33`, but the `pbp33` row (plan line 849) names only windows. It does not
   mention grace, the jump hold or the `max_signal_share`, `jump_factor` and `grace_hours` settings, so this
   could be dropped. The database will also need the same rule written again in SQL.
   Fix: add grace, the jump hold and the three settings to the `pbp33` row or brief, and to `STATUS.md` next.
   Say there whether `keepInGrace` stays as the reference (with a test that checks the SQL against it) or is
   removed.

3. [minor] packages/ranking/src/trending.ts:131 A share setting below 0.5 does not keep its promise. Doc 21 says
   "no one signal may give more than `max_signal_share`". Below 0.5 only the largest part is cut, so the second
   signal can go over the share: parts [5, 5] at share 0.4 give 3.33 + 5, and the second signal is 60% of the
   score. The JSDoc says so, but nothing stops the setting being set there.
   Fix: clamp the share to 0.5 or more (with two signals no other value can hold), or cut each part in turn.
   Add a test for 0.4.

4. [minor] packages/ranking/test/trendingJob.test.ts:56 No test covers a jump on an item that is already
   waiting or published. `queueEntries` skips anything in `queued`, so for such an item the only place
   `jumpHeld` appears is its list row. That is the row `pbp33` must read to pull a published item back for a
   person (T4 is a weekly series that may already be published). The code does this today, but no test pins
   it.
   Fix: add a job case with `queued: ["place:jumper"]` that expects `jumpHeld` on the list row and no queue
   row.

5. [low] packages/ranking/src/trending.ts:200 Two different counts. The "2 different signals" guard counts raw
   signals (`bySignal`), but the share cap ignores parts of 0. A signal with weight 0 (for example
   `buzz_weight` = 0, decision 21) still meets the 2-signal guard, but now leaves a one-part score of 0, so the
   item drops. That is probably right ("removes outside buzz from the Trending lists"), but nothing says so.
   Fix: a line in the `scoreTrending` JSDoc or in doc 21 part 2, and one test.

6. [low] merge commit 0aae4ca1 Its message names the AI vendor through the source branch name
   ("Merge claude/pbp32b-build2-..."), against CLAUDE.md rule 8 and decision 146. This came from the merge
   step, not the builder.
   Fix: the merge tooling should write the part name ("part build2") without the branch name.

Not a finding (checked):
- The database test `packages/ranking/test/db/trending.test.ts`: I checked its four ranking cases by hand
  against the cap (weights save 2, take 3, link_out 1). The orders and queue reasons it expects still hold,
  but it was not run (no Postgres here). Run it on the server before merge.
- The `store_trending` function in the database reads the list and queue rows with fixed columns, so the extra
  `jumpHeld` key is ignored safely.
- The plan block in the new migration matches `plan.ts`: the existing equality test passes. No newer
  migration on main holds the plan.
- No personal data, secrets, hard-coded paths or workflow changes in the diff.

Tests run (this session, on 0aae4ca1, after `pnpm install --frozen-lockfile --config.strict-dep-builds=false`
and building `@tonightly/geo` and `@tonightly/fixtures`):
- `vitest run test/trending.test.ts test/trendingJob.test.ts` (ranking): `Test Files  2 passed (2)`,
  `Tests  54 passed (54)`
- `vitest run test/plan.test.ts` (analytics): `Test Files  1 passed (1)`, `Tests  12 passed (12)`
- `pnpm --filter @tonightly/ranking typecheck`: pass, no errors
- `pnpm --filter @tonightly/analytics typecheck`: pass, no errors
- Not run: `packages/ranking/test/db/trending.test.ts` and `packages/ranking/sql-tests/*`. They need
  Postgres or Docker, which this session does not have.

Tests: pass
Verdict: fix needed

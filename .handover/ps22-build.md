Status: finished
Model and effort I ran as: opus, medium

What I did: Added `pitch` and `pick` trend signals (weights 2 and 3, words in admin, web, mobile and the contract), with the three Plan signals counted as one kind for the two-signal rule and the share cap, and pitch/pick counts under 3 kept out of reasons. Added the lift score (recent vs own normal, or category normal for items with no history), `splitTrendRows` for the three T22 rows, the job wiring, a migration that adds pitch, pick, a 28-day baseline and categories to `ranking.trending_inputs`, a pgTAP test, and doc 21.

Files changed:
- packages/ranking/src/trending.ts
- packages/ranking/src/trendingJob.ts
- packages/ranking/src/index.ts
- packages/contracts/src/trending.ts
- apps/web/app/(consumer)/explore/trending.ts
- apps/mobile/src/features/explore/hub/trending.ts
- supabase/migrations/20261209130000_ps22_01_trend_signals.sql (new)
- packages/ranking/test/trending.test.ts
- packages/ranking/test/trendingJob.test.ts
- packages/ranking/sql-tests/ps22_001_trend_signals_test.sql (new)
- packages/ranking/sql-tests/pltrend_001_trending_test.sql (expectation: the Plan's pick now shows as `pick: 1`)
- apps/mobile/src/features/explore/__tests__/trending.test.ts
- docs/product/21-trending-and-good-for.md
- .handover/ps22-build.md

Wiring files touched: packages/ranking/src/index.ts, packages/contracts/src/trending.ts, apps/web/app/(consumer)/explore/trending.ts, apps/mobile/src/features/explore/hub/trending.ts, supabase/migrations/20261209130000_ps22_01_trend_signals.sql

Tests run and result:
- `pnpm install --frozen-lockfile`: packages installed; pnpm then exits 1 with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp build scripts not approved). Not caused by this change; the tests below run fine.
- `pnpm --filter @tonightly/ranking exec vitest run test/trending.test.ts test/trendingJob.test.ts`: pass
  ```
  Test Files  2 passed (2)
       Tests  74 passed (74)
  ```
- `pnpm --filter ./apps/mobile exec vitest run src/features/explore/__tests__/trending.test.ts`: pass
  ```
  Test Files  1 passed (1)
       Tests  5 passed (5)
  ```
- `pnpm turbo run lint typecheck --filter=...` (the brief's command): turbo cannot spawn tasks in this cloud container ("Exec format error (os error 8)" on every build task, before any of my code is touched). This is the environment, not the code. I ran the same lint and typecheck scripts directly per package instead, after building only the workspace packages they need (fixtures, geo, ui-web, payments, analytics, huddle-engine):
  - `pnpm --filter @tonightly/ranking run typecheck`: pass (`tsc --noEmit`, no errors)
  - `pnpm --filter @tonightly/contracts run typecheck`: pass
  - `pnpm --filter ./apps/web --filter ./apps/mobile run typecheck`: pass (`apps/web typecheck: Done`, `apps/mobile typecheck: Done`)
  - `pnpm --filter @tonightly/ranking --filter @tonightly/contracts run lint`: pass (`Done` for both)
  - `pnpm --filter ./apps/web --filter ./apps/mobile run lint`: pass (`Done` for both)
  The server gate should rerun the turbo command where turbo works.

Database tests owed (server gate):
- packages/ranking/sql-tests/ (new ps22_001_trend_signals_test.sql; changed pltrend_001_trending_test.sql; pltrend_003 should pass unchanged, see below)
- supabase/tests
- packages/ranking/test/db/trending.test.ts
- apps/api/test/worker/trending-job.test.ts
- apps/api/test/contract/trending.test.ts
None of these were run here (no database in this session). The migration and the pgTAP file are written but untested against Postgres.

Self-check against the brief:
- pitch and pick are scored, with weights and words, unknown signals still ignored: yes, "ps22: pitch and pick signals" cases in trending.test.ts.
- Tilly pitches, withdrawn pitches, cancelled plans and repeat results not counted: in the migration; tested by ps22_001_trend_signals_test.sql (owed to the server gate).
- One Plan's pitch, pick and RSVPs alone cannot put an item on the list: yes, test "one Plan's pitch, pick and RSVPs alone cannot...".
- Pitch or pick count under 3 not in reasons: yes, unit test plus a job test.
- Big venue at its normal level scores below a small place that doubled: yes (lift 1.0 vs 1.75), in the unit test and the job test.
- An item under the floors never trends, however large its lift: yes (count floor, one kind, people floor).
- No history, an empty category and a zero baseline give finite scores, no NaN: yes, plus a property test over random counts and baselines.
- Without baseline inputs the scores are unchanged: yes, all existing cases pass and a test checks no lift fields appear.
- Each item falls in exactly one of three rows, with the 1.2 edge covered: yes (1.2 is Trending, 1.199 Reliable).
- The job passes the new inputs through and still runs on the old shape: yes, trendingJob.test.ts.
- Web, mobile and contract know both new signals: yes, typecheck passes and the mobile trending test has a pitch and pick case.
- Hand-over lists the database tests owed, says finished and is pushed: yes.

Known limits:
- Formula change (allowed by the brief, Step 2.3): I did NOT use "normal = average of own and category normal". In a category with one big venue, that average lifts every small place's normal far above its real level. Example: big venue normal 350 a week, small bar normal 15; the bar's normal becomes (15 + 182.5) / 2 ≈ 99. When the bar doubles to 30 its lift is 35 / 104 ≈ 0.34, below the big venue at its usual level (1.0). That breaks the "Done when" case. What I built: normal = the item's own normal when it has history; its category's normal only when it has none (0 for an empty category). The category normal is the mean over items WITH history (an item without history has no normal to average).
- The share cap applies to the recent and the baseline levels the same way. A history of one kind only keeps its full weight (no cap), so a venue whose past is all saves still has a normal level.
- `limit` (20 a list) is applied before the rows are split, so long lists may cut Reliable items. Fine until the rows are stored and shown (P3, P4).
- New items with an empty category get a large lift ((recent + 5) / 5) and sort high in the single list. They are all in New and rising, so it only matters for the single list shown today.
- The jump hold compares today's score with the score 24 hours before. On the first day after the migration that is a lift against an old sum, so nothing is held that day; after that it is lift against lift.
- Picks use the Plan's current status (cancelled now), not its status at the time of the run. 'expired' Plans still count; the brief named only cancelled.
- The existing RSVP signal is copied unchanged: it still counts RSVPs for every result of a Plan, not only the latest. The once-a-day rule limits this. Not changed here, because the brief said to copy the body.

What is left or risky:
- Pick definition used: per Plan, the result with the latest created_at (ties broken by id) at or before the run hour; counted only if that result falls in the window (or the baseline), the Plan is not cancelled, the winning pitch exists, and the organiser is an active account with trust >= min_trust. It counts once per organiser, item and day.
- Pitch definition used: `by_tilly = false`, `status <> 'withdrawn'` (replaced pitches count), `pitched_by` not null; same trust, active and once-a-day rules.
- Privacy: pitch and pick counts come from private Plans and become public counts on the Trending list (only at 3 or more in the reasons; Plan, pitch and person IDs never leave the function). Doc 21 part 9 now has a row for this and asks the advocate to confirm the privacy-notice line covers Plan activity.
- The stored `score` is now a lift. `auto_publish_score` (off by default) is in lift units; anyone who sets it must use a lift such as 3, not a weighted sum. Doc 21 says so.
- The migration and pgTAP test have not run against Postgres. The likeliest problem spots: the `update public.plans set status = 'cancelled'` in the test (in case a trigger guards that change), and the cost of calling `ranking.trending_live` for every item active in the last 35 days rather than 7.
- pltrend_003: I checked it by hand. The organiser is already counted as an "in" member, so the people counts do not change, and its tests only read the `rsvp` key. I expect it to pass unchanged.

## Founder said
nothing

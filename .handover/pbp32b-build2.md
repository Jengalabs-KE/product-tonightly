Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: Copied the eight files of the earlier build (`c898d5adf`) onto this branch as files, not commits.
Checked that main has not changed them since the base, and that migration version `20261207130000` is still free.
Re-ran the ranking and analytics tests, typecheck and lint: all pass.

Files changed:
- packages/ranking/src/trending.ts
- packages/ranking/src/trendingJob.ts
- packages/ranking/src/index.ts
- packages/ranking/test/trending.test.ts
- packages/ranking/test/trendingJob.test.ts (new)
- packages/analytics/src/plan.ts
- packages/analytics/test/plan.test.ts
- supabase/migrations/20261207130000_pbp32_trending_feed_tracking.sql (new)
- .handover/pbp32b-build2.md (new)

Wiring files touched:
- packages/ranking/src/index.ts: only added exports (`keepInGrace`, `jumpHeld`, `holdJumps`, `capSignalShare`, the DEFAULT_* constants, types `GraceInput`, `TrendingItemState`).
- packages/analytics/src/plan.ts: only added `"trending"` to `FEEDS`.
- supabase/migrations/20261207130000_pbp32_trending_feed_tracking.sql: the regenerated plan block. Not renamed.

Tests run and result:
- `pnpm --filter @tonightly/ranking test`: pass. `Test Files  11 passed (11)`, `Tests  219 passed (219)`.
- `pnpm --filter @tonightly/ranking typecheck`: pass (no errors).
- `pnpm --filter @tonightly/ranking lint`: pass (no output).
- `pnpm --filter @tonightly/analytics test`: pass. `Test Files  4 passed (4)`, `Tests  104 passed (104)`.
- `pnpm --filter @tonightly/analytics typecheck`: pass.
- `pnpm --filter @tonightly/analytics lint`: pass.
- Database tests (`packages/ranking/test/db/trending.test.ts`): DB tests pending (server). This container has the `psql` client and the `docker` client, but no Postgres server and no Docker daemon (`failed to connect to the docker API at unix:///var/run/docker.sock`), so no free database within 15 minutes.
- Setup: `pnpm install --frozen-lockfile` ended with the known `ERR_PNPM_IGNORED_BUILDS` notice (esbuild, sharp); packages were installed. I ran `pnpm --filter @tonightly/geo build` and `pnpm --filter @tonightly/fixtures build` first, as the earlier session did.

Self-check against the brief:
- The build's eight files are on this branch, no difference from `c898d5adf`: `git diff c898d5adf --stat -- <the eight paths>` prints nothing. Before copying, `git diff 16c15746 HEAD` and `git diff 16c15746 origin/main` on the seven files that existed at the base were both empty, so no newer work was undone. (The eight are trending.ts, trendingJob.ts, index.ts, trending.test.ts, trendingJob.test.ts, plan.ts, plan.test.ts, the migration.)
- One person alone cannot put an item on a list: the existing min_people case in trending.test.ts is unchanged and passes in the 219.
- 9:1 split, larger signal at most 60%: the share case in trending.test.ts (9 is cut to 1.5, score 2.5, share 0.6) passes.
- Below the guards for 2 hours kept, after 3 hours not: the grace cases (2h and 2.99h kept; 3h and 4h not kept) pass.
- Sold-out, cancelled and ended never kept: the grace cases, one each, pass.
- Ten-times jump held and cannot auto-publish; 9.9 times not held: the jump cases pass (`jumpHeld(100, 10)` true, `jumpHeld(99, 10)` false; `autoPublishAllowed` with held is always false).
- With no 24-hour-old scores nothing is held: the cases in trendingJob.test.ts pass.
- `trending` is a valid feed and the newest plan migration holds exactly the plan: the analytics plan tests pass (104). The existing "newest migration that sets the plan holds exactly this plan" test runs against the new migration `20261207130000`, which is now the newest holding the plan block.
- Migration version unused on current main: `git ls-tree --name-only origin/main supabase/migrations/` (fetched at the start of this session) shows the newest are `20261207100000_b46_04_buzz_tracking_plan`, `20261207120500_pex_07_consent_switch`, `20261207120600_pex31_for_you_consent`; no `20261207130000`. So no rename, and the plan block did not need regenerating (plan.ts unchanged on main since the base).
- Hand-over says `Status: finished` and is pushed: yes (this file).

Known limits:
- The database applies auto-publish and ends entries itself, so grace and hold do not change the stored lists until pbp33. The job sends `jumpHeld: true` on the rows of held items; `ranking.store_trending` ignores keys it does not know. `keepInGrace` is exported and tested but the job does not call it; it needs a "below the guards since" stamp the database does not give yet (pbp33).
- The share cap leaves a one-signal item with a score of 0, so with `minSignals` set to 1 such an item would not trend. The default is 2, so nothing changes by default.
- Below a share of 0.5 only the largest signal is cut, so a second signal can still exceed the share. A share of 0 or less, or not a number, falls back to 0.6.
- Job input names `scoresDayBefore` and `jumpFactor` were chosen by the earlier build; pbp33 should have `ranking.trending_inputs` return the 24-hour-old scores under `scoresDayBefore`, or change the name here.
- Database tests were not run (no Postgres server), so the real `trending_inputs` and `store_trending` were not exercised with the share cap.

What is left or risky:
- pbp33 (not this part) must add the `grace` and `jump_held` columns, the settings (`max_signal_share`, `jump_factor`, `grace_hours`), the 24-hour score, and make `store_trending` read `jumpHeld` and refuse auto-publish for it.
- Another open change may edit `packages/analytics/src/plan.ts`. Only one feed name was added here, so a later merge only needs the SQL block regenerated (`pnpm --filter @tonightly/analytics plan:sql`).
- Run `packages/ranking/test/db/trending.test.ts` on the server where Docker is, before pbp33 builds on this.

## Founder said
nothing

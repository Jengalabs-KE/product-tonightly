Status: finished
Model and effort I ran as: opus, medium

What I did: built "Trending now" end to end. Every hour a job scores events and places per city from real counts only (saves, Takes, RSVPs, link-outs, B46 buzz mentions, B26 new event sources), with half-life decay over 7 days. New and rising items wait in an admin queue with plain-English reasons. Staff publish them with one tap; published items show in a Trending section on Tonight and Explore (mobile) and on Explore (web). A cold start shows an honest empty state.
Files changed:
- supabase/migrations/20261204130000_pltrend_01_trending_now.sql (new: lists, queue, run log, app_config `ranking.trending_now`, inputs/store/feed/queue functions, `private.admin_trending_decide` and `_list`)
- packages/ranking/src/trending.ts (scoring core, copied from attempt 1, not merged), packages/ranking/src/trendingJob.ts (new: hourly job, feed read), packages/ranking/src/index.ts (exports)
- packages/ranking/test/trending.test.ts (from attempt 1), packages/ranking/test/db/trending.test.ts (new)
- packages/ranking/sql-tests/pltrend_001_trending_test.sql (new), packages/ranking/sql-tests/b25_001_rights_test.sql (lists the 4 new service-key functions)
- packages/contracts/src/trending.ts (new), packages/contracts/src/routes.ts (4 routes), packages/contracts/src/index.ts
- apps/api/src/modules/places/trending.ts (new), apps/api/src/modules/places/routes.ts (spreads the handlers), apps/api/test/contract/trending.test.ts (new)
- apps/admin/src/server/trending.ts (new), apps/admin/src/components/TrendingQueue.tsx (new)
- apps/mobile/src/features/explore/hub/trending.ts, components/TrendingNow.tsx (new); ExploreScreen.tsx, tonight/TonightScreen.tsx (one line each); __tests__/hubFake.ts, __tests__/screens.test.tsx, __tests__/trending.test.ts
- apps/web/app/(consumer)/explore/trending.ts, TrendingSection.tsx, trending.test.tsx (new); page.tsx (section on the landing view)
- .handover/pltrend-build.md

Routes (all through packages/contracts/src/routes.ts and handler()):
- `GET /trending?kind=event|place&city=nairobi` (or `cityId`; with neither, Nairobi), public. Published items still on this hour's list, best rank first, with place or event cards read as the caller.
- `GET /staff/trending?status=waiting&cityId=` (curator, ops, founder). The queue, with reasons.
- `POST /staff/trending/:entryId/decision` `{decision: publish|reject|withdraw, reason?}` (curator, ops, founder). Reject and take-down need a reason. Logged in audit_log as `admin.trending.<decision>`.
- `POST /staff/trending/refresh` (ops, founder). Runs this hour's job now. Safe to repeat.

Tests run and result:
No Docker in this cloud container. I ran Postgres 16 locally (apt; postgis, pgtap, pgvector 0.6) with a small Supabase stand-in (auth, vault, realtime stubs, Supabase's default grants). I applied every migration in order. pgvector 0.6 has no `sparsevec`, so the scratch copy reads it as text. That stand-in breaks some B25 search/feed checks; none of those failures involve my code (details below). Workspace packages were built first with `turbo run build --filter=<app>^...`.
- `packages/ranking: vitest run`: pass
  ```
  Tests  111 passed (111)
  ```
- `packages/ranking: tsc --noEmit` and `eslint .`: pass (no output)
- Ranking SQL tests (`scripts/run-sql-tests.sh` logic, pointed at the stand-in):
  ```
  pass b46_001_buzz_test.sql: 42 checks
  pass b46_002_buzz_hourly_test.sql: 27 checks
  pass pltrend_001_trending_test.sql: 56 checks
  pass b25_002_privacy_test.sql: 9 checks
  pass b25_004_purge_lock_test.sql: 2 checks
  FAIL b25_001_rights_test.sql: 6 ok, 1 not ok   (stand-in: "Missing records: (norm)" = the B26 discovery role grant my stub lacks; pgtap installed in public is not executable by the app roles. The 4 new trending functions are listed and match.)
  FAIL b25_003_docs_test.sql: 28 ok, 0 not ok    (stand-in: pgvector 0.6 "operator does not exist: vector = vector")
  total 171, failed 1
  ```
- Ranking database tests (`vitest --config vitest.db.config.ts`): `test/db/trending.test.ts` and `buzz-signals.test.ts` pass, `Tests 6 passed (6)`. The full run is `Tests 18 failed | 25 passed (43)`. All 18 failures are in B25 feeds, search, embeddings and relevance, with `error: quoted object property name expected`, from the sparsevec-as-text stand-in.
- B08 `supabase/tests`: on fresh databases built with and without my migration, the "not ok" lists are identical (6 each, all stand-in). So my migration breaks no B08 rule.
- `apps/api: vitest run` (full suite, stand-in DB):
  ```
  Test Files  3 failed | 17 passed (20)
  Tests  3 failed | 199 passed (202)
  ```
  trending.test.ts 4/4, route-table + coverage 11/11. The 3 failures are stand-in gaps: `relation "storage.buckets" does not exist` (wiring2), `column "inserted_at" does not exist` on realtime (plan-flow), and my auth.uid() stub (parties/privacy: it passes 4/4 once the stub matches Supabase's).
- `apps/api: tsc --noEmit -p .` and `eslint` on my files: pass
- `packages/contracts: vitest run`: `Tests 8 passed (8)`; tsc and eslint pass
- `apps/mobile: vitest run`: pass
  ```
  Test Files  23 passed (23)
  Tests  400 passed (400)
  ```
  tsc and eslint pass
- `apps/web: vitest run` (default config): `Test Files 13 passed (13)`, `Tests 139 passed (139)`. tsc and eslint pass.
- `apps/web` trending test: the web config does not include `app/(consumer)` (see limits). I ran it with a scratch config that adds that include and the automatic JSX runtime: `Test Files 1 passed (1)`, `Tests 10 passed (10)`.
- `apps/admin: vitest run --project unit`: `Tests 21 passed (21)`; tsc and eslint pass

Self-check against the brief:
- Items with more recent real signals rank higher, and old signals decay: true. Unit: "ranks the item with more recent real signals higher", "old signals decay: the same counts a week ago lose to fewer counts today", "drops signals older than the window entirely", "halves after one half-life…", "never grows with age" (property test). Database: "recent real signals rank higher than the same signals a week ago, and both queue with reasons". SQL: the grill's week-old saves and the 9-day-old and future signals are left out.
- A cold start shows an empty Trending feed, never made-up items: true. Unit: "no activity gives no lists", "too little activity does not trend", "one channel alone cannot push an item onto the list", "every score comes from its counts", "a cold start queues nothing". SQL: "cold start: the place feed is empty" / "event feed is empty" / "nothing queued". Database: "cold start: no activity gives an empty feed and an empty queue". API: "a cold start shows an empty Trending list, never made-up items". Mobile: "a cold start shows an empty Trending list on Explore, never made-up items". Web: "a cold start is an empty list, not an error" and "a cold start shows an honest empty state, never made-up items".
- New or rising items enter the admin queue with reasons: true. Unit: "a newly found event enters with why new_event and its counts", "an item new to the list enters; one that holds its place does not", "a climber enters as rising, with where it came from", "an item already in the queue is not queued twice". SQL: "a run keeps three items … and queues them", "they wait in the queue with their reasons", "the reason is in plain words", "the same hour again queues nothing twice", "a rejected item is not queued again for a week". API: "a trending place waits in the queue with its reasons, and shows only once a curator publishes it".
- A published item shows in the Trending feed on mobile and web: true. SQL: "the published bar shows in the place feed", "and shows in the event feed". API: same test as above, plus "a published event shows in the event list, and leaves it when the listing is cancelled". Mobile: "published items show on Explore with their real counts, events and places apart", "on Tonight: a published event shows in the strip…". Web: "a published event shows with its counts", "a published place shows on the Places tab".
- Nothing publishes without the admin queue unless it passes a threshold in app_config, default off: true. `ranking.trending_now.auto_publish_score` is null. The database applies the rule itself in `store_trending`. SQL: "auto-publish is off by default", "with a threshold set, only the item that reaches it skips the queue", "and it is marked as published by the rule".
- My own tests cover each line above: yes, named above.
- Loading, empty and error states: mobile "shows a load error with a retry…", "without the route on the API, Explore and Tonight say nothing about it". Web "loading state", "an error says so; an API without the route shows nothing".
- Hand-over says `Status: finished` and is pushed: yes.

Known limits:
- **Hourly scheduling is not wired.** The job exists (`runTrendingHourly` in packages/ranking, also run by `POST /staff/trending/refresh`) and is safe to repeat. Running it every hour needs files outside my list. The smallest fix is one handler in apps/api/src/worker/handlers.ts:
  `"ranking.trending_hourly": async (deps) => ({ ...(await runTrendingHourly(rankingDb(deps))) }),`
  plus a `public.job_schedules` row (`'ranking.trending_hourly', every '1 hour'`) in a new migration. I did not add the schedule row: without the handler, the job would fail every hour.
- **Admin page not mounted.** `apps/admin/app/` is outside my list. The component and server functions are ready. Two more files are needed: a page at `apps/admin/app/(console)/trending/page.tsx` (`const staff = await requireStaff(); const entries = await listTrending({ status }); return <TrendingQueue entries={entries} status={status} />`), and a `trending` entry in SCREENS (apps/admin/src/lib/roles.ts is in my list, but I left it alone so the menu shows no link to a missing page). No admin tests: apps/admin/test is outside my list. The decide and list functions are covered by the SQL and API tests. The console calls the API routes when ADMIN_API_URL is set, or the same database functions locally.
- **Web test not in the default run.** apps/web/vitest.config.ts (outside my list) needs `"app/[(]consumer[)]/**/*.test.tsx"` in `include` and `esbuild: { jsx: "automatic" }`.
- **B25 rights test.** packages/ranking/sql-tests/b25_001_rights_test.sql now names the 4 new service-key functions. Please run it on the Mac's real Supabase.
- **Untested on the real stack.** Database work was tested on a local Postgres 16 stand-in, not Docker Supabase. Run the ranking SQL tests, `test:db` and the api tests on jenga-cloud before merge.
- **Signals.** An RSVP is a person "in" on a Plan whose result picked the item; public events have no RSVP table yet. A link-out is `outbound_link_tapped` or `ticket_link_tapped` from analytics. Outside mentions count people (voices), never self, paid or suspect posts. Places and events opted out of buzz (`ranking.buzz_optouts`) never trend.
- **Feed refresh.** The web page caches the list for 5 minutes. A newly published item can take up to 5 minutes to show there.

What is left or risky: the two wiring steps above (worker handler with its schedule row, and the admin page), each a few lines in files outside this part's list. Then a run on the real Supabase stack.

## Founder said
nothing

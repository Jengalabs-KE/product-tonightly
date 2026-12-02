Status: blocked
Model and effort I ran as: opus, medium

What I did: built the Trending now scoring core, `packages/ranking/src/trending.ts`, with 26 tests. It gives per-city lists for events and for places from real counts (saves, Takes, RSVPs, link-outs, buzz mentions, new event sources), with half-life decay over a 7-day window. A cold start gives nothing. It works out which items are new or rising, with plain-English reasons for the admin queue. It also holds the published-only feed filter and an auto-publish rule that is off by default. I stopped before the table, the hourly job, the API route, admin publish and the app feeds: each needs files outside "Files this part may touch", or paths that do not exist (see "Blocked on").

Files changed:
- packages/ranking/src/trending.ts (new)
- packages/ranking/test/trending.test.ts (new)
- .handover/pltrend-build.md

Tests run and result:
- `cd packages/ranking && npx vitest run`: pass
  ```
   Test Files  9 passed (9)
        Tests  111 passed (111)
  ```
  (trending.test.ts alone: `Test Files 1 passed (1) / Tests 26 passed (26)`)
- `cd packages/ranking && npx tsc --noEmit`: pass (no output), after building `@tonightly/geo` and `@tonightly/fixtures` locally. Without those builds, the errors that remain are in the existing test/db files only.
- `cd packages/ranking && npx eslint .`: pass (no output)
- Ranking SQL tests: not run. No Docker database in this cloud container, and I wrote no SQL.
- API, mobile and web feed tests: not written (blocked, see below).

Self-check against the brief:
- Items with more recent real signals rank higher; old signals decay: DONE. Tests "ranks the item with more recent real signals higher", "old signals decay: the same counts a week ago lose to fewer counts today", "drops signals older than the window entirely", "decay halves after one half-life…", "never grows with age" (property test).
- A cold start shows an empty Trending feed, never made-up items: DONE in the core only. Tests "no activity gives no lists (the feed shows nothing)", "too little activity does not trend", "one channel alone cannot push an item onto the list", "ignores zero, negative and non-numeric counts", "every score comes from its counts" (property test), "a cold start queues nothing", "a published item shows; before publish the feed is empty". NOT yet shown on a real screen.
- New or rising items enter the admin queue with reasons: DONE as the pure decision, `queueEntries`. Tests "a newly found event enters with why new_event and its counts", "an item new to the list enters; one that holds its place does not", "a climber enters as rising, with where it came from", "an item already in the queue is not queued twice". NOT yet written to a database queue: no table, because of the block.
- A published item shows in the Trending feed on mobile and web: NOT DONE. Only the pure `trendingFeed` filter is tested ("shows only published items, best rank first", "keeps cities and kinds apart").
- Own tests cover each line: yes for the parts built (names above). No for the database, API and app parts.
- Hand-over says `Status: finished`: no. It says `blocked`, for the reasons below.

Known limits:
- The weights (RSVP 4, Take 3, save 2, new source 2, link-out 1, buzz mention 1), half-lives (events 24 h, places 48 h), the minimum of 5 counts from at least 2 different signals, and the "rising" rule (up 3 places, or score up 50%) are my defaults. They are options, not yet in app_config.
- An event trends only when its dates are known and it is not over.
- `trending.ts` is not exported from the package index (`packages/ranking/src/index.ts` is outside my files), so apps cannot import it yet.

What is left or risky: the whole data path. That means a table for lists and queue entries, an hourly refresh that reads saves, Takes, RSVPs, link-outs, `ranking.buzz_observations` and event sources into `scoreTrending`, an API route, admin one-tap publish, and the Trending feed on mobile (Tonight/Explore) and web (Explore), with loading, empty and error states.

Blocked on (only if blocked): the file list in the brief does not match the repo. To finish, the next attempt needs these paths added to "Files this part may touch":
1. Migrations: `apps/api/db/migrations/` does not exist. Every migration lives in `supabase/migrations/` (the newest is `20261204120000_b42_01_night_squareup_storage.sql`; buzz is `20261203*_b46_*`). A file in `apps/api/db/migrations/` would never be applied. Needed: `supabase/migrations/**`.
2. API route: routes are typed in `packages/contracts/src/routes.ts` (handlers use `handler("<routeName>", …)` from `apps/api/src/lib/http.ts`). A new route also needs `packages/contracts/test/**`. Needed: `packages/contracts/src/**` and `packages/contracts/test/**`.
3. Package export: `packages/ranking/src/index.ts`, so the API and the job can import `trending`.
4. Mobile: `apps/mobile/src/features/feeds/` does not exist. The feeds are in `apps/mobile/src/features/explore/` (`hub/feeds.ts`, `FeedScreen.tsx`, `ExploreScreen.tsx`) and `apps/mobile/src/features/tonight/TonightScreen.tsx`. Needed: those two folders.
5. Hourly job: the worker is `apps/api/src/worker/**` (and possibly `apps/api/src/worker.ts`). It is not listed.
Where I looked: `ls apps/api`, `find . -type d -name migrations`, `apps/api/src/lib/http.ts`, `apps/api/src/modules/places/routes.ts`, `apps/mobile/src/features/`, `apps/admin/src/` (the queue is in `lib/queue.ts`, `components/QueueBench.tsx` and `server/data.ts`, all allowed).

## Founder said
nothing

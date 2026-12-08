Status: finished

Model and effort I ran as: Sonnet 5.5, high

What I did: The first attempt's code was already in this branch, so I checked it against the brief instead of rebuilding.
I closed two gaps in Tilly: a web find matched to a shop could take an answer slot, and "what's on at X" found
nothing when X was filed as everyday. Checks without a database pass; database tests wait for the server gate.

Committed, not pushed (the session rules say commit only). The first attempt's branch is not on GitHub; its commits are
here through `f51d7fa7`, so there was nothing to copy and I merged nothing.

## Surfaces and how each is covered
- `searchPlaces` (web Explore, mobile Explore list and near-you, web, guest and mobile Pitch a spot, web home drinks
  row, sitemap): going-out only in the API.
- Venue "find my place": sends `scope=all`, so it finds any place.
- `GET /search` (web search and map pages, mobile ranked search): `ranking.search`.
- `GET /feeds/:feed` (Today, Explore rows, curated collections, friends row): `ranking.place_pool`, `nearest_places`,
  `place_id_breaks`, plus a filter in the ranking client (Opening soon relies on it).
- Notify's weekend and new-places messages call `ranking.feed` directly: both take places from `place_pool`.
- Trending and the staff queue: `ranking.trending_live`.
- Tilly (Ask, suggest, plan "Tilly pick", booking alternatives): `ranking.search`, the finder (new), and a last check
  in the Ask stream.
- Old `/api/places` map pins: filtered in `packages/core`.
- New web Explore (behind a setting): draws made-up fixture cards only, so there is nothing to filter yet.
- A place's own page, saved places, places already pitched: left visible, as asked.
- Friends' "Seen" feed: NOT filtered (see "What is left or risky").

## Files changed
This attempt:
- services/agents/src/finder/everyday.ts (new), services/agents/src/finder/router.ts
- services/agents/test/everyday.test.ts (new)
- apps/api/src/modules/ask/catalog.ts, stream.ts (comment only), test/going-out.test.ts

First attempt (already in the branch):
- supabase/migrations/20261208170000_ps13_going_out.sql (new), supabase/tests/001_coverage_test.sql
- packages/core/src/categories.ts, api.ts, test/api.test.ts
- packages/contracts/src/places.ts
- packages/ranking/src/client.ts, test/db/going-out.test.ts (new), test/db/trending.test.ts
- apps/api/src/modules/places/routes.ts, apps/api/test/contract/going-out.test.ts (new)
- apps/web/app/(consumer)/explore/places-explore.tsx, places-explore.test.tsx, six snapshot files (new chip only)
- apps/web/app/(venue)/_components/VenueHome.tsx
- apps/mobile/src/features/explore/components/FiltersSheet.tsx, hub/words.ts, __tests__/screens.test.tsx

Wiring files touched: packages/contracts/src/places.ts (new `scope` value on the place search query; first attempt)

## Tests run and result
All through the heavy-test gate.
- `pnpm install --frozen-lockfile`: exit 1, `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp build scripts not run). The
  packages did install and everything below ran. I did not approve the scripts.
- `pnpm turbo run lint typecheck` for core, contracts, ranking, agents, api, web, mobile: pass,
  `Tasks:    20 successful, 20 total` (14 from cache).
- agents, all tests: pass, `Test Files  32 passed (32)` `Tests  1855 passed (1855)`
- core `test/api.test.ts`: pass, `Tests  6 passed (6)`
- web `places-explore`: pass, `Tests  16 passed (16)`
- mobile `src/features/explore/__tests__/screens.test.tsx`: pass, `Tests  36 passed (36)`

## For the batched server gate
Not run in this attempt. Use private database names so other sessions are not disturbed.
- API contract: `apps/api/test/contract/going-out.test.ts`
  `TEST_DB_NAME=tonightly_ps13 TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_ps13 pnpm --filter @tonightly/api exec vitest run test/contract/going-out.test.ts`
- Ask module (includes `src/modules/ask/test/going-out.test.ts`; I added one case and changed the catalog's query, so
  run the whole module):
  `TEST_DB_NAME=tonightly_ps13_ask pnpm --filter @tonightly/api exec vitest run --config src/modules/ask/vitest.config.ts`
- Ranking: `packages/ranking/test/db/going-out.test.ts` and `test/db/trending.test.ts`
  `RANKING_DB_NAME=tonightly_b25_ps13 bash packages/ranking/scripts/db-create.sh --fresh`
  `RANKING_DB_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_b25_ps13 pnpm --filter @tonightly/ranking test:db`
- SQL: `supabase/tests` (001 coverage changed)
  `RANKING_DB_NAME=tonightly_b25_ps13 bash packages/ranking/scripts/run-sql-tests.sh supabase/tests`
- The first attempt reported failures that also happen on `main` (API shapes-bc, plans-cancel, buzz; one ranking
  "personalisation off" test; SQL 015 check 14). I did not re-check them.

## Self-check against the brief
"Server gate" means the test is written but I did not run it. The first attempt reported these passing.
- Default search has no `other`, coworking or business-centre place, with and without a name: API contract test
  (server gate).
- `category=other` returns everyday places: same file (server gate).
- Venue claim search finds an everyday place with `scope=all`: same file (server gate).
- `/search` and `/feeds/:feed` never return one by default, curated collections too: ranking db test (server gate).
- Trending never lists one: trending db test (server gate).
- Tilly draws none: `services/agents/test/everyday.test.ts` (passed here); ask test (server gate).
- Core and SQL rules agree: core unit test (passed here) plus the API contract test (server gate).
- Web Explore offers "Everyday", off by default: `places-explore.test.tsx` (passed here).
- Hand-over lists the database tests, says finished and is committed: this file (not pushed, see top).

## Known limits
- Gyms and sports clubs (wellness), markets (family), libraries (culture) and conference or banquet venues (business)
  still count as going out. No data was re-sorted.
- Offices are matched by type name: coworking, coworking space, business center or centre. "co-working" with a hyphen
  would not match.
- Web search, web map and the mobile "Search with filters" screen have no Everyday chip, so a shop cannot be found
  there. Web Explore and the mobile Explore filter sheet have it.
- Pitch a spot search has no Everyday filter. An everyday place can still be pitched from its own page.
- Friends' Takes on everyday places no longer show in the friends feed row.
- Staff cannot put an everyday place on Trending.
- Tilly "what's on at X": if X is filed as everyday, the person must give its full name.
- A business Tilly finds on the web that is not in our records has no type here, so it cannot be checked.
- Meaning-based search looks at a fixed number of nearest matches before the filter, so it may return fewer.

## What is left or risky
- **Decision needed, Seen feed:** `apps/api/src/modules/seen/feed.ts` still shows friends' activity at everyday places.
  It is not in this part's file list. To hide them, add `private.is_going_out(...)` to its place query.
- **Release order:** database migration first, then API, then web. The API calls the new SQL function, and an older
  API would reject the venue search's `scope`.
- **ps14:** after merging a new `ranking.feed`, re-run `packages/ranking/test/db/going-out.test.ts`.
- **Later Explore route:** when `ranking.explore()` is built, it must apply `private.is_going_out`.
- The public database functions `places_pins` and `place_category_counts` still include everyday places.

## Founder said
nothing

Status: finished

Model and effort I ran as: Sonnet 5.5, high

What I did: Plansy now shows going-out places only by default; everyday places need the "Everyday" filter (`category=other`).
The rule is in `packages/core` (`isGoingOut`) and SQL (`private.is_going_out`), held in step by a test.
I also fixed an old bug found on the way: every Opening soon card drew the same wrong place (`ranking.prow_by_id`).

**Read this first:** the brief's full test command is NOT green. Every failure also happens on untouched `origin/main`,
or passes when run alone (details under "Tests run and result").

## Surfaces and how each is covered
- `searchPlaces` (web Explore, mobile Explore list and near-you, web and mobile Pitch a spot, web home drinks row,
  sitemap): filtered by default in the API.
- Venue "find my place": sends `scope=all`, so it finds any place.
- `GET /search` (web search and map pages, mobile ranked search): `ranking.search`.
- `GET /feeds/:feed` (Today's rows, Explore rows, curated collections, friends row) and the notify weekend and new-places
  feeds: `ranking.place_pool`, `nearest_places`, `place_id_breaks`, plus a filter in the ranking client for place cards.
- Trending and the staff trending queue: `ranking.trending_live`.
- Tilly (Ask, suggest, plan "Tilly pick"): `ranking.search`; the Ask stream also drops everyday places before sending.
- Old `/api/places` map pins: filtered in `packages/core`.
- A place's own page, saved places, places already pitched: left visible, as asked.
- Friends' "Seen" feed: NOT changed (file not in my list; see below).

## Files changed
- supabase/migrations/20261208170000_ps13_going_out.sql (new)
- supabase/tests/001_coverage_test.sql
- packages/core/src/categories.ts, packages/core/src/api.ts, packages/core/test/api.test.ts
- packages/contracts/src/places.ts
- packages/ranking/src/client.ts
- packages/ranking/test/db/going-out.test.ts (new), packages/ranking/test/db/trending.test.ts
- apps/api/src/modules/places/routes.ts
- apps/api/src/modules/ask/catalog.ts, stream.ts, test/going-out.test.ts (new)
- apps/api/test/contract/going-out.test.ts (new)
- apps/web/app/(consumer)/explore/places-explore.tsx, places-explore.test.tsx, six snapshot files (new chip only)
- apps/web/app/(venue)/_components/VenueHome.tsx
- apps/mobile/src/features/explore/components/FiltersSheet.tsx, hub/words.ts, __tests__/screens.test.tsx

Wiring files touched: packages/contracts/src/places.ts (new `scope` value on the place search query)

## Tests run and result

All through the heavy-test gate.

1. `pnpm turbo run lint typecheck test --filter='...[origin/main]' --env-mode=loose --continue` (own test database):
   **FAIL**. Lint and typecheck passed; three test tasks failed.
   - `Tasks:    24 successful, 27 total` / `Failed: @tonightly/api#test, @tonightly/mobile#test, @tonightly/notify#test`
   - core `Tests  6 passed (6)`; contracts `Tests  26 passed (26)`; ranking `Tests  255 passed (255)`;
     web `Tests  704 passed (704)`
   - api `Tests  15 failed | 695 passed | 11 expected fail | 2 skipped (723)`
     - 14 are in shapes-bc, plans-cancel and buzz. The same three files on `origin/main`:
       `Tests  14 failed | 32 passed | 2 expected fail | 2 skipped (50)`, same test names.
     - 1 is the cost-map test (5 s timeouts under load). Alone: `Tests  1 passed (1)`.
   - mobile `Tests  1 failed | 1204 passed | 3 skipped (1208)`: plan/sheet "Message them on WhatsApp".
     Same failure on `origin/main`: `Tests  1 failed | 34 passed | 2 skipped (37)`.
   - notify `Tests  1 failed | 220 passed (221)`: the cost-map test again. Whole package alone: `Tests  221 passed (221)`.
2. `pnpm --filter @tonightly/ranking test:db`: **FAIL, 1 old test**: `Tests  1 failed | 125 passed (126)`
   ("with personalisation off, For You is not personal"). Same failure on `origin/main`:
   `Tests  1 failed | 118 passed (119)`.
3. Ask module tests (not part of the package's `test`): pass, `Tests  79 passed (79)`.
4. API going-out, trending and places contract files alone: pass, `Tests  17 passed (17)`.
5. `run-sql-tests.sh supabase/tests` on a freshly built database: `total 3825 checks, 1 failed, 1 files with problems`.
   The one is 015 check 14, a known failure on private test databases. 001 coverage passes.

## Self-check against the brief
- Default search has no `other`, `coworking_space` or `business_center`, with and without a name: true,
  `apps/api/test/contract/going-out.test.ts` seeds one of each.
- `category=other` returns everyday places: true, same file.
- Venue claim search still finds an everyday place: true, same file (`scope=all`).
- `/search` and `/feeds/:feed` never return one by default, curated collections too: true,
  `packages/ranking/test/db/going-out.test.ts` (tests the ranking client that both routes call).
- Trending never lists one: true, new case in `packages/ranking/test/db/trending.test.ts`.
- Tilly draws none: true, `apps/api/src/modules/ask/test/going-out.test.ts`.
- Core list and SQL rule agree for every category and the office types: true, API going-out contract test.
- Web Explore offers "Everyday", off by default: true, `places-explore.test.tsx`.
- Hand-over says finished and is committed: this file.

## Known limits
- Gyms and sports clubs (wellness), markets (family), libraries (culture) and conference or banquet venues (business)
  still count as going out.
- I also treat `coworking`, `business_centre` and spaced spellings ("business center") as offices.
- "Everyday" means everything that is not going out, so it includes those offices.
- Searching a shop by name finds nothing unless "Everyday" is picked. The web search page has no such chip;
  web Explore and the mobile filter sheet do.
- Friends' Takes on everyday places no longer show in the friends feed row.
- Staff cannot put an everyday place on Trending.
- If Tilly finds only everyday places, the message says the place "isn't listed any more", which reads oddly.
- Meaning-based search still looks at a fixed number of nearest matches before the filter, so it may return fewer.

## What is left or risky
- **Release order:** database migration first, then API, then web. The API calls the new SQL function, and an older
  API would reject the venue search's `scope`.
- **Main is red** on the tests above before this branch. Whoever owns main needs to fix them; I did not.
- **ps14:** after merging a new `ranking.feed`, re-run `packages/ranking/test/db/going-out.test.ts`.
- **Seen feed:** if it should hide everyday places too, add `private.is_going_out(...)` to the place query in
  `apps/api/src/modules/seen/feed.ts`.
- The public database functions `places_pins` and `place_category_counts` still include everyday places.
- My first full test run rebuilt the shared `tonightly_api_test` database (8 Dec, 20:43). A sibling session's API run
  at that time may have been disturbed; re-run it if it failed oddly. Later runs used my own databases.

## Founder said
nothing

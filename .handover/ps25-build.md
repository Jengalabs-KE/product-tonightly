Status: finished
Model and effort I ran as: opus, medium

What I did: Wrote the method (docs/product/23) and a pure rules module (apps/api/src/modules/freshness). Events now drop at start time in GET /events, search, every feed and Tilly; Takes older than 90 days leave the feeds; places, events and feeds take an optional areaId; new public GET /areas.
Web and mobile place pages say "Checked <date>" (a check by a person), "Not checked yet · seen in a source <date>" (lastSeen only, never called a check) or "Not checked yet".
One migration redefines ranking.event_pool, ranking.feed and ranking.search, plus three small helpers.

Files changed:
- docs/product/23-freshness-and-area.md (new)
- apps/api/src/modules/freshness/rules.ts, routes.ts, vitest.config.ts, test/rules.test.ts (new)
- apps/api/src/modules/places/routes.ts (listEvents window from eventWindow; areaId on GET /places and GET /events)
- apps/api/src/modules/places/discovery.ts (one line: areaId into the feed)
- apps/api/src/modules/ask/catalog.ts (Tilly: suggestFrom lower bound, started events filtered out)
- apps/api/src/app.ts (wiring)
- apps/api/test/contract/ps25-freshness-area.test.ts (new, database)
- packages/contracts/src/places.ts (areaId on PlaceSearchQuery and EventListQuery; AreaListQuery, Area, AreaList)
- packages/contracts/src/discovery.ts (areaId on FeedQuery)
- packages/contracts/src/routes.ts (wiring: listAreas)
- packages/contracts/test/ps25-area.test.ts (new)
- packages/ranking/src/types.ts, packages/ranking/src/client.ts (FeedRequest.areaId → area_id)
- packages/ranking/test/ps25-freshness-area.test.ts (new)
- packages/ranking/sql-tests/ps25_001_freshness_test.sql (new, database)
- supabase/migrations/20261209092500_ps25_freshness.sql (new)
- apps/web/src/consumer/components/cards.tsx (placeChecked, PlaceCheckedLine)
- apps/web/app/(consumer)/places/[placeId]/[[...slug]]/page.tsx (uses PlaceCheckedLine; was FreshLine on lastVerified ?? lastSeen, which called a lastSeen date "Checked")
- apps/web/src/consumer/test/place-checked.test.ts (new)
- apps/mobile/src/features/place/PlaceScreen.tsx (freshnessLine)
- apps/mobile/src/features/place/__tests__/freshness.test.ts (new)

Wiring files touched: apps/api/src/app.ts (mount areaHandlers), packages/contracts/src/routes.ts (listAreas route), supabase/migrations/20261209092500_ps25_freshness.sql (new migration). packages/contracts/src/index.ts not touched (already exports places and discovery).

SQL functions redefined, and what each was copied from:
- ranking.event_pool: copied from 20261201120200_b25_03_feeds.sql; only change `coalesce(ends_at, starts_at + 3h) > from_t` → `starts_at >= from_t`.
- ranking.feed: copied whole from 20261207120600_pex31_for_you_consent.sql (the newest definition on base cee1bae). Changes: Takes capped at 90 days (For You friends signal was 180 days; Friends main list, where a friend's reaction could lift any old Take; collection quote had no limit); optional area_id narrows every feed branch.
- ranking.search: copied whole from 20261201120100_b25_02_search.sql. Changes: with no `from`, events must start at or after the moment asked about (was at − 3 hours); with `from`, the old "on during the range" meaning; the time window now also applies to meaning-search candidates (they had none). A diff against the original shows only these lines.
- New: ranking.take_max_age() (90 days), ranking.feed_areas(ctx, req), ranking.in_area(area, areas); execute revoked from public, anon, authenticated.

Tests run and result:
- pnpm --filter @tonightly/api exec vitest run --config src/modules/freshness/vitest.config.ts: pass. "Test Files  1 passed (1) / Tests  18 passed (18)"
- pnpm --filter @tonightly/contracts exec vitest run: pass. "Test Files  4 passed (4) / Tests  32 passed (32)"
- pnpm --filter @tonightly/ranking exec vitest run: pass. "Test Files  13 passed (13) / Tests  259 passed (259)" (needs `pnpm --filter @tonightly/geo run build` first in a fresh checkout)
- pnpm --filter @tonightly/web exec vitest run: pass. "Test Files  42 passed (42) / Tests  707 passed (707)"
- pnpm --filter @tonightly/mobile exec vitest run src/features/place/__tests__/: pass. "Test Files  2 passed (2) / Tests  16 passed (16)"
- API route-table and coverage tests (database-free, run with a scratch config including test/route-table.test.ts, test/coverage.test.ts, src/modules/ask/test/level1.test.ts): pass. "Test Files  3 passed (3) / Tests  25 passed (25)"
- typecheck: contracts, ranking, api, web, mobile: all Done, no errors.
- lint: contracts, ranking, api, web, mobile: all Done, no errors.
- Build note: `pnpm install --frozen-lockfile` stopped on ignored build scripts (esbuild, sharp) but installed everything; turbo could not spawn tasks here ("Exec format error"), so workspace packages were built with `pnpm --filter "@tonightly/web^..." --filter "@tonightly/mobile^..." run build`.

Database tests for the batched gate:
- packages/ranking/sql-tests/ps25_001_freshness_test.sql: `bash packages/ranking/scripts/run-sql-tests.sh` (on the server, against tonightly_b25 with this migration applied)
- apps/api/test/contract/ps25-freshness-area.test.ts: `pnpm --filter @tonightly/api exec vitest run test/contract/ps25-freshness-area.test.ts` (the API's database config)
- Also worth re-running for the redefined functions: packages/ranking/sql-tests/b25_002_privacy_test.sql and b25_003_docs_test.sql (same runner), apps/api/test/contract/places-approvals-system.test.ts, and apps/api/src/modules/ask/test/catalog-search.test.ts and find-things.test.ts (`pnpm --filter @tonightly/api exec vitest run --config src/modules/ask/vitest.config.ts`).

Self-check against the brief:
- An event that started one minute ago is not current; one starting in one minute is: freshness unit test "an event starting in one minute is current; one that started one minute ago is not" (passes).
- listEvents, search, feeds and Tilly use the start-time rule, and an explicit range is still honoured: unit tests on eventWindow and suggestFrom, plus source checks that listEvents uses eventWindow and catalog uses suggestFrom/isEventCurrent; ranking client test sends no `from` by default and passes an explicit range unchanged; SQL test checks event_pool, the business feed, search by browse and by words, and search with an explicit `from`; API test checks GET /events both ways.
- A Take of 89 days is current and 91 is not, and the place page list is unaffected: unit test (89/91 days; place_page, ratings, own_profile, export surfaces unaffected); SQL test (Friends feed shows the 89-day Take, not the 91-day one even with a fresh friend reaction; both rows still live in public.takes).
- areaId narrows places, events and feeds, and leaving it out changes nothing: contracts unit test (accepted, optional, must be an ID); ranking unit test (area_id sent only when asked); API test (GET /places, GET /events); SQL test (business feed, nearby, Friends; another city's area gives nothing).
- GET /areas returns the city's areas: contracts unit test (public GET /areas, Nairobi default, id/name/slug); API test (Westlands, Kilimani, Karen in Nairobi; unknown city empty). The three are in the B08 seed.
- Web and mobile place pages show "Checked <date>" or "Not checked yet": web test place-checked.test.ts (5 tests) and mobile test freshness.test.ts (4 tests), both passing, including the time zone and "a lastSeen date is never called a check".
- The method doc exists and matches the code's numbers: freshness unit test reads docs/product/23 and the migration and asserts 90 days, the event_pool and search lines; constants asserted.
- The hand-over lists the database tests, says Status: finished and is pushed: this file.

Known limits:
- Database tests are written, not run (no database here). They are the first real run of the redefined SQL.
- No feed or row pushes user photos today, so the photo rule lives in the rules module (isPhotoCurrent) and the doc, with no SQL to change yet. Whoever adds photos to a feed must use ranking.take_max_age() and skip venue/partner photos.
- Place pages use Nairobi's time zone: the place API does not return its city's time zone yet.
- An event with no place has no area, so it is hidden when an area is chosen (assumption 5 in the doc).
- Friends' lists have no area and are left out of the Friends feed when an area is chosen.
- Good-for evidence quotes (pbp41) and trending inputs were not changed; they are not feeds of Takes as cards. Check them against the 90-day rule if they ever show Take text in a feed.
- The area switcher on screen is not built (waits for prototype v3, P4.3), as the brief says.
- STATUS.md not updated: it is outside this part's file list.

What is left or risky:
- Two existing mobile tests outside this part's files still expect the old wording and now fail (checked: 2 failed, the rest of those files pass). Exact changes:
  1. apps/mobile/src/ui/__tests__/screens.test.tsx line 136: `screen.findByText("Details checked 3 days ago")` → `screen.findByText("Checked 1 Dec 2026")` (the test clock is 2026-12-04T15:00Z; the fixture's check is 3 days earlier, 1 Dec in Nairobi). Then refresh apps/mobile/src/ui/__tests__/__snapshots__/screens.test.tsx.snap (lines 815 and 900: "Details checked 3 days ago" → "Checked 1 Dec 2026"), or run that file once with `vitest -u`.
  2. apps/mobile/src/features/explore/__tests__/screens.test.tsx line 416: `/^Details checked 3 days ago/` → `/^Checked \d{1,2} [A-Z][a-z]{2} \d{4}$/` (that test uses the real clock).
- End-to-end specs outside the file list (not run here): apps/mobile/src/features/explore/e2e/f03-place-page.yaml line 28 → `assertVisible: "Checked .*|Not checked yet.*"`; apps/web/src/consumer/e2e/specs/f03-place-page.spec.ts line 18 → `/Checked .+|Not checked yet/` (the place line no longer says "ago").
- Merge risk: ps30 also edits catalog.ts and discovery.ts. My changes there are 1 import + 8 lines (catalog) and 1 line (discovery).
- Behaviour change to note: feeds that used to show events still running (started up to 3 hours ago, or until their end) no longer do; "Events tonight" opened at, say, 22:00 no longer shows a 21:00 gig. This is the brief's rule.

## Founder said
nothing

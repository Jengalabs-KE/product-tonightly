Status: finished
Model and effort I ran as: Opus 5.5, medium
What I did: Explore on web and phone has one-tap chips (Open now, Within 2 km, Under KSh 2,500, Rated 4+) and four vibe chips (Date night, Chill, With friends, Quick bite). The server does the filtering through GET /search. The phone Take composer offers the four vibe tags first, and the place page on web and phone shows the vibe tags that the place's live Takes carry.
Files changed:
- supabase/migrations/20261209120000_pt26_vibe_tags.sql (new)
- packages/contracts/src/discovery.ts, packages/contracts/src/places.ts, packages/contracts/test/vibes.test.ts (new)
- packages/ranking/src/client.ts, packages/ranking/src/types.ts, packages/ranking/test/chips.test.ts (new), packages/ranking/test/db/chips.test.ts (new)
- apps/api/src/modules/places/discovery.ts, apps/api/src/modules/places/routes.ts, apps/api/src/modules/takes/test/vibes.test.ts (new)
- apps/web/app/(consumer)/explore/chips.ts (new), chips.test.tsx (new), places-explore.tsx, places-explore.test.tsx (comment only), __snapshots__/explore-before-*.html (6 files: the chip row is added, nothing else changed)
- apps/web/app/(consumer)/_lib/Vibes.tsx (new), apps/web/app/(consumer)/places/[placeId]/[[...slug]]/page.tsx, vibes.test.tsx (new)
- apps/mobile/src/features/explore/ExploreScreen.tsx, components/QuickChips.tsx (new), components/FiltersSheet.tsx (count only), hub/feeds.ts, __tests__/chips.test.ts (new), __tests__/screens.test.tsx, __tests__/hubFake.ts
- apps/mobile/src/features/place/PlaceScreen.tsx, place/Vibes.tsx (new)
- apps/mobile/src/features/takes/model.ts, takes/Composer.tsx, takes/__tests__/vibes.test.ts (new)
Wiring files touched:
- packages/contracts/src/discovery.ts: adds VIBE_TAGS, VibeSlug, GOING_OUT_CATEGORIES, and the optional `vibes` field on SearchQuery. Added only.
- packages/contracts/src/places.ts: adds the optional `vibes` field on Place. Added only.
Tests run and result (no database, run in this container):
- pnpm install --frozen-lockfile: pass.
- `pnpm turbo run ...` cannot start tasks in this container ("Exec format error" when turbo spawns). So I ran each package's own lint and typecheck scripts directly, after building the workspace packages they need (geo, fixtures, huddle-engine, analytics, ui-web, payments) with `pnpm --filter ... run build`.
- packages/contracts: lint pass, typecheck pass; `npx vitest run`: "Test Files  4 passed (4)", "Tests  31 passed (31)".
- packages/ranking: lint pass, typecheck pass; `npx vitest run`: "Test Files  13 passed (13)", "Tests  257 passed (257)".
- apps/api: lint pass, typecheck pass. Its tests need a database (see below).
- apps/web: lint pass, typecheck pass; explore, places and _lib tests: "Test Files  8 passed (8)", "Tests  159 passed (159)"; whole web suite: "Test Files  43 passed (43)", "Tests  718 passed (718)".
- apps/mobile: lint pass, typecheck pass; explore, place and takes tests: "Test Files  10 passed (10)", "Tests  158 passed (158)".
- Whole phone suite (more than this part needs): "Test Files  3 failed | 60 passed (63)". The failures are explained under "What is left or risky". After my last fix, 3 snapshot tests fail because of this change, plus 1 test that already failed on the base commit.
For the batched server gate (database tests I wrote and did not run):
- packages/ranking/test/db/chips.test.ts. Run it with the other ranking database tests (needs the tonightly_b25 database loaded with this branch's migrations): `pnpm --filter @tonightly/ranking test:db -- test/db/chips.test.ts`. It covers each chip narrowing; chips combined meaning all of them; unknown hours, price or rating never passing; no chip mix returning an everyday place; vibes counting only live Takes and going when the last one goes.
- apps/api/src/modules/takes/test/vibes.test.ts. Run from apps/api: `npx vitest run --config src/modules/takes/vitest.config.ts src/modules/takes/test/vibes.test.ts`. It covers: the four tags are shared; a vibe on a Take shows on GET /places/:id; it goes when the last live Take with it is deleted or removed; a venue-added tag is not shown; GET /search?vibes=... returns only places whose live Takes carry every vibe asked for; an unknown vibe gets a 400.
- The migration itself (supabase/migrations/20261209120000_pt26_vibe_tags.sql) is first applied by those runs. Also run the existing ranking database tests (`pnpm --filter @tonightly/ranking test:db`), because the migration replaces ranking.search.
Self-check against the brief:
- Each of the four chips narrows the results; two or more together mean all of them. All chips go in one GET /search request. Unit tests check the query each app builds: web chips.test.tsx ("each chip adds its own filter", "two or more chips go in one search") and phone __tests__/chips.test.ts. The database test checks each chip alone and in combination (ranking db/chips.test.ts).
- Open now leaves out unknown hours; price and rating leave out places with no price or no rating. Open now and price already did this in ranking.search (an unknown value never passes). The rating filter now uses the rating people see (at least ratings.min_takes_for_number Takes), so a place with no rating is left out. Tested in db/chips.test.ts.
- No filter combination returns an everyday place by default. Both apps send the going-out categories (every category but "other") when no kind is picked. The web list without chips also drops everyday places unless the person searched by name. db/chips.test.ts tries all 32 chip combinations; web chips.test.tsx and phone chips.test.ts check the query.
- A person can put a vibe tag on a Take; it shows on the place page; it goes when the last live Take with it goes. The four vibe tags are existing shared tags, so the Takes API accepts them unchanged. b30's trigger keeps place_tags in step with live Takes, and getPlace now returns `vibes`. Tests: apps/api takes/test/vibes.test.ts (database), the composer model test (takes/__tests__/vibes.test.ts), and place page tests on web (places/.../vibes.test.tsx) and phone (screens.test.tsx "shows the vibe tags its live Takes carry").
- Choosing a vibe chip returns only places whose live Takes carry that tag. The new ranking.search filter `vibes` reads place_tags with origin 'takes' live. Tags added by a venue or by extraction do not count. Tested in db/chips.test.ts and the API vibes.test.ts.
- No match shows an empty state with a one-tap clear. Web: "Nothing matches all of that." with a Clear filters link (chips.test.tsx). Phone: the existing empty state with "Clear search and filters", and a "Clear filters" chip in the chip row (screens.test.tsx).
- Existing search callers get the same results when no new filter is sent. Web Explore with no chip still calls GET /places with exactly the same query (existing places-explore tests pass; the saved markup differs only by the new chip row). The ranking client sends no `vibes` key when none is on (ranking/test/chips.test.ts). The SQL is copied unchanged apart from the vibes filter and the rating rule.
- The hand-over lists the database tests owed, says Status: finished, and is pushed: yes.
Brief items, and what changed from them:
- The architecture note from the solution architect round (plan/19 R1) is not in the repo yet. That round is planned for Thu 10 Dec, and I found nothing under plan/ or docs/. So nothing in this build was changed to follow it.
- The four vibe tags reuse existing shared tags (no twins): date night is `good-for-dates`, then `chill`, `with-friends` and `quick-bite`. The apps show "Date night" for good-for-dates through VIBE_TAGS. The tag label in the database ("Good for dates") is unchanged, because web and phone search use it.
- The migration date 20261209120000 sorts after every migration on this branch (the newest before it is 20261208123000). Nothing is out of order.
- The web has no Take composer, so step 2.2 is phone only, as the brief says.
Known limits:
- Distance on the web is measured from the picked area's centre, or the city centre. The web never uses the person's own position. On the phone it is measured from the point Explore already uses (the device with consent, or the picked area).
- The price chip is "Under KSh 2,500 a head" (price_per_head_minor), the same as the phone filters sheet. A place with only a price band and no per-head price is left out by it.
- Rated 4+ needs at least 5 live Takes (ratings.min_takes_for_number), so few places pass it at launch. This is by design (no rating means no match).
- Going-out only is applied by the Explore callers. ranking.search still returns everyday places to a caller that sends no categories, so other callers keep the same results. Moving that default into the engine is for the F2 build.
- Phone vibe chips do not survive an app restart. Phone Explore filters were never kept across restarts, and the brief asks for reload survival on the web only.
What is left or risky:
- Snapshot updates owed outside this part's paths. Three phone snapshot tests now differ because of the intended UI change, and their snapshot files are outside "Files this part may touch":
  - src/ui/__tests__/screens.test.tsx "Explore": the new Quick filters chip row is added, nothing else.
  - src/features/me/__tests__/reskin.test.tsx "Write a Take" and "Take after a plan": "Chill" now comes before "Delicious" in the tag row, nothing else.
  Someone allowed to touch those paths should run, from apps/mobile: `npx vitest run src/ui/__tests__/screens.test.tsx src/features/me/__tests__/reskin.test.tsx -u` and commit the two snapshot files.
- Failure that is not mine: src/features/plan/__tests__/sheet.test.tsx "Message them on WhatsApp opens the written message..." also fails on the base commit 9c124f4 (checked by putting the base phone sources back).
- ranking.search is replaced as a whole function (copied from b25_02 plus the two changes). If pt23 or pt24 also replace ranking.search in their own migrations, the one applied last wins. The merge must combine them by hand. The diff against b25_02 is small and marked "pt26" in the SQL.
- The rating filter now uses the shown rating, not the quality score. The only caller sending minRating is the phone's "Rated 4 or more on Plansy", which already meant the shown rating.

## Founder said
nothing

# Review: plfeeds, round 2

Branch `oracle/plfeeds` (7ed32d7) against `main` at 3b27c1240. Round 2 reads only the fix diff since round 1 (945dde0..7ed32d7: fix1, merged by fix1c, and fix1c), plus a quick look at the seed part that landed in the same window.
Reviewer: a fresh server session, headless on API credits, Opus 5.5, effort high. Report only; nothing fixed.

Round: 2
Findings: 3
Blockers: 0
Majors: 0
1. [minor] ops/collections/README.md:33 An event collection needs items stored as `{"event_id": "..."}`, but that shape is written down only in the new migration's header (supabase/migrations/20261204130000_plfeeds_event_collections.sql:1-7). The ops README says only "items in the order the prefer rules give", the seed loader writes `items = []`, and no console code writes `curated_collections` yet, so a curator could store an event's ID as `place_id` and #7 and #12 would stay hidden. The builder disclosed this. Fix: say in step 4 of the README that a place item is `{"place_id": ...}` and an event item is `{"event_id": ...}`, and use the same shape when the console's collection editor is built.
2. [minor] supabase/migrations/20261204130000_plfeeds_event_collections.sql:370 (and :427) A collection's events run from now to `'infinity'`, so "Live music this week" lists any upcoming date a curator left in it, including events weeks away. The toml `must` rule says "starts within the next 7 days". The builder disclosed this. Fix: keep it a curator rule and have `opscheck` flag it, or give the collection a window (for example from `ops.collection_definitions` once a migration adopts it) and pass it to `event_pool` instead of `'infinity'`.
3. [low] supabase/migrations/20261204130000_plfeeds_event_collections.sql:365 Event items are de-duplicated before counting (line 369) but place items are not, so a collection holding the same place twice says "2 places" and opens to one. This was already true before the fix (the old branch counted `count(pp.p)` the same way). Fix: `select distinct` the place items as is now done for events.
Tests: pass
Verdict: minors only

## Round 1 was earned (decision 144 (6)); this round checks the fixes

- Definition of done: the fix1c brief has "Done when" lines with a test named for each edge case, and the original Done-when lines are in this brief.
- Full tests and lint: fix1c ran mobile test, typecheck and lint, and ranking test, typecheck, lint, test:db and test:sql, all through the heavy gate, and pasted the count lines (mobile 431, ranking 85, db 43, sql 130 checks). It reported a first mobile run that timed out under load, then a clean full rerun.
- Self-check against the brief, with known limits: present, line by line, and honest. Both minors above are taken from its own known limits.

## Earlier findings

| Round 1 finding | Fixed? | Test |
| --- | --- | --- |
| 1 major: "Follow your crew" missing when there are no trusted Takes | Yes. `loadFeed` (apps/mobile/src/features/explore/hub/feeds.ts:71-74) asks `GET /me/following` when friends page 0 is empty with no cold start; zero users gives `no_follows`; a failed check is not read as "nobody" (lines 84-90, `followsNobody`). The test fake now answers like the real route (cold start only with trusted Takes) and serves `/me/following`. | feeds.test.ts "follows nobody and no trusted Takes…", "follows someone but nothing is posted…"; feedsScreens.test.tsx "follows nobody and the route sends no trusted Takes…", "follows someone, nothing posted yet…"; the Seen tab is covered by screens.test.tsx "Seen starts people who follow nobody with Follow your crew", which now runs against the route-shaped fake. |
| 2 major: event collections never come back | Yes. New migration 20261204130000 restates `ranking.feed` and changes only the collections branch (I diffed it against 20261201120200: the only other change is the header). Event items are read through `ranking.event_pool`, so hard limits, cancelled, past, hidden listings and non-live venues all apply. The list counts events and hides a collection with nothing left. Opening one returns its events, and places too for a mixed one. The phone keeps `places: 0` cards that have events and says "4 events". | packages/ranking/test/db/feeds.test.ts "collections of events" (4 tests: upcoming only with past, cancelled, hidden and duplicate items; mixed and place-only unchanged; unpublished, empty and all-past hidden; an 18+ event hidden from a minor). Mobile: feeds.test.ts and feedsScreens.test.tsx collection cases. |

Minors 3 to 8 from round 1 are untouched, as the fix briefs said. They are already recorded and are not repeated here.

## What the fix might have broken: checked

- No other migration, on this branch, at 3b27c1240 or on today's origin/main (9ee843f), defines `ranking.feed`, so restating the whole body drops nobody's change. The risk the builder named still holds for future branches that redefine it.
- Place-only collections: same score, `parts = {places: n}`, same display, no `events` key (also tested). The open query's place list now leaves out items that carry a valid `event_id`, which changes nothing for place items.
- Odd items: an item with both IDs is an event in the list and in the open view (consistent). A bad `event_id` falls back to `place_id` in both. A non-array `items` stays hidden.
- The extra `/me/following` call runs only for friends, page 0, empty, with no cold start. Rate-limited or failed calls fall back to the quiet text.
- `ListItem.events` is set by the only list builder (`hub/cards.ts`); typecheck passes.
- Files: every path fix1c changed is on its allowed list (mobile tonight/explore, supabase/migrations, packages/ranking/test, its hand-over, and fix1's hand-over from the merge).

## Checks I ran (server, branch as it is at 7ed32d7)

- `pnpm install --frozen-lockfile` (the ignored-builds message is expected).
- Through the heavy gate: `pnpm turbo run lint typecheck test --filter='...[3b27c1240]'` (scope: mobile, ranking): Tasks 10 successful, 10 total. Ranking: Test Files 8 passed (8), Tests 85 passed (85). Mobile: Test Files 24 passed (24), Tests 431 passed (431). Lint and typecheck pass for both.
- Own database `tonightly_b25_rev2`, built fresh with every migration (`db-create.sh --fresh`, ending "applying 20261204130000_plfeeds_event_collections.sql … up to date"). Through the heavy gate, `pnpm test:db`: Test Files 5 passed (5), Tests 43 passed (43). `run-sql-tests.sh`: total 130 checks, 0 failed, 0 files with problems. Database dropped afterwards.
- `python3 -m unittest discover -s ops/tools/tests`: OK (6 real-Postgres tests skipped: no Postgres server program on this host). `opscheck.py validate`: OK, 8 data files, 0 problems.
- No CI was run (rule 11). No API route test: `apps/api` was not changed, and turbo's filter does not put it in scope. The database tests call the ranking client that the route passes rows through.

## Done when, line by line

- Each of the five feeds loads from the route with its own title (test per feed): holds (unchanged since round 1; round 1's low 6 on the "Seen by friends" title stands).
- Explore lists only published collections and opens one to its places or events (test): now holds on the real route too (database tests above, mobile tests against the route-shaped fake).
- Empty state per feed, error with retry per feed (test each): holds; the empty-state tests now set "follows someone", so they test the quiet state the real route gives.
- Friends' picks with no friends shows "follow your crew", not an error (test): now holds with and without trusted Takes, on the feed screen and on Seen.
- Rule lines (fix1 and fix1c briefs): zero spend, made-up data only ("Made-up" events and people in the tests), no apps/api or packages/ranking/src edits, only published, non-empty collections, no redesign, minors left alone. All hold. No `main` change, no secrets, no hard-coded paths, no AI vendor name in code or commits.

Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high

What I did: The five feeds and the collections now load only from `GET /feeds/:feed` through the shared typed client (the old fallback built from `GET /places` and `GET /events` is gone for feeds).
Each feed screen, row and section has loading, empty, error-with-retry and "coming soon" states, and Tonight, Explore and every feed screen pull to refresh in place.
Friends' picks with no follows shows "Follow your crew"; collections open by ID and an unpublished or empty one is dropped.

Files changed:
- apps/mobile/src/features/explore/hub/feeds.ts (loadFeed through typed `getFeed`, "none" when the route is missing, collection guard; basic feed code removed, basic search kept)
- apps/mobile/src/features/explore/hub/refresh.tsx (new: pull to refresh provider)
- apps/mobile/src/features/explore/hub/useHub.ts (useAsync reloads in place on a pull, `refreshError`)
- apps/mobile/src/features/explore/hub/nav.ts (a collection always opens by `collectionId`)
- apps/mobile/src/features/explore/hub/routes.ts (getFeed removed from the side-route list; it is in contracts)
- apps/mobile/src/features/explore/FeedScreen.tsx (empty text per feed, Follow your crew, collection states, pull, refresh notice)
- apps/mobile/src/features/explore/ExploreScreen.tsx (row empty states, pull, 12 collections in the row)
- apps/mobile/src/features/explore/components/Parts.tsx (FollowCrew, RowEmpty)
- apps/mobile/src/features/tonight/TonightScreen.tsx (pull, Right now empty line, Seen with Follow your crew)
- apps/mobile/src/features/explore/README.md
- Tests: explore/__tests__/feedsScreens.test.tsx (new, 29), explore/__tests__/refresh.test.tsx (new, 6), explore/__tests__/feeds.test.ts and screens.test.tsx (6 old fallback tests replaced or removed), explore/__tests__/hubFake.ts (collections, friends, per-feed empty/error)
- .handover/plfeeds-mobile.md

Tests run and result (apps/mobile; the shared packages' `dist` had to be built first with `pnpm build` in analytics, fixtures, geo and huddle-engine; it is gitignored):
- pnpm --filter @tonightly/mobile typecheck: pass (`tsc --noEmit && tsc -p tsconfig.node.json`, no errors)
- pnpm --filter @tonightly/mobile lint: pass (`eslint .`, no output after the command line)
- pnpm --filter @tonightly/mobile test: pass
    Test Files  24 passed (24)
         Tests  427 passed (427)
  (base before my change: 22 files, 391 tests, all passing)
- Only @tonightly/mobile changed; apps/api and packages/ranking untouched.

Self-check against the brief:
- Each of the five feeds loads from the route with its own title: `feedsScreens.test.tsx` "%s loads from GET /feeds/%s with its own title" runs for events_tonight, this_weekend, new_this_week, right_now and friends: the screen shows the title from FEED_META ("Events tonight", "This weekend", "New this week", "Right now", "Seen by friends") and the fake records `GET /feeds/<feed>`. Also "Tonight reads Events tonight, Right now and New this week from the route, and Seen reads friends" and "Explore reads This weekend and the collections row from the route". The fake answers on the route's wire shape and the test client has response checking on, so a shape the contract rejects fails the test.
- Explore lists only published collections and opens one to its places or events: "Explore lists only the published collections that have places" (the route is made to leak an unpublished and an empty collection; neither shows, only collection cards show, no venues); "opening a collection asks the route for that collection and lists its places" (href has `collectionId` and no occasion; the page queries that ID; a place opens its page); "a collection of events opens to its events"; "a collection the route has nothing for says it is not available, with no placeholder venues". I mutation-checked the first by removing the guard: it failed.
- A feed that returns nothing shows its empty state: "%s shows its empty state" for all five (feed screen), "Tonight and Explore rows say so under their title instead of vanishing", "a feed the route does not have says it is coming soon" (and no `/places` or `/events` call is made). A failed call shows the error with retry: "%s shows the error state, and Try again loads it" for all five, "a Tonight row shows the error with Try again, and the other rows still load", "a failed collections call shows the error with Try again". Feed-level logic: feeds.test.ts "when the feed route is missing...", "a failed feed is thrown, and an outage is not mistaken for a missing route".
- Friends' picks with no friends shows "follow your crew", not an error: "the feed screen says Follow your crew, not an error, and Find your crew opens who you follow", "the Seen tab says it too, and still shows trusted locals under it when the route sends some", "with friends followed, the picks show and there is no Follow your crew"; feeds.test.ts "the friends feed with nobody followed carries its cold start".
- Pull to refresh (in the brief's steps): refresh.test.tsx, 6 tests: feed screen in place and spinner stops, a failed pull keeps the list and says so, Tonight, Explore (collections included), a collection page, empty then new list.
- Your tests cover each line above: names listed above.
- Hand-over says finished and is pushed: see the branch.

Known limits:
- The route lists places only. In `supabase/migrations/20261201120200_b25_03_feeds.sql` a curated collection is built from `items[].place_id` joined to the place pool, so the event collections (#7 Live music this week, #12 Big dates in Nairobi) never come back from the route and stay hidden. The phone already shows events in a collection page if the route ever sends them (tested against the fake only). This needs a change in the ranking SQL, which is not mine to edit.
- The collections list returns up to one page; the Explore row asks for 12, the "See all" page for the route's default 20.
- A failed pull on a Tonight or Explore row keeps the old row without a message; the feed screens say "Couldn't refresh". (The Seen section says it.)
- "Friends' picks" has the title "Seen by friends" (existing; the re-skin is plskin's).
- Pull to refresh was tested with react-native-web's RefreshControl replaced by a stand-in that exposes `onRefresh`; the real gesture on a phone is not run here.
- Not run on a device or the web preview. Screenshots under `dev/shots` are from before this change.
- The base had no `dist` for four workspace packages, so mobile tests need `pnpm build` in those first (not a base failure of the code, an environment step).

What is left or risky:
- Event collections in the route (above), listed here as the one feed gap: "collections of events".
- `docs`/`STATUS.md` are not updated (outside this part's files).
- Search still has its basic fallback (not part of this task).

## Founder said
nothing

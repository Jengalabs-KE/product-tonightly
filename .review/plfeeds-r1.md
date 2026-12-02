# Review: plfeeds, round 1

Branch `oracle/plfeeds` (945dde0) against `main` at 3b27c1240. Part hand-over read: `.handover/plfeeds-mobile.md`.
Reviewer: a fresh cloud session, Opus 5.5, effort high. Report only; nothing fixed.

Round: 1
Findings: 8
Blockers: 0
Majors: 2
1. [major] apps/mobile/src/features/explore/FeedScreen.tsx:75 (and apps/mobile/src/features/tonight/TonightScreen.tsx:212) "Follow your crew" shows only when the route sends `coldStart: "no_follows"`, but the real route sets it only when trusted locals' Takes come back (packages/ranking/src/client.ts:268 reads it from the rows; supabase/migrations/20261201120200_b25_03_feeds.sql:503-531 returns no rows when there are no trusted reviewers' Takes in the last 60 days, which is the launch-week case). A person who follows nobody then sees "Your feed is quiet. Your crew hasn't posted yet." on Seen and "Nothing here right now." on the Friends feed screen, not "Follow your crew". The tests miss it because the fake always adds `coldStart: "no_follows"` for friends (apps/mobile/src/features/explore/__tests__/hubFake.ts:135), which the real route never does with zero rows. Fix: make the route say `coldStart: "no_follows"` whenever the viewer follows nobody (for example, the ranking client checks `follows` when the friends feed comes back empty), or have the phone ask `GET /me/following` when the friends feed is empty with no cold start; make the fake answer like the real route and add a test for "follows nobody, no trusted Takes".
2. [major] supabase/migrations/20261201120200_b25_03_feeds.sql:663-676 and 680-698 The collections route builds every curated collection from `items[].place_id` joined to the place pool, so the two event collections (#7 Live music this week, #12 Big dates in Nairobi, ops/collections/README.md) never come back. Explore can show at most 10 of the 12, and "opens one to its places or events" cannot happen on the real route; the passing test "a collection of events opens to its events" runs only against the fake (hubFake.ts:122). The builder disclosed it as a known limit. Fix: the ranking SQL counts and lists event items for curated collections (owner B25/B42), with a route-level test; or Nilay explicitly defers event collections and it goes to OPEN-ITEMS.
3. [minor] apps/mobile/src/features/explore/hub/feeds.ts:66 One 404 "No such endpoint" on any feed marks `getFeed` missing for the whole session, so every feed then says "coming soon" and neither Try again nor pull to refresh can bring it back until the app restarts (a brief bad deploy or proxy 404 is enough). Now that the route is in contracts, treat it as an error with retry, or clear the missing mark on a pull or retry.
4. [minor] apps/mobile/src/features/explore/ExploreScreen.tsx:205 A failed pull on a Tonight or Explore row keeps the old row with no message (FeedRow ignores `refreshError`), while the feed screens and Seen say "Couldn't refresh". Disclosed by the builder. Show the same one-line notice in the row.
5. [minor] apps/mobile/src/features/explore/FeedScreen.tsx:149 (and TonightScreen.tsx:215) "Find your crew" opens `/seen?view=people&list=following`, the list of people you follow, which is empty for exactly this person. Point it at a place to find people (contacts match or people search) when one exists, or name the button for what it opens.
6. [low] apps/mobile/src/features/explore/FeedScreen.tsx:32 The friends feed is titled "Seen by friends", not "Friends' picks" as the goal names it. Disclosed; the re-skin (plskin) owns titles. Align the title or the docs.
7. [low] apps/mobile/src/features/explore/hub/feeds.ts:70 `fromRanking(i as never, now)` hides any drift between the contracts `FeedItem` and the app's own ranking type. Type `fromRanking` against the contracts response instead of casting.
8. [low] apps/mobile/src/features/explore/FeedScreen.tsx:64 A pull drops the later pages at once (the later-pages key carries the pull count), so a long list jumps back to page one while the spinner turns, before the new first page arrives. Keep the later pages until page 0 answers.
Tests: pass
Verdict: fix needed

## Round 1 was earned (decision 144 (6))

- Definition of done: the review brief carries the "Done when" lines with a test asked for each edge case. The build brief itself is not in the repo, so its Rule lines could not be read; I checked the repo `CLAUDE.md` rules and the goal instead.
- Full tests and lint: the builder ran typecheck, lint and the full mobile suite (24 files, 427 tests) and pasted the result lines. Only `@tonightly/mobile` changed, so this is the lean test set rule 11 asks for.
- Self-check against the brief, with known limits: present and honest (it names finding 2 and finding 4 itself).

## Checks I ran (cloud, branch as it is at 945dde0)

- `pnpm install --frozen-lockfile` (installed; it reported ignored build scripts for esbuild and sharp, which did not affect the runs), then `pnpm build` in packages/analytics, fixtures, geo and huddle-engine (their `dist` is not in git).
- `pnpm --filter @tonightly/mobile test`: Test Files 24 passed (24), Tests 427 passed (427).
- `pnpm --filter @tonightly/mobile typecheck`: exit 0.
- `pnpm --filter @tonightly/mobile lint`: exit 0.
- No database tests: nothing under supabase or packages/ranking changed, and this cloud session has no Docker.

## Done when, line by line

- Each of the five feeds loads from the route with its own title (test per feed): holds. `feedsScreens.test.tsx` runs one case per feed and checks the `GET /feeds/<feed>` hit and the title. Friends' title is "Seen by friends" (finding 6).
- Explore lists only published collections and opens one to its places or events (test): places hold, by ID, with tests. Events do not on the real route (finding 2).
- Empty state per feed, error with retry per feed (test each): holds; one case per feed for each.
- Friends' picks with no friends shows "follow your crew", not an error (test): holds only when trusted locals' Takes exist; with none, the real route gives the "quiet" text instead (finding 1). The test passes because the fake differs from the route.
- Tests named in the hand-over: yes.

## Goal and scope

- The feeds no longer fall back to lists built from `GET /places` and `GET /events`; all five feeds and collections go through the typed `getFeed` client. Search keeps its fallback (out of scope, stated).
- Extra beyond the goal: pull to refresh on Tonight, Explore and feed screens. The hand-over says the build brief's steps asked for it; it is tested and its in-place reload logic in `useAsync` looked right (counts loaders per pull, keeps data on a failed pull, ignores loaders that mount after a pull).
- Rules: no `main` changes, no secrets, no real people's data (fixtures say "Made-up"), no hard-coded paths, no vendor name in code or commits.

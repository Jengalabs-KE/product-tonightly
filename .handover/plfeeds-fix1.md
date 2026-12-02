Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed major 1 on the phone: an empty friends feed with no cold start now asks GET /me/following; nobody followed gives "Follow your crew" on Seen and the feed screen. Made the test fake answer like the real route, with tests.
Files changed: apps/mobile/src/features/explore/hub/feeds.ts; explore/__tests__/hubFake.ts, feeds.test.ts, feedsScreens.test.tsx; .handover/plfeeds-fix1.md

| Finding | Change | Test |
|---|---|---|
| 1 major, Follow your crew with no trusted Takes | `loadFeed` (friends, page 0, no items, no coldStart) calls `listFollowing`; zero users sets `coldStart: "no_follows"`; a failed call is not read as "nobody". Fake no longer adds a cold start unless trusted Takes exist, and answers `/me/following`. | feeds.test.ts "follows nobody and no trusted Takes..." and "follows someone but nothing is posted..."; feedsScreens.test.tsx "follows nobody and the route sends no trusted Takes..." and "follows someone, nothing posted yet..." (the old fake test hid the bug; the old empty-state and cold-start tests were adjusted to the real route's behaviour) |
| 2 major, event collections missing from the route | NOT fixed: the fix is in supabase SQL / ranking, outside my files and the brief forbids it. | none |

Tests run and result:
- pnpm --filter @tonightly/mobile test: pass. Test Files 24 passed (24), Tests 431 passed (431)
- pnpm --filter @tonightly/mobile typecheck: pass (exit 0)
- pnpm --filter @tonightly/mobile lint: pass (exit 0)

Self-check against the brief:
- Each blocker and major has a fix and a test or quote: no blockers. Major 1 fixed with tests above. Major 2 cannot be fixed inside the allowed files; stated below. Not met in full.
- No file outside the list changed: only apps/mobile/src/features/explore/** and the hand-over (git diff --stat).
- Hand-over says finished and is pushed.
Known limits: Major 2 open. Minors 3 to 8 left alone as the brief says (none sits on a line I changed). When the follow check fails the screen shows the quiet text, not Follow your crew.
What is left or risky: Major 2: the collections route (supabase/migrations/20261201120200_b25_03_feeds.sql:663-698) drops event collections (#7, #12). Needs Nilay to defer it to OPEN-ITEMS or a later part that may touch the ranking SQL. On the phone, an event collection already shows its events if the route sends them. Also, this part adds one extra GET /me/following call only when the friends feed is empty.

## Founder said
nothing

Status: finished
Model and effort I ran as: claude-sonnet-5-5, medium
What I did: cleared the stuck task folder and merged fix1 (major 1). Fixed major 2: curated collections now list, count and open events as well as places, with database tests.
Taught the phone to keep and word event collections (they arrive with `places: 0` and an `events` count).

Files changed:
- from fix1's merge: .handover/plfeeds-fix1.md, apps/mobile/src/features/explore/{hub/feeds.ts, __tests__/feeds.test.ts, __tests__/feedsScreens.test.tsx, __tests__/hubFake.ts}
- mine: supabase/migrations/20261204130000_plfeeds_event_collections.sql (new), packages/ranking/test/db/feeds.test.ts,
  apps/mobile/src/features/explore/{README.md, components/ItemCard.tsx, hub/cards.ts, hub/feeds.ts, __tests__/feeds.test.ts, __tests__/feedsScreens.test.tsx, __tests__/hubFake.ts}
- .handover/plfeeds-fix1c.md

Wiring files touched: supabase/migrations/20261204130000_plfeeds_event_collections.sql

Task folder: cleared. Before: HEAD 0024f1e, MERGE_HEAD 8211c41, no unstaged edits; the three untracked seed files matched HEAD by hash. Ran `merge --quit` and `reset -q`; the four explore files and fix1's hand-over matched 8211c4182 by hash, then restored and removed them. No commit there; HEAD is still 0024f1e.
`git -C /home/ubuntu/Work/state/wt/plfeeds status --porcelain` prints nothing (checked again at the end):
```
(empty)
```

| Finding | Change | Test |
| --- | --- | --- |
| Major 1: no "Follow your crew" without trusted Takes | fix1's commit 8211c4182, merged as it is. Its diff covers the finding, including the failed follow check, so no test was missing | apps/mobile explore `__tests__/feeds.test.ts`, `__tests__/feedsScreens.test.tsx` |
| Major 2: event collections never come back | New migration replaces `ranking.feed`; only the `collections` branch differs from 20261201120200 (checked with a file diff). An item with `event_id` is an event, read through `ranking.event_pool` (hard limits, no past or cancelled, live listings and venues only). Phone counts "N events" and no longer drops `places: 0` cards that have events | packages/ranking `test/db/feeds.test.ts` "collections of events" (4 tests); the two mobile files above |

Tests run and result (all through the heavy gate):
- ranking test: pass. `Test Files 8 passed (8)`, `Tests 85 passed (85)`
- ranking test:db (own database tonightly_b25_fix1c, created fresh): pass. `Test Files 5 passed (5)`, `Tests 43 passed (43)`
- ranking test:sql: pass. `total 130 checks, 0 failed, 0 files with problems`
- ranking typecheck, lint: pass (`Done`)
- mobile test: pass on the full rerun. `Test Files 24 passed (24)`, `Tests 431 passed (431)`
  - The first run, alongside the ranking tests, hit the 10 minute limit with 4 slow failures (2 in explore feedsScreens, 2 in ask screen). Server load was above 20. The two feed files then passed alone (`Tests 49 passed (49)`), and the full suite passed.
- mobile typecheck, lint: pass (`Done`)

Self-check against the brief:
- Follows nobody, no trusted Takes, sees "Follow your crew": yes (fix1's tests in both files).
- Follows someone with nothing posted sees the quiet state; failed follow check not read as nobody: yes (same files).
- Published event collections are listed and open to their events: yes (database test; mixed collection too).
- Unpublished or all-past collections stay hidden; place collections unchanged: yes (database test; a place card keeps `parts = {places: n}` and has no `events` key).
- Task folder clean with seed files intact: yes (see above).
- No file outside the list except fix1's hand-over: yes. `git diff --stat oracle/plfeeds...HEAD` before this hand-over commit:
```
 .handover/plfeeds-fix1.md                          |  24 +
 .handover/plfeeds-fix1c.md                         |   5 +
 apps/mobile/src/features/explore/README.md         |   8 +-
 .../src/features/explore/__tests__/feeds.test.ts   |  25 +-
 .../explore/__tests__/feedsScreens.test.tsx        |  29 +-
 .../src/features/explore/__tests__/hubFake.ts      |  13 +-
 .../src/features/explore/components/ItemCard.tsx   |   6 +-
 apps/mobile/src/features/explore/hub/cards.ts      |  12 +-
 apps/mobile/src/features/explore/hub/feeds.ts      |  21 +-
 packages/ranking/test/db/feeds.test.ts             |  88 +++
 .../20261204130000_plfeeds_event_collections.sql   | 716 +++++++++++++++++++++
 11 files changed, 925 insertions(+), 22 deletions(-)
```
- Status finished and committed: yes.

Known limits:
- An event item must be stored as `{"event_id": "..."}`. ops/collections text and tooling speak of `items[{place_id}]` only (outside my files).
- An event collection shows every upcoming date. "Live music this week" is not cut to 7 days by the route; the curator keeps it to this week.
- Members' own public lists still open to their places only, as before.
- For You's list cards still count curated places only, so event-only collections do not appear there.
- The database tests call the ranking client, not the HTTP route.

What is left or risky:
- The migration restates the whole of `ranking.feed`. Any other branch that redefines it must start from this body, or the later timestamp wins and drops the other change.
- Minors 3 to 8 are untouched.

## Founder said
nothing

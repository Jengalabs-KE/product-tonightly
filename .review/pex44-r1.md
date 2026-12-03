Round: 1
Findings: 4
Blockers: 0
Majors: 2
1. [major] apps/api/src/modules/ask/catalog.ts:467 The live seam cuts to 8 cards before the finder's own hard-limit check, and it does not drop what the finder drops (diet not confirmed, no-alcohol at a drinks venue, under 18 at a drinks venue, sold-out and postponed events). The older path checked up to 30 records. A vegan, halal or no-alcohol Ask with a time can now get "I couldn't find ..." while fitting places exist. Fix: apply `checkPlace` and `checkEvent` with `opts.limits` inside `things()` before the cut (as the fixture tool does), and count them in `leftOut.hard_limit`.
2. [major] apps/api/src/modules/ask/catalog.ts:491 "With kids" and "outdoors" are checked only on the first 40 places of a city-wide search. `toExploreRequest` strips `kids` and `family` from the categories (services/agents/src/finder/query.ts:223), so the search itself is no longer narrowed. The spec's worked Ask ("Saturday afternoon with kids, outdoors, under 1,500") used to search the family category; on the live seam it now filters 40 unrelated places and will mostly find nothing. Fix: turn `filters.kids` and `filters.setting` into search filters (category `family`, `tagsAny` of the kid and outdoor tags) in the seam.
3. [minor] apps/api/src/modules/ask/catalog.ts:262 The finder reads each place card again with `get()`, which passes no search flags, so every diet tag counts as confirmed. A place whose diet tag is rejected or has weight 0 was dropped on the older path (`unconfirmed:diet:*`) and now passes the diet check. Fix: in `placesByIds`, read diet tags with the same rule as the search document (`t.status <> 'rejected' and pt.weight > 0`).
4. [minor] apps/api/src/modules/ask/test/find-things.test.ts:27 The live seam has no test for events, for hidden records (unlisted, removed, cancelled, ended), for hard limits, or for the city time zone read. The round's "test per edge case" is met on fixtures only. Fix: add those cases to the database test.
Tests: not run yet
Verdict: fix needed

(In progress: more findings and the test results follow.)

Round: 2
Findings: 5
Blockers: 0
Majors: 2
1. [major] apps/api/src/modules/seen/feed.ts:90 The fix broke Seen for events with no venue row. The new filter uses an inner `join public.places lv on lv.id = le.place_id`, so a Take or visit on a live event whose `place_id` is null (allowed by the schema: `venue_text` "free-text venue when there is no place row", supabase/migrations/20261130100300_b08_04_events.sql:27 and :53; the Takes module accepts such events, takes/shared.ts:47-52 uses `event_is_live` only) no longer shows. Proven here: a friend's live Take on a venue-less live event showed before the fix (feed.ts at 8cac5a1) and is gone after it. The same inner join is at line 100 for visits. Everywhere else the rule is `(e.place_id is null or vp.listing_status = 'live')` (b25_03_feeds.sql:276, b25_02_search.sql:744, apps/api/src/modules/ask/stream.ts:86). Fix: in both event branches use `le.listing_status = 'live' and (le.place_id is null or exists (select 1 from public.places lv where lv.id = le.place_id and lv.listing_status = 'live'))`; add a test that a Take on a venue-less live event still shows.
2. [major] apps/api/src/modules/seen/test/seen.test.ts:254 The round 1 major is not proven by a passing test: the fix's own test fails. Run here on a real database, the Seen suite gives 18 passed, 1 failed ("Seen feed: takedowns", expectation at line 254). The shared visit `hv` never shows, even before the takedown, because the viewer follows the author one way and visits default to friends (mutual follow). So the "hidden place drops out of a visit" half of the fix is untested, and the fixer did not run the test (.handover/plseen-fix1.md: "Seen vitest: NOT RUN"). With a mutual follow the fixed code does hide the visit (checked here). Fix: add `await follow(them, me)` in that test, run the full Seen suite and paste its output in the hand-over.
3. [minor] apps/api/src/modules/seen/test/seen.test.ts:235 The takedown test misses two cases: a live event whose venue place is removed (works now, checked here) and a live event with no venue (finding 1, would have caught the break). Fix: add both to the takedown test.
4. [low] apps/api/src/modules/seen/test/seen.test.ts:241 `goneTake` names a Take that stays live and is expected to stay. Fix: rename it, for example `otherTake`.
5. [low] (merge commit 670b465) The merge message again names a `claude/` branch (CLAUDE.md rule 8, decision 146), as round 1 finding 13 said. Not the fixer's doing. Fix: merge messages name the part, not the vendor branch.
Tests: fail
Verdict: fix needed
Attacks: 6
Attacks that worked: 1

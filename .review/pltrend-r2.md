Round: 2
Findings: 3
Blockers: 0
Majors: 0
1. [minor] supabase/tests/015_b09_api_test.sql:45 The new `trending_hourly` schedule row turns this B08 check red: it counts schedule rows not named `notify_%` and expects 5; with this branch there are 6 (auth_cleanup, overdue_promises, queue_cleanup, retention_sweep, storage_deletions, trending_hourly). main still expects 5. Fix: in that test, expect 6 and name it "six recurring jobs", or add `and name <> 'trending_hourly'` to the filter (a test file, not a migration, so it may be edited).
2. [minor] supabase/migrations/20261206160100_pltrend_03_inputs_people_rsvp.sql:112 The people count adds outside voices row by row. `ranking.buzz_observations` keeps one row per voice per day (unique on kind, item, source, channel, day, voice_key), so one outside account that posts about a place on three days counts as three people and alone meets `min_people` 3. With one Plansy account adding a second signal (a save and two days of link-outs), one person with two accounts still puts an item on the list. Fix: for mentions count distinct `(source_id, voice_key)` once over the window; for posters (`voice_key = '*'`) take the largest `voices` of one day, not the sum. Add a test: one voice on three days gives 1, not 3.
3. [low] supabase/migrations/20261206160100_pltrend_03_inputs_people_rsvp.sql:25 A very large `min_people` in app_config (over 2147483647, e.g. 3e9) overflows the `::int` cast before `least(..., 1000)` caps it, so `trending_inputs` raises and every hourly run fails until the value is fixed. Staff-only input, and `window_hours` already has the same pattern. Fix: cap as numeric first: `least(greatest((cfg ->> 'min_people')::numeric, 1), 1000)::int`.
Tests: pending
Verdict: minors only

(Draft: tests not yet run. Sections below are being filled.)

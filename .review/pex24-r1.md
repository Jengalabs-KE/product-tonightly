Round: 1
Findings: 4
Blockers: 0
Majors: 0
1. [minor] supabase/migrations/20261206121000_pex_02_dayparts.sql:103 (and the check at :125) A city or country row that names only some day parts wipes the others. The rows are merged at the top level only, so `{"day_parts": {"sundowner": {...}}}` replaces all five parts with one, and the check accepts it. After the next refresh every place and event in that city has sundowner or nothing. The comment at :13 says a city row "holds only what differs". Fix: merge `day_parts` one level deeper in `private.explore_time`, or make the check refuse a `day_parts` object that does not name all five.
2. [minor] supabase/migrations/20261206121000_pex_02_dayparts.sql:366 (with :389 and :512) The new columns, the two indexes and the backfill run in one transaction. `alter table` takes the strongest lock on `places` and `events` and keeps it until the backfill ends, so every read of a place or event waits. The builder measured about 10 seconds for 4,500 places with hours. Fix: time it on the server copy before production; if it is more than a few seconds, move the backfill (`select private.day_parts_refresh()`) to its own later migration or run it per city after the deploy.
3. [minor] supabase/tests/pex_dayparts_test.sql:224 Section 10 tests the `city:` row only. The `country:KE` scope (migration :97) has no test. Nor has a change of `city_id` (migration :410 and :438), nor a write of a malformed `hours` value to a `places` row (only the function is tested, at :130 and :221). Fix: add the three tests.
4. [low] services/ingest/tonightly_ingest/hours.py:133 The run locks every place with no hours that has a map record, not only the ones it fills, and holds the locks until the last write. Other writers to those places wait. Fix: lock only the places that will be filled, or commit in batches.
Tests: not run yet (first pass, written before any test run)
Verdict: minors only (first pass; to be updated after the tests and database probes)

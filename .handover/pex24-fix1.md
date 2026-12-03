Status: finished
Model and effort I ran as: sonnet, medium
What I did: `private.explore_time` now merges `day_parts` part by part, so a city or country row naming some parts leaves the rest in force (also `{"day_parts": {}}`).
The check now refuses a global row that does not name all five parts (or has none). The comments at the top and above the check say this.
Added 14 test cases in section 10 of the database test (one-part city row, empty city row, one-part country row, bad global rows).
Files changed: supabase/migrations/20261206121000_pex_02_dayparts.sql, supabase/tests/pex_dayparts_test.sql, .handover/pex24-fix1.md
Wiring files touched: supabase/migrations/20261206121000_pex_02_dayparts.sql (edited in place; the migration is not on main)
Tests run and result:
- Database: plain local PostgreSQL 16 with pgTAP, PostGIS 3.4, pgvector 0.8 and stand-ins for the Supabase roles and schemas (anon, authenticated, service_role, auth, storage, vault, realtime, extensions). No Docker daemon here, so no `supabase db reset`. All 49 migrations applied in order into an empty database.
- `pg_prove supabase/tests/pex_dayparts_test.sql supabase/tests/001_coverage_test.sql`: pass.
  `Files=2, Tests=1566` / `Result: PASS` (102 tests in the day parts file, 1464 in the coverage file).
- Services/ingest not changed, so its tests were not run. No CI run.
Self-check against the brief:
- One-part city row leaves the other four: tests "one-part city row: all five parts stay in force", "...takes the city's bounds", "...the others come from global", "a place open all day still gets the other parts", "a 09:00 to 12:00 event is morning". All pass.
- Same for a country row and for `{"day_parts": {}}`: tests "one-part country row ..." (two) and "an empty day_parts in a city row ..." (two). Pass.
- Older checks still pass; a global row with missing parts is refused: three new throws_ok tests (no day_parts, fewer than five, empty). All 23514. The older tests in the file still pass.
- No file outside the list changed: only the three files above (see `git diff --stat`).
- Hand-over says finished and is pushed.
Known limits:
- I wrote the tests and fix together and did not run the new tests against the old migration to watch them fail; the old behaviour is the one the review reproduced.
- A city or country row cannot remove a part (it can only change its bounds); that matches "holds only what differs".
- The global-row rule applies to inserts and updates; an existing global row already holds all five.
- Local Postgres 16 with stand-ins, not the repo's Postgres 17 stack. A run on the server is still worth doing.
What is left or risky: nothing beyond the limits above. Findings 2 to 8 untouched, as briefed.

## Founder said
nothing

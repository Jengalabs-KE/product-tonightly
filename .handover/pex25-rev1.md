# Hand-over: pex25-rev1 (review round 1 of the city pack)

Status: finished
Model and effort: opus, high

## What I did

I reviewed `oracle/pex25` at 83652b9 (the build plus fix1) against plan row pex25 and the city settings in
`docs/product/20-explore-and-things-to-do.md`. I ran the branch's pytest, ruff and pgTAP tests on a local
Supabase database, then tried edge cases with made-up cities in SQL. I also put the migration on top of
today's main to test the stamp. I wrote `.review/pex25-r1.md`: 10 findings, 1 blocker, 2 majors.
Verdict: fix needed.

- Blocker: the migration stamp `20261206130000` is already used on main by
  `20261206130000_pltrend_01_trending_now.sql`. On main, `supabase db reset` fails with a duplicate key.
  Rename it to `20261207121300_pex_25_city_pack.sql` at merge. I tested that: reset passes and pgTAP
  gives 15/15.
- Major: if the city file's box changes after the city is registered, the database keeps the old box
  without saying so. Places in the new part of the box are then loaded with no city.
- Major: the spec gives pex25 the weekend rule (`cities.weekend`) and a `city_holidays` table. The build
  has neither and the plan row does not mention them. Someone has to decide: build them here or move
  them to another row.
- Minors: geodesic versus flat box edges (a real neighbour is refused and an overlap is missed at high
  latitudes); places already loaded get no city when one is registered; Python accepts time zones that
  Postgres refuses, which ends in a traceback; a failed live load ends in a traceback; a city name with a
  line break can add keys to the "empty" config; the Dockerfile does not copy `config/`.
- Low: the pgTAP file does not test the grants or that Nairobi stays unchanged. I checked both by hand.

## Files changed

- .review/pex25-r1.md (new)
- .handover/pex25-rev1.md (new)

## Tests run and result

- `python -m pytest -q -p no:cacheprovider tests/test_city.py`: `32 passed in 0.70s`
- `ruff check --no-cache tonightly_ingest/city.py tests/test_city.py`: `All checks passed!`
- `supabase db reset` plus `supabase test db supabase/tests/pex_city_pack_test.sql` on the branch:
  `Files=1, Tests=15`, `Result: PASS` (the shared-edge case fix1 had not run passes).
- Main plus the migration with its current stamp: reset fails (duplicate `schema_migrations` key).
- Main plus the migration renamed to `20261207121300`: reset passes, pgTAP 15/15 PASS.
- Nairobi: main's `cli osm --area nairobi --dry-run` output is byte-for-byte the same as the expected file.
- No GitHub Actions.

## Self-check

- `.review/pex25-r1.md` starts with the four header lines, and every finding has a severity, a path and
  line, what goes wrong and a fix.
- The pytest, ruff and pgTAP count lines are in the report.
- The migration stamp question is answered: rename it to `20261207121300` (the next free stamp after
  main's `20261207121200`). It is also a blocker as it stands.
- Nothing was fixed. Only my two files changed.

## Known limits

- I ran the edge cases in SQL with made-up boxes. I did not run a live `city load` with `DATABASE_URL`.
  The places path (`load_places`, `load_osm`) is read, not run.
- Main moves. Re-check that `20261207121300` is still free at merge time.

## Founder said

nothing

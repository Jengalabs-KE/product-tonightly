# pl2-pex17s-fix2 hand-over

Status: finished

Model: sonnet, effort: medium (as briefed). No helpers or sub-sessions.

Branch: claude/pl2-pex17s-fix2-664sbm = origin/claude/product-tonightly-fix-r4b1v1 (645d3efd) merged onto
origin/main (0c828e98), plus this round. `git merge-tree` against origin/main: clean, main had nothing newer.

## What changed

- `services/discovery/tests/test_schedule.py` (major 1): the made-up city first retires the real cities' seeded
  rows, and clears the alert with an update, because the writer's role may not delete a source.
- `ops/tools/opscheck.py` (major 2): ig:hashtag -> ig-hashtags, venue_events:nairobi -> venue-sites,
  fsq -> fsq-os, venue_site -> venue-sites, google_maps_web -> fr-b-google-pages. The five "add a row" gaps and
  the stale venue-sites LIST_ONLY line are gone.
- Majors 3 and 4: migrations are read token by token. A statement on `sources` that the check cannot read fails.
  An update of id, key, type, licence class, risk tier, paused or opted_out fails. A seed whose list row is not
  "on" must be paused.
- One existing `do` block (b26_01, row-level policies only) is allowed by the hash of its tokens (READ_BY_HAND).
- `vendor.apify` is paused by the b27_01 flag trigger, which no statement on `sources` shows (PAUSED_AFTER_SEED).
- New database test: the rows the migrations really leave must equal the rows the check reads (type, licence
  class, risk tier, paused). It found the vendor.apify case above.
- Major 5: not covered by this approach. Stated as a known limit in the file.
- Two existing tests adjusted: an update inside a `do` block now fails as "cannot read" instead of "update"; the
  made-up vendor seed now says paused. The LIST_ONLY expected set lost venue-sites.

## Real differences now shown (known gaps, pinned; each needs a decision or a fix in a file this task did not own)

- ig:hashtag is written as type site; the list says social_account.
- venue_events:nairobi (config, tier 2) and venue_site (seed, tier 2) are softer than list row venue-sites (3).
- venue-sites is "on" while its only config source is off.
- `google` and `osm` are seeded unpaused while their list rows say waiting.
- google_maps_web agrees with its list row (public_page, tier 4, paused, off).

## For STATUS.md

> Source health (pex17s): 32 known gaps between the source list, the city config and the migrations are printed by
> `python3 ops/tools/opscheck.py source-health`. One source to watch: google_maps_web is tier 4 (founder's risk),
> seeded paused and off in the list. Keep it so unless Nilay says otherwise.

## Tests run

Before the fix:
- new ops tests: `Ran 312 tests` / `FAILED (failures=17, skipped=9)`
- discovery with a database: `1 failed, 1540 passed, 1 skipped` (test_source_mismatch_rises_and_clears_on_a_tick)

After:
- `python3 -m unittest discover -s ops/tools/tests`: `Ran 312 tests in 35.655s` / `OK (skipped=9)`
- discovery with a database: `1542 passed, 1 skipped, 17244 warnings in 53.50s`
- discovery without a database (run before the last pin fix): `1410 passed, 133 skipped`
- `opscheck.py source-health`: `OK: 36 list rows, 20 config sources, 15 database sources checked, 0 problem(s), 32 known gap(s)`
- `opscheck.py validate` (run mid-round, no data file changed since): `OK: 10 data files checked, 0 problem(s)`
- Planted check: unpausing google_maps_web by hand in the database made the new database test fail.

The database was a throwaway local Postgres 16 with PostGIS and pgvector 0.8.0, all 125 migrations applied, with
stand-ins for the hosted roles and the auth, storage, realtime and vault schemas. Not the hosted Postgres 17.
No CI and no workflow runs.

## Done when

- Majors 1 to 4 have failing-then-passing tests: yes.
- Discovery and ops/tools tests are green: yes (counts above).
- Merges cleanly into main: yes.

## Known limits

- A writer that puts a fixed value into its insert, or binds `source_kind` again later, is not seen (major 5).
- A function call or a write through a view in a migration is seen only by the database test, which is skipped
  without DISCOVERY_TEST_DATABASE_URL.
- The test database must be freshly built from the migrations; committed extra source rows would fail the test.
- Review findings 6 to 9 (minor) are not touched.

## What is left

- The orchestrator lands the branch and adds the STATUS.md line.

Status: finished

Model: sonnet. Effort: medium.

## Founder said
Nothing typed in this session.

## Decision used
DECISIONS #46 names OpenStreetMap as a free source. #52 puts the places job on its schedule. So the list was the stale side. No migration was added.

## What changed
- Branch: origin/main 9b7d5c10 plus origin/claude/pl2-pex17s-fix2-664sbm, merged.
- `.review/pl2-pex17s-c2.md` copied in.
- Major 1: the `osm` row in `ops/sources/sources.csv` is now `on`, schedule `weekly (Monday places job; one Overpass request)`, `waits_for` empty.
- Major 1: gap `db-differs:osm:paused` and its pin removed from `ops/tools/opscheck.py`. The `google` gap stays.
- Minor 5: Luma gap text now says DECISIONS #53 has Luma on, and to switch the config source on. Text only.
- `ops/sources/README.md`: the OSM schedule line now says weekly, in the places job.
- New test `OsmIsOn` in `ops/tools/tests/test_source_health.py`.

## Tests
Before the fix, `test_source_health.py` with the new test: `Ran 75 tests` / `FAILED (failures=1)` (`('waiting', "B26b engine build ...") != ('on', '')`).

After the fix:
- `test_source_health.py`: `Ran 75 tests` / `OK`
- `unittest discover -s ops/tools/tests`: `Ran 313 tests` / `OK (skipped=9)`
- discovery `test_schedule.py test_source_health.py`, no database: `25 passed, 13 skipped`
- `opscheck.py source-health`: `OK: 36 list rows, 20 config sources, 15 database sources checked, 0 problem(s), 31 known gap(s)`
- `opscheck.py validate`: `OK: 10 data files checked, 0 problem(s)`
- `ops/sources/register_check.py`: `OK: 125 sources checked, 0 problem(s)`

## Done when
- Major has a failing-then-passing test: yes (`OsmIsOn`).
- Branch contains origin/main and merges cleanly: yes, origin/main was still 9b7d5c10 at the last fetch.

## Known limits
- The 13 database tests were skipped (no test database here). This round changes no migration and no discovery code.
- `source-register.csv` row src-002 (OpenStreetMap) still says `off`. `ops/sources/README.md` says `sources.csv` is the live switch and wins. register_check passes.
- Not checked: whether the places job is installed on the server.

## Open minors, for STATUS.md
- Minor 2: `google` is seeded unpaused while the list says waiting. It cannot run without a key and a second setting. Fix: a migration that pauses it, then remove the gap.
- Minor 3: `tilly_finder` (writes to the review queue) and `partner` are unpaused with no list row. Add rows, or say "unpaused" in the gap text.
- Minor 4: the check always reports `vendor.apify` as paused; a later write to the `vendor_sources` key would unpause it unseen. The database test catches it.
- Minor 6: jobs that make their own source row are not read by the check and have no list row: `ig:trends`, the music charts, `tiktok_creative_center`, `youtube_data_api`, `wikipedia_pageviews`, `wikimedia_commons`.
- Left from check 1 major 5 (accepted limit): a deliberate writer code edit can get past the check.

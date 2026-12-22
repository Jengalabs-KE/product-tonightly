# pl2-pex17s: check 2, the fix only

Checked: `origin/claude/pl2-pex17s-fix2-664sbm`, the diff from 14d0e2c9 to 5a933d98, merged locally onto origin/main 8bc1b019.
Checker: a session that did not write it. Model: opus, effort: high. Report only; nothing fixed.

```
Round: 2
Findings: 6
Blockers: 0
Majors: 1
1. [major] ops/tools/opscheck.py:959-962 (and the pin at 1003) The known gap `db-differs:osm:paused` excuses a source that really loads. The list says OpenStreetMap is "waiting" (ops/sources/sources.csv:6), but the seed is unpaused (20261130100200_b08_03_places.sql:31), so the kill switch lets it through. The weekly places job asks for it by name: infra/jobs/job-places.sh:30 runs `refresh --area nairobi --force --osm-fetch overpass`. DECISIONS #52 (14 Dec) says the places job runs on its schedule. The check still ends "OK, 0 problems", and the gap text does not say that the source runs. Trigger: build the database from the migrations and ask the job's own gate (services/ingest switch.make_gate): osm -> may run. The next places run downloads and loads OSM. Smallest fix: the list looks like the stale side (#46 names OpenStreetMap as a free source, #52 turns the job on), so set the osm row to "on" with its weekly schedule, clear its "waits for", and remove the gap and its pin. If Nilay does want OSM to wait, pause it in a new migration instead.
2. [minor] ops/tools/opscheck.py:959-962 (and the pin at 1002) `google` is also seeded unpaused while the list says waiting, but it does not run today. The place-ID command needs both GOOGLE_PLACES_API_KEY and INGEST_GOOGLE_IDS=on, and nothing schedules it. The database switch is not one of the locks, although google_ids.py:373 tells the operator the source "is off by default; an admin turns it on". Trigger: set both settings and run `google-ids`; the database switch does not stop it. Smallest fix: a new migration that pauses `google`, then remove the gap.
3. [minor] ops/tools/opscheck.py:906, 995 The gap for `tilly_finder` says only "no list row". The source is unpaused and writes: apps/api/src/modules/ask/catalog.ts files Tilly's finds and corrections under it. They go to the review queue, not straight to the app, and STATUS.md already notes that pausing it does not stop them. `partner` is unpaused with no row too; I found no code that loads under it. Smallest fix: add the two list rows, or say "unpaused" in the gap text (the pin shows it only as "-").
4. [minor] ops/tools/opscheck.py:1055, 1285 PAUSED_AFTER_SEED always reports `vendor.apify` (tier 4) as paused. A migration with "update public.app_config set value = 'true' where key = 'vendor_sources'" fires the trigger that unpauses it, and the command reports 0 problems. The new database test does catch it (shown), but that test is skipped without a database, and the stated limits name function calls and views, not triggers. Smallest fix: fail when a later migration writes the `vendor_sources` key, or add triggers to the stated limits.
5. [minor] ops/tools/opscheck.py:963-965 The Luma gap says "off until Nilay's yes" and advises setting the list to "waiting". DECISIONS #53 (22 Dec) says Luma is on, so the advice is now the wrong way round. Smallest fix: change the text to "switch the config source on (#53)".
6. [minor] outside the fix, older code: jobs that make their own source row are not read by this check and have no list row of their own: `ig:trends` (discovery trends/store.py:57, made unpaused), the music charts (charts.py:286, made unpaused), and tiktok_creative_center, youtube_data_api, wikipedia_pageviews and wikimedia_commons (made paused). Smallest fix: list them under the stated limits now, and add list rows later.
Tests: pass
Verdict: fix needed (finding 1 only: one list row, one gap line and its pin)
```

Finding 1 is older than this branch: main has the same mismatch and does not show it. The branch makes it visible, then marks it as accepted.
I could not see the server, so I do not know whether the places job is installed there today.

## The five majors of check 1

| Major | State | Evidence |
| --- | --- | --- |
| 1. Discovery suite red | Closed | `test_source_mismatch_rises_and_clears_on_a_tick` fails on 14d0e2c9 and passes on the merge, same migrations. The alert now clears by an update that the writer's role may do |
| 2. Five sources said to have no list row | Closed | All five are mapped. Their real differences now show: venue_site tier 2 against 3, venue_events:nairobi tier 2 against 3, ig:hashtag type, venue-sites on with its source off. The stale LIST_ONLY line is gone. fsq and google_maps_web agree with their rows |
| 3. Migrations change or add a source unseen | Closed | The four forms from check 1 (tuple, quoted table, ';' in a string, new source by quoted insert) and `insert ... select` all fail the check now. So do merge, copy, prepare, explain analyze, a `with` update, rename, drop column and a `do` block |
| 4. A migration unpauses a seed | Closed | Unpausing google_maps_web fails in every direct wording tried, also by a second insert and by `on conflict do update`. Indirect routes are left to the database test (below) |
| 5. A changed writer gets past | Still open, as a stated limit. Not a real case today | See the next part |

I planted 32 migrations. 24 were caught. Of the 8 that passed, one changes no source (a delete on another table that only reads
`sources`). Seven are indirect: SQL joined from pieces, a function that is called, a select that calls a function, a view, a new
trigger, a Unicode-escaped name and the vendor flag. I tried three of the seven on a real database (joined SQL, view, vendor
flag), and the new database test failed on each, as it should.

## Major 5: is it real today?

No. Both plants from check 1 still pass with 0 problems (a fixed "open" in the insert; `source_kind` bound again). But today's
writer does neither: `source_kind` has one definition, and the insert uses its values. I ran the real writer for every Nairobi
config source on the test database and compared each row with what the check works out: 19 compared, 0 differ (the 20th,
eventbrite:nairobi, is already seeded). It takes a deliberate code edit to get past, so I rate it minor and accept it as a
known limit. The cheap way to close it is to keep that comparison as a database test.

## Known gaps: would the source run or load?

All 32 were looked at. Only `osm` loads against its list row.

| Source | Paused in the database | Would it run today? |
| --- | --- | --- |
| osm | no | **Yes**, in the weekly places job (finding 1) |
| google | no | No: needs a key and a second setting, and is not scheduled (finding 2) |
| tilly_finder | no | Yes, to the review queue only; it has no list row (finding 3) |
| partner | no | No loader found |
| submissions | no | Yes, and the list says on. Only its licence class and tier differ |
| wikidata, eventbrite:nairobi, venue_site, vendor.apify | yes | No |
| Config sources with a gap | - | All are off in nairobi.toml except poster:whatsapp, whose list row is on. Turning on ticketing:mookh was tried and is caught |

## Merge

Clean. `git merge-tree` exits 0 against origin/main 8ccac6ff and against 8bc1b019, which landed during this check. Tests were run on both merges.

## What I ran (on the merge with 8bc1b019 unless noted)

- `test_schedule.py test_source_health.py` with a database: `38 passed, 1223 warnings`
- the same without a database (merge with 8ccac6ff): `25 passed, 13 skipped`
- the same on 14d0e2c9, before the fix, with a database: `1 failed, 36 passed, 1223 warnings`
- `python3 -m unittest ops/tools/tests/test_source_health.py`: `Ran 74 tests`, `OK`
- `opscheck.py source-health`: `OK: 36 list rows, 20 config sources, 15 database sources checked, 0 problem(s), 32 known gap(s)`
- `opscheck.py validate` (merge with 8ccac6ff): `OK: 10 data files checked, 0 problem(s)`

The database was a throwaway local Postgres 16 with PostGIS and pgvector 1.0.0, all 125 migrations applied, with stand-ins for the
hosted roles and the auth, storage, realtime and vault schemas. It is not the hosted Postgres 17. The full discovery and ops suites
were not run, as briefed. No CI, no workflow runs, no network request to any source, no real data.

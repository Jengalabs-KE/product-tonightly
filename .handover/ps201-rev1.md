# Hand-over: ps201 review, round 1

Status: finished
Model and effort: opus (Opus 5.5), effort high
Branch: claude/ps201-rev1-a1-ts171j, started from origin/oracle/ps201 (61e0ba65)
Reviewed: `git diff 09c4cb5b...origin/oracle/ps201` (parts build and gpl)

## Result

Report: `.review/ps201-r1.md`. Findings 9: blockers 0, majors 4, minors 5. Verdict: fix needed.

Majors:
1. Part gpl hand-over has no self-check against its brief (round 1 not fully earned for gpl). The briefs are not in the repo, so "Done when" could not be read directly.
2. Google IDs of places under a takedown hold are kept while the source is paused (the default) or there is no key; opted-out removal also needs a key.
3. The Google daily and monthly caps can be passed: the usage file is read once and saved once, so two runs, or a crash after calls, lose counts.
4. Foursquare can duplicate itself: two records of one venue become two places (same file, or a later file).

Minors: partial Geofabrik download accepted (DuckDB then fails, but the old copy is gone); ps203 reads `categories`/`fsq_category_labels` while this branch writes `category_labels`; a rejected closure is asked again with each new file; forget does not reach Google IDs in `source_ids` or the vendor import; the disk-guard test depends on the host disk.

## Tests (services/ingest, Python 3.13, no database)

- `timeout 900 python3 -m pytest -q tests/test_fsq.py tests/test_fsq_load.py tests/test_google_ids.py tests/test_osm.py tests/test_osm_cli.py tests/test_refresh.py tests/test_city.py`: `166 passed, 17 skipped in 3.35s`
- Skipped: the 17 database tests (11 in test_fsq_load.py, 6 in test_google_ids.py); no DATABASE_URL, no Postgres or Docker started.
- `ruff check tonightly_ingest tests`: `All checks passed!`
- Extra check: a cut-short copy of the `.osm.pbf` fixture makes DuckDB raise "Unexpected end of file when reading Blob" (used to set finding 5 as minor).

No code was changed (report only). Nothing was called on Google or any keyed service.

## Founder said

(nothing)

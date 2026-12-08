Status: finished
Model and effort I ran as: Opus 5.5, medium
What I did: Read the robots.txt and terms for both chart routes on 8 Dec 2026. Apple is "unclear" and off; Spotify is "forbidden" and off, with no reader.
  Built `discovery charts` (charts.py): an Apple Kenya feed reader that makes genre counts and ranked entries with provenance and no names. It skips unchanged feeds and dates already stored, rejects bad feeds with an alert, reads the kill switches before any request, and supports purge.
  Added its own Postgres tables, a guard trigger, purge triggers and rights; a pgTAP test; README "Music charts".
Files changed:
  services/discovery/src/discovery/charts.py (new)
  services/discovery/src/discovery/cli.py (new `charts` command; chart purge inside `purge-source`; one docstring line)
  services/discovery/config/cities/nairobi.toml (two `[[music_charts]]` blocks at the end, both off)
  services/discovery/README.md ("Music charts" section, one table row)
  services/discovery/tests/test_charts.py (new)
  services/discovery/tests/fixtures/charts/ (made-up feed, fixture index, test-only config)
  supabase/migrations/20261209112000_pdmus_music_charts.sql (new)
  supabase/tests/pdmus_music_charts_test.sql (new)
  .handover/pdmus-build.md
Wiring files touched: supabase/migrations/20261209112000_pdmus_music_charts.sql, supabase/tests/pdmus_music_charts_test.sql. Shared files (additive only): cli.py, nairobi.toml, README.md. adapters/__init__.py was not touched: charts are not RawItem adapters, so they have their own module and command.
Tests run and result:
  `uv run pytest tests/test_charts.py tests/test_cli.py tests/test_adapters.py` (in services/discovery): pass
    54 passed, 120 warnings in 0.58s   (test_charts.py alone: 30 passed in 0.68s; the warnings are old DeprecationWarnings in pages.py)
  `uv run discovery charts --city nairobi --dry-run --fixtures tests/fixtures/charts --now 2026-12-07T09:00:00+03:00`:
    music:apple:ke    would_write  2026-12-07 afro 2, other 2, gospel 1, hip_hop 1
    music:spotify:ke  off          switched off (terms verdict: forbidden, 2026-12-08)
  The package has no lint set up, so no lint was run. uv chose Python 3.13 (the project asks for 3.12 or newer).
Self-check against the brief:
  - Dated, linked verdicts; a non-allowed source is off: the README table gives what was read, links, the date and the verdict. The config has verdict, verdict_date and verdict_links. Tests: test_real_config_has_both_sources_off_with_dated_linked_verdicts and test_a_source_without_an_allowed_verdict_cannot_be_enabled (the loader refuses "enabled" for unclear, forbidden and not_checked). Also test_a_source_with_no_reader_cannot_be_enabled.
  - Fixture becomes genre counts and ranked entries with every provenance field and no artist name: test_parse_gives_genre_counts_and_ranked_entries_with_provenance_and_no_names checks the exact row keys and that no fictional artist name, title, slug or artwork appears. Links are rebuilt as music.apple.com/ke/song/<id>, because the feed's own link carries the album title.
  - A second read changes nothing; malformed or short writes nothing: test_a_run_writes_one_chart_and_a_second_read_changes_nothing covers ETag 304, same bytes and same date with new bytes. test_much_shorter_or_short_chart_writes_nothing_and_alerts and test_malformed_feed_writes_nothing_and_alerts check that nothing is written and an alert is raised; seven malformed shapes are parametrised.
  - A stopped source makes no request and no write: test_switched_off_source_makes_no_request and test_opted_out_source_makes_no_request_and_no_write use a fetcher that fails if called. test_stop_during_the_run_writes_nothing covers a stop that lands mid-run.
  - A robots.txt refusal, 403 or 429 stops the source: test_robots_refusal_403_or_429_stops_the_source (fake HTTP; checks the alert and that the host is not asked again in the run).
  - Purge removes every row: test_purge_removes_every_row_and_a_later_run_cannot_bring_it_back (SQLite), test_purge_source_command_removes_chart_rows (the real `purge-source` command), and supabase/tests/pdmus_music_charts_test.sql for the server gate.
  - Scheduler command in the README, runs with --dry-run on fixtures: test_scheduler_command_dry_run_on_fixtures and test_scheduler_command_json.
  - Hand-over says finished and is pushed: this file.
Known limits:
  - The Apple chart date is the feed's `updated` time, turned into a Nairobi date. Apple gives no separate chart date.
  - `min_entries` is 50 in the real config. Apple's feed size is not verified beyond a 10-entry live read (the live read was not saved: it holds real artist names).
  - The genre map is a fixed list. Kenyan genres Apple files under names not on the list go to "other".
  - The takedown path is per source (purge-source). There is no takedown of a single chart entry. Entries hold only a public track id and link, no person.
  - The Postgres path (ensure_source makes a `sources` row; AlertBook) is untested here: there is no database in this session.
  - Chart sources do not show in `discovery sources` (that command lists `[[sources]]` only).
What is left or risky:
  - Database tests for the batched server gate: `supabase/tests/pdmus_music_charts_test.sql` (migration applies; RLS and rights; one chart per date; genre check; a paused source refused with 55000; `private.purge_source` removes charts, entries and feed state, and later rows are refused; discovery opt-out removes rows). Command: `pnpm exec supabase test db` (or `pg_prove supabase/tests/pdmus_music_charts_test.sql` against a database built from supabase/migrations). Also re-run `001_coverage_test.sql`: the three new tables give `authenticated` SELECT only, under a staff-only policy, like the other discovery tables.
  - Scheduler (ps212, infra/jobs): call `cd services/discovery && uv run discovery charts --city nairobi` once a day. Exit 1 means a source was blocked, failed or rejected.
  - Terms verdicts: Apple is "unclear". Apple Media Services Terms section F forbids automated "measurement, analysis, or monitoring". No feed-specific terms were found. Section Q and the linking-policies page were not read. To switch it on, Nilay needs Apple's written confirmation, or a licence such as the Apple Music Feed. Spotify is "forbidden": its Developer Terms IV 2.1 and 3.1.1 forbid scraping and storing; the Web API needs a registered app. The Spotify Developer Terms page was version 11, marked "effective 7 January 2027"; the current version was not separately checked, but the verdict holds either way. Spotify's Developer Policy and the EULA's User Guidelines were not read.
  - No artist names stored; I do not think they are needed for genre trends.

## Founder said
nothing

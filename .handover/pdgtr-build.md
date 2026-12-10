Status: finished
Model and effort I ran as: opus, medium

What I did: Found and recorded the permitted route (the public Trending now RSS feed, country level only), then built
`discovery search-trends`, an hourly job of its own that keeps counts only for terms matching known places, venues,
live events or going-out words. Ships switched off, with a kill switch, takedowns, a lock, retries and an alert.

## Route and verdict (read 8 Dec 2026, logged out, honest user agent)
- Feed: https://trends.google.com/trending/rss?geo=KE answered 200 (text/xml, 10 items; tags: title, ht:approx_traffic,
  pubDate, ht:picture*, ht:news_item*). Only title and approx_traffic are read; news, links and pictures are never kept.
- robots.txt (https://trends.google.com/robots.txt): `User-agent: *`, `Disallow: /explore?`, `Disallow: /trends/explore?`.
  /trending/rss is allowed.
- Terms: https://policies.google.com/terms (effective 30 Jul 2026, Kenya version). They forbid automated access only
  where it goes against machine-readable instructions such as robots.txt. Verdict: permitted, since robots.txt allows it.
  No Trends-specific additional terms were found.
- Nairobi: geo=KE-30 and geo=KE-110 answered 400. **No permitted route gives Nairobi**; rows carry area `KE`.
- Not used: pytrends, widget endpoints, cookies, a browser, a login. Official Trends API not applied for (Nilay's call).

Files changed:
- services/discovery/src/discovery/search_trends.py (new: job, filter, storage, purge, takedown, CLI, inert adapter)
- services/discovery/src/discovery/cli.py (3 lines: registers the two commands)
- services/discovery/src/discovery/config.py (select skips adapter search_trends)
- services/discovery/src/discovery/schedule.py (NOT_CRAWLED gains search_trends)
- services/discovery/src/discovery/store.py (purge_source and venue takedown also delete trend rows, SQLite)
- services/discovery/src/discovery/optout.py (new opt-out kind `terms`)
- services/discovery/src/discovery/writer.py (SOURCE_KIND entry: feed, public_page)
- services/discovery/src/discovery/adapters/__init__.py (inert SearchTrendsAdapter in REGISTRY)
- services/discovery/tests/test_search_trends.py, tests/fixtures/search_trends/web/* (made-up feed, no real terms)
- supabase/tests/pdgtr_search_trends_test.sql
Wiring files touched: services/discovery/config/cities/nairobi.toml (gtrends:nairobi block, enabled = false, at the end),
services/discovery/deploy/search-trends.sh (new; `--print` cron line, installs nothing), services/discovery/README.md
(new section "Search-trend counts (pdgtr, off)"), supabase/migrations/20261208140000_pdgtr_01_search_trends.sql (new).

Tests run and result:
- Mac: uv is not installed here, so I used an existing Python 3.13 venv with the pinned pytest and trafilatura
  (no psycopg, so the Python Postgres tests skip). `PYTHONPATH=src python -m pytest -o addopts= -q` in
  services/discovery, through flock /tmp/mac-heavy.lock: pass. Last line: `636 passed, 83 skipped in 9.78s`
  (whole suite, since six shared modules changed; test_search_trends.py has 41 of them).
- Database `tonightly_pdgtr` built from all 66 migrations with apps/api/scripts/test-db.sh: built clean.
- `supabase test db --db-url .../tonightly_pdgtr supabase/tests/pdgtr_search_trends_test.sql`: `Files=1, Tests=19 ... Result: PASS`.
- Same, with 001_coverage_test.sql and 005_purge_drill_test.sql: both `ok` (my file failed then only on TAP
  parsing of bare selects, fixed and re-run above).

Self-check against the brief:
- gtrends:nairobi is `enabled = false`; disabled, paused, opted-out, purged, refused or opt-out-listed sources ask nothing:
  test_ships_switched_off_and_makes_no_request, test_paused_purged_opted_out_or_refused_source_makes_no_request (5 cases).
- robots.txt disallow, 403, 429, bot check and login redirect stop the run, the feed is asked once at most, and a host
  that pushed back rests 24 h: test_robots_disallow_block_or_bot_check_stops_with_no_retry (5 cases); a web page in
  place of the feed too: test_a_web_page_instead_of_the_feed_stops_the_run.
- A term that matches nothing known (a made-up person's name) is not stored, printed, logged or written to state:
  test_unknown_terms_and_names_are_neither_stored_nor_logged, test_the_term_filter.
- Every record has source id, feed URL, licence class, hour, fetched_at and area: test_every_record_carries_its_provenance;
  the migration's check constraints are tested in pgTAP.
- Two runs in one hour do not double a count (state check, then `on conflict do nothing` under --force):
  test_two_runs_in_one_hour_do_not_double_a_count; pgTAP "reading the same hour again adds nothing".
- purge-source and takedowns remove rows and they stay out: test_purge_source_..., test_venue_takedown_...,
  test_term_takedown_..., test_a_takedown_made_elsewhere_...; Postgres: private.purge_source empties the table (pgTAP).
- Lock and alert: test_the_lock_lets_one_run_at_a_time, test_cli_run_with_lock_taken_does_nothing,
  test_failures_retry_next_run_and_alert_after_three_in_a_row.
- Nairobi: the hand-over and README say plainly that no permitted route gives it.
- Only the one feed is ever asked: test_every_other_google_address_stays_refused (10 addresses),
  test_the_fetcher_itself_still_refuses_maps_and_explore, test_a_redirect_away_from_the_feed_is_never_followed.
- Not run by the nightly loop: test_never_run_by_the_nightly_loop.

Known limits:
- Country-level counts only (KE). The term filter is strict: a known venue whose name is also a person's name is kept,
  because it is a known venue.
- On SQLite there is no "paused" flag; pausing exists only on Postgres (sources.paused).
- Run state (last good hour, failures in a row) is a file in var/, not a table (the brief allowed one new table).

What is left or risky:
- Migration change to a shared constraint: pdgtr_01 re-creates `discovery_optouts_kind_check` to add 'terms'. If a
  sibling migration also re-creates it, the later one must list every kind ('domains','urls','venues','organisers',
  'place_ids','handles','terms').
- Shared files touched in small, separate blocks: cli.py, config.py, schedule.py, store.py, writer.py, optout.py,
  adapters/__init__.py, nairobi.toml (block appended at the end), README (new section before "Layout"). Expect easy
  merges with the venue-pages and Reddit parts.
- Switching on, and adding the cron line, is Nilay's call (README says how).
- **For the batched server gate:** `cd services/discovery && DISCOVERY_TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/<test db> uv run pytest -m postgres tests/test_search_trends.py`
  (test_store_flow_on_both_databases[postgres]: not run here, no psycopg), and
  `supabase test db --db-url postgresql://postgres:postgres@127.0.0.1:54422/<test db>` for
  supabase/tests/pdgtr_search_trends_test.sql plus 001 and 005 (all three passed on the Mac).
- pnpm install in the worktree stopped on ignored build scripts (esbuild, sharp); not needed for this Python part.

## Founder said
nothing

## Server update, 10 Dec 2026 (branch oracle/sob-pdgtr)
- Merged main at ffdb86a3. Migration is now 20261212220000_pdgtr_01_search_trends.sql (the old stamp clashed with
  pdig_01).
- Checks: discovery pytest 1051 passed, 99 skipped (SQLite) and 1149 passed, 1 skipped (Postgres); pgTAP 46 files,
  4653 checks, only the known pbp_good_for failure; ranking SQL 255 checks, only the known b25_001 3 and 14; the two
  migration-name tests pass. No TypeScript changed, so lint and typecheck were not run.
- For review: a takedown made in the admin console does not delete stored trend rows at once; they go on a source
  purge or opt-out, the takedown command, or the next hourly run's opt-out list.

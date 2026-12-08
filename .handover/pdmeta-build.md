Status: finished
Model and effort I ran as: opus, medium

What I did: Built source `ig:hashtag`, which counts Instagram posts per local day on a venue's or event's own hashtag through Meta's official Hashtag Search. It is shipped off twice (`enabled = false`, `app_verified = false`) and keeps counts only.
It has its own daily command (`discovery ig-hashtags`), enforces the 30-different-hashtags-per-7-days limit from a state file, and reuses the usage-header, 429, error-code and token stops. Purge and opt-out cover it.
Meta's pages and Platform Terms were read on 8 Dec 2026. Counting is not barred, because the "surveillance" clause covers law enforcement and national security use. The findings are in the README.

Files changed:
- services/discovery/src/discovery/adapters/ig_hashtag.py (new: adapter, list reader, SQLite and Postgres sinks)
- services/discovery/tests/test_ig_hashtag.py (new: 25 tests, made-up recorded answers, no network)
- services/discovery/config/seeds/nairobi-ig-hashtags.txt (new: format and rules, no entries)
- services/discovery/config/cities/nairobi.toml (one new `[[sources]]` block, off)
- services/discovery/src/discovery/adapters/__init__.py (registry line)
- services/discovery/src/discovery/cli.py (new `ig-hashtags` command)
- services/discovery/src/discovery/schedule.py (`ig_hashtag` added to NOT_CRAWLED, so the tick never runs it)
- services/discovery/src/discovery/store.py (local table `discovery_buzz_observations`; purge-source deletes its rows)
- services/discovery/README.md (new section "Instagram hashtag counts")
- supabase/migrations/20261209113000_pdmeta_hashtag_buzz.sql (new)
- packages/ranking/sql-tests/pdmeta_001_hashtag_buzz_test.sql (new, for the server gate)

Wiring files touched: services/discovery/src/discovery/cli.py, services/discovery/src/discovery/adapters/__init__.py, services/discovery/config/cities/nairobi.toml, services/discovery/README.md, services/discovery/src/discovery/schedule.py (one added line), services/discovery/src/discovery/store.py (one table, one delete), supabase/migrations/20261209113000_pdmeta_hashtag_buzz.sql. All edits are additive.

Tests run and result:
- `uv run pytest tests/test_ig_hashtag.py tests/test_social_ig.py tests/test_social_fix1.py tests/test_cli.py`: pass
  `77 passed in 1.11s`
- Also run, because I edited store.py, schedule.py and the registry: `uv run pytest tests/test_store_freshness_takedown.py tests/test_schedule.py tests/test_adapters.py tests/test_social_fbtt.py`: pass
  `43 passed, 18 skipped in 0.76s` (the skips are the existing Postgres-only tests; no database here)
- No test was red at the start.

Self-check against the brief:
- No request as shipped, with only one switch on, with no token, or with a stopped source: `test_no_request_when_any_switch_is_off` has six cases (as shipped, enabled only, verified only, no token, purged or opted-out source, dry run). Each uses a fetcher that fails if called, and each checks for a "skipped" or "dry run" line, no rows and no state file. `test_cli_as_shipped_prints_skipped_and_exits_zero` covers the command, run with a token present.
- A recorded answer becomes per-day counts for the mapped item, with source and fetch time, and nothing personal: `test_recorded_answer_becomes_per_day_counts_with_nothing_personal`. The made-up answer carries caption, username, permalink and media_url. The test scans the rows, the state file and the log lines for them and for the token. It also checks `fields=id,timestamp`, the token in the header only, and paging by cursor rather than Meta's `next` URL (which holds a token in the fixture).
- The same posts read twice are counted once: `test_same_posts_read_twice_are_counted_once` makes three runs. Totals stay the same on the second run, and one new post adds exactly one on the third.
- The 31st different hashtag in 7 days is not called, also after a restart: `test_31st_different_hashtag_in_7_days_is_not_called_even_after_restart` uses a fake clock and the state file across four runs. 20 tags are used on day 0. On day 1, ten more are used and the 31st is refused. At day 6 plus 23 hours it is still refused. At day 8 it is allowed. `test_the_limit_cannot_be_raised_above_30` and `test_unreadable_state_file_means_no_call` add to this.
- Usage at 90%, 429 and an expired token stop the run cleanly, and the token is never in a log or URL: `test_usage_at_90_percent_stops_the_run`, `test_http_429_stops_the_run`, `test_meta_rate_code_stops_the_run`, `test_expired_token_stops_the_run_and_never_logs_it` (the error message contains the token) and `test_fetch_error_text_with_the_token_is_cleaned`.
- Purge and opt-out: `test_purge_source_removes_every_row_and_stops_the_next_run`, `test_venue_on_the_optout_list_is_not_searched`, `test_taken_down_item_is_not_searched` and `test_a_hashtag_with_no_known_place_or_event_writes_nothing` (SQLite). The database test is `pdmeta_001_hashtag_buzz_test.sql` (see below).
- The hand-over says finished and is pushed: this file.

Known limits:
- The database path (`PgBuzzSink`, the migration and its trigger) has not been run here: there is no Docker or database in this session. The server gate must run it.
- Opting out ONE venue stops future searches only. Its past rows stay until they leave the 7-day window, unless the whole source is purged. There is no per-item delete function, because the discovery role cannot delete buzz rows.
- Local mode treats an item as known only if its id is in the local `discovery_items`. In the database the item id must be the `places.id` or `events.id` UUID.
- Meta's `timestamp` is read both as ISO 8601 and as Unix time, because the reference page says Unix and real answers are ISO. This was not checked against a real answer, since no real call was allowed.
- `voices` is written as 0: we do not know how many accounts posted, and we never look.
- The hashtag list ships empty. Nothing will be counted until Nilay adds proven own-tags.

What is left or risky:
- Database tests for the batched server gate: `packages/ranking/sql-tests/pdmeta_001_hashtag_buzz_test.sql`. Run on the server, after the migration is applied to the test database: `bash packages/ranking/scripts/run-sql-tests.sh packages/ranking/sql-tests`. It checks rights for the discovery role, `ranking.hashtag_buzz_targets` reasons, a hashtag batch through `record_buzz` (a paused source is skipped), re-send keeping the higher total, and that discovery's purge (setting `discovery_sources.opted_out`) deletes the rows. Also run `bash packages/ranking/scripts/run-sql-tests.sh supabase/tests` to show nothing else broke.
- The migration grants `tonightly_discovery` usage on schema `ranking` and execute on `ranking.record_buzz`. That widens the discovery role a little. A reviewer should agree to it.
- Nilay's steps before switch-on (README, "Instagram hashtag counts"): Meta business verification; link the Instagram professional account to the Page; App Review for "Instagram Public Content Access" and `instagram_basic`; set the two token variables on the server; add proven own-tags (at most 30); have legal read Platform Terms 3.a.iii and 3.d; set `enabled` and `app_verified` to true; dry run.
- The scheduler command, once a day: `uv run discovery ig-hashtags --city nairobi` (in services/discovery). Exit 1 means a person must act.
- Terms findings (read 8 Dec 2026): the surveillance clause (3.a.iii) is limited to law enforcement and national security purposes, so counting a venue's own tag is not forbidden as written. We must delete promptly when Meta or a user asks (3.d.i.1), and that is covered by purge-source plus deleting the state file. Not checked word for word: whether "Platform Data" in sections 10 to 12 includes aggregated counts. Legal should read it.

## Founder said
nothing

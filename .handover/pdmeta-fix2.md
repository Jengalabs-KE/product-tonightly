Status: finished
Model and effort I ran as: sonnet, medium
What I did: Major 1: when the source is skipped (off, not verified, paused, no token), `count()` now still runs the takedown/opt-out delete, retention delete and state clean-up (new `_forget_when_skipped`); no Meta call, no token needed. Purged or opted-out sources and dry runs behave as before.
Major 2: added the four pdmeta function names to the `service_role` list in the ranking rights test.
Also: `_forget_items` no longer drops state entries when the source has no row yet. README "Off switch" and "Takedown" lines corrected.
Files changed: services/discovery/src/discovery/adapters/ig_hashtag.py, services/discovery/README.md, services/discovery/tests/test_ig_hashtag.py, packages/ranking/sql-tests/b25_001_rights_test.sql, .handover/pdmeta-fix2.md
Wiring files touched: none
Majors: 1 fixed (tests: test_cleanup_runs_when_the_source_is_skipped_and_meta_is_not_called [disabled, unverified, no_token, paused], test_cleanup_when_skipped_deletes_old_rows_and_keeps_new_ones). 2 fixed (b25_001 list now holds hashtag_buzz_targets, record_hashtag_buzz, delete_hashtag_buzz, prune_hashtag_buzz; they match the four `grant execute ... service_role` lines in 20261209113000_pdmeta_hashtag_buzz.sql; record_buzz stays; SQL run owed).
Tests run and result: `uv run pytest tests/test_ig_hashtag.py tests/test_cli.py tests/test_store_freshness_takedown.py tests/test_writer.py tests/test_schedule.py tests/test_adapters.py` in services/discovery: pass. "79 passed, 31 skipped, 1320 warnings in 1.44s"
Database tests owed (server gate): packages/ranking/sql-tests/b25_001_rights_test.sql, pdmeta_001_hashtag_buzz_test.sql, and the Postgres-marked tests (the 31 skipped).
Self-check against the brief:
- Off, unverified, no token, paused: new parametrised test; opted-out venue's rows and state entry gone, other item kept, `fail_if_called` fetcher never hit, slot history unchanged.
- Old rows deleted, newer kept in skipped state: new test (2026-10-01 gone, 2026-11-20 stays).
- Dry run deletes nothing (new test, both skipped and normal state); purge tests unchanged and pass.
- SQL: names added, checked by reading against the four grants.
- README read against the cases above.
Known limits: the paused case uses a small test sink (the local store has no pause flag). The SQL test was not run (no database here). A skipped run with no source row deletes nothing.
What is left or risky: Findings 3 to 8 of .review/pdmeta-r2.md are open and untouched. Finding 6 (a missing or broken hashtag list deletes every item's rows) now also applies to switched-off, paused and no-token runs. Cleanup needs the daily command to keep running even while the source is off.

## Founder said
nothing

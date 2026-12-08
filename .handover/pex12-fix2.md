Status: finished
Model and effort I ran as: sonnet, medium

What I did: `pair_ok` in `dedupe.py` now blocks a pair only on a contradiction (an "ask" or "apart" verdict, no verdict with starts more than 90 minutes apart, or venues that are apart), so a dateless or venue-less post no longer splits a live event (finding 1).
In `writer.py`, `_publish_event` always looks up the ticket-link holder before any insert and refuses a removed or held one (findings 2 and 4); `_candidate_fields` no longer suggests a removed or held listing through the link (finding 5). Test title for finding 3 is "Amapiano Rooftop Party".

Files changed:
- services/discovery/src/discovery/dedupe.py
- services/discovery/src/discovery/writer.py
- services/discovery/tests/test_event_matching.py
- services/discovery/tests/test_writer_live_match.py
- services/discovery/tests/test_writer.py
- services/discovery/tests/fixtures/event_pairs.json (new key `one_event_groups`: T1, T1b; the 60 pairs unchanged)
- .handover/pex12-fix2.md

Wiring files touched: services/discovery/src/discovery/writer.py (`_publish_event` backstop, `_candidate_fields` fallback)

Tests run and result:
- `cd services/discovery && uv run pytest -o addopts="" -q tests/test_event_matching.py tests/test_writer.py tests/test_writer_live_match.py tests/test_clean_and_score.py tests/test_review_regressions.py tests/test_review_round1.py tests/test_store_freshness_takedown.py tests/test_merge_review.py tests/test_adapters.py tests/test_b26lite.py`: pass. `261 passed, 78 skipped`. Printed `event pairs: wrong merges 0 of 30; true merges 27 of 30`. The 78 skips need the database: not run.
- New T1/T1b tests failed on the old `dedupe.py` (4 failed), pass now. The new takedown and suggestion tests failed on the old `writer.py` (4 failed), pass now.
- `uvx ruff check src/discovery/dedupe.py src/discovery/writer.py`: 8 findings, the same 8 as the base (none new).
- `tests/test_writer.py` on Postgres: NOT RUN (no Postgres with PostGIS and pgvector here; none installed, as told).

Self-check against the brief:
- T1b and T1: group tests `test_a_post_missing_a_fact_joins_the_event_instead_of_splitting_it[T1b|T1]` (one cluster of 3, both input orders) and the two-run store tests `test_a_live_event_stays_live_when_a_later_post_misses_a_fact[sqlite-T1b|sqlite-T1]` (save first two live, re-run `dedupe` with the post plus `store.stored_members()`, one cluster, same item id, still `live`).
- A4, A4b, A5, A9 and kept-apart: the existing group and keep-apart tests pass unchanged (pairs more than 90 minutes apart, at two venues, or "apart" on the series link).
- Removed listing with the ticket link, unlike title: `test_a_removed_listing_with_the_same_link_blocks_a_sighting_with_an_unlike_title` (refused, nothing inserted). Held: `test_a_listing_under_a_takedown_with_the_same_link_blocks...`. `test_the_unlike_title_sighting_is_not_matched_by_the_matcher_alone` proves the matcher finds nothing, so the backstop is what refuses.
- Series date more than 3 hours from the link holder: `test_a_series_date_over_three_hours_from_the_link_holder_is_still_published` (and the older other-week test).
- `_candidate_fields` never names a removed or held listing: `test_the_console_never_suggests_a_removed_or_held_listing_through_the_link` (both cases); a live holder is still suggested.
- Finding 3 title: `_party_listing` defaults to "Amapiano Rooftop Party". Offline `find_live_match` on the fixture item against a live row of that title gives "same" (checked by a scratch script, venue name text only).
- Labelled set: 0 wrong merges, 27 of 30 true merges (`test_done_when_no_wrong_merge_and_27_of_30_true_merges` passes).
- Finding 4 (backstop never fires for live/hidden/removed rows): settled. The lookup is now unconditional, so it is the takedown guard. The old test `test_the_ticket_link_lookup_backs_up_a_row_the_window_did_not_read` still passes with its stand-in (a live row the window did not read).
- Comments: the `pair_ok` docstring and the backstop comment were rewritten to match.

Known limits:
- A live holder of the link that the window DID read and the matcher did not match (unlike title) still publishes a new listing without the link, as before. Only removed and held holders are refused.
- A group of three where one pair has no verdict and sits within 90 minutes at an unknown venue relation now joins; the earlier strict rule would have split it. A and C that are each "same" with B but have no verdict between them will chain. Only missing facts allow this, never a contradiction.
- Finding 6 (refuse when a live and a removed listing both match "same") is not mine and unchanged.
- The SQL (`_events_near`, `private.discovery_listing_held`) and `tests/test_writer.py` ran on no database.

What is left or risky:
- Run `tests/test_writer.py` once on Postgres built from `supabase/migrations` (`bash scripts/test-db.sh`); it holds the finding 3 tests and the Postgres store variants of the new tests.
- One targeted fresh review follows (no round 3).

## Founder said
nothing

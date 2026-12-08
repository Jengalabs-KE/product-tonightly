Status: finished
Model and effort I ran as: sonnet, medium

What I did: Fixed findings 1 to 4 and 11 in `dedupe.py` (90-minute rule, session check on sure keys, generic links, all-pairs guard) and wired `match_live_event` into the live writer for findings 5, 6 and 7 (live, hidden and removed rows read; "ask" queued with the listing as `suggested_match_id`).
Attacks A1, A2, A3, A3b, A3c, A3d, A4, A4b, A5, A9, A10 are tests (16 failed on the old code, all pass now).

Files changed:
- services/discovery/src/discovery/dedupe.py
- services/discovery/src/discovery/writer.py
- services/discovery/tests/test_event_matching.py
- services/discovery/tests/test_writer_live_match.py (new, no database)
- services/discovery/tests/test_writer.py (Postgres variants added)
- services/discovery/tests/fixtures/event_pairs.json (s17 now "ask"; new `attacks` and `groups` keys; the 60 pairs stay 30 and 30)
- .handover/pex12-fix1.md

Wiring files touched: services/discovery/src/discovery/writer.py (`_publish_event`, `_candidate_fields`, new `_events_near`, `_match_live`, `_ask_which_listing`, `_suggested_live_match`, `find_live_match`, `SyncReport.asked`)

Tests run and result:
- `cd services/discovery && uv run pytest -o addopts="" -q tests/test_event_matching.py tests/test_clean_and_score.py tests/test_review_regressions.py tests/test_review_round1.py tests/test_writer.py tests/test_writer_live_match.py tests/test_store_freshness_takedown.py tests/test_merge_review.py tests/test_adapters.py tests/test_b26lite.py`: pass. `250 passed, 76 skipped`. Printed `event pairs: wrong merges 0 of 30; true merges 27 of 30`. The 76 skips need the database: not run (this includes my 4 new Postgres tests in `test_writer.py` and the Postgres store variants).
- Other pipeline tests (`test_cheap`, `test_extract_local`, `test_night_batch`, `test_plb26b_parsers`, `test_seedapply`, `test_seedprobe`, `test_social_*`, `test_basics`, `test_cli`, `test_schedule`): `451 passed, 11 skipped`.
- `uvx ruff check src/discovery/dedupe.py src/discovery/writer.py`: 8 findings, the same 8 as the base (none new).

Self-check against the brief:
- A1: `test_attack_pairs_of_different_events_never_merge[A1]` is "ask", with the reason "90 minutes apart" (`test_two_shows_2h30_apart...`). s06 (1 h) still merges: `test_doors_and_show_an_hour_apart_still_merge`.
- A2, A10: tests A2 (apart: session words on one page) and A10 (ask) in the same file.
- A3, A3b: tests A3, A3b, A3c (chat link), A3d (unknown link, unlike titles) all not merged; `test_an_organiser_link_is_not_a_sure_key`, and a link of unknown kind with alike titles still keys.
- A4, A5, A9: `test_groups_of_three_and_four_never_chain_through_a_third` (A4 four, A4b four, A5 three, A9 three; both input orders).
- Kept-apart and undo: `test_a_kept_apart_pair_stays_apart_through_a_third`, plus the existing undo tests all pass.
- Writer attaches with no or another link: `test_a_sighting_with_no_ticket_link...`, `...another_ticket_link_attaches_too` (no database).
- "ask" not published, queued with `suggested_match_id`: `test_an_ask_is_not_published...` and `test_the_console_candidate_suggests_the_matched_listing`.
- Removed or held refused; hidden attaches without showing; ticket-link backstop: one test each in `test_writer_live_match.py`. Postgres variants written in `test_writer.py`, not run.
- Labelled set: 0 wrong merges, 27 of 30 true merges (`test_done_when_no_wrong_merge_and_27_of_30_true_merges` passes).

Known limits:
- The set is now exactly at the bar (27 of 30). s17 (one ticket page, doors 2 h before the show, identical titles) cannot be told from A10 (two slots 2.5 h apart), so under the 90-minute rule it goes to a person. The queue grows a little for real doors-vs-show pairs 90 minutes to 3 hours apart.
- A link of unknown kind needs titles 0.6 alike. A real event with a bare ticket link and a very different title on the other source now is not a sure key (goes to the window rules or stays apart).
- The "generic" link lists (link-in-bio, social, chat hosts; organiser, venue, profile paths) are a hand-made list; unknown hosts are not covered.
- The all-pairs guard is strict: a group of three merges only if every pair is "same". A real group where one pair has no verdict (for example a dateless post and a post at another venue spelling) is split, and the pair goes to a person.
- Finding 7: the console reason text for an "ask" is the generic "mid_confidence" code (no new reason code added, since the console enum is outside this part). The reason is in the history row and the candidate's notes.
- Finding 10 (A6, two place IDs at one spot) is not mine and not fixed.
- Writer wiring is tested with stand-ins for the database calls; the SQL itself (`_events_near`, the `extensions.st_y` casts) and the real queue path ran on no database.

What is left or risky:
- Run `test_writer.py` on Postgres (`bash scripts/test-db.sh`): the 4 new tests and the SQL in `_events_near` are unproven there. Check that `events.performers`, `venue_location` and `listing_status` exist as the existing insert uses them.
- `_ask_which_listing` sets the item to `pending` and enqueues it; the next `store.save` keeps it pending while the queue row is open ("waiting for the open human check"). Worth one look on a real night run.
- Round 2 with a fresh reviewer follows.

## Founder said
nothing

Status: finished
Model and effort I ran as: opus, medium

What I did: Event matching v2 in `dedupe.py`. Sure keys (one listing at a source, one ticket link) merge when the facts agree. When sources disagree on start, venue or acts, the pair goes to a person. Partial matches also go to a person. Named sessions, two links on one ticket site and far-apart branches stay apart. No merge can join two doubtful records through a third. A new `match_live_event` checks a sighting against live listings. A labelled set of 60 made-up pairs, with tests.

Files changed:
- services/discovery/src/discovery/dedupe.py (event rules v2, `event_verdict`, `LiveEvent`, `LiveMatch`, `match_live_event`, the guard in `dedupe`; `event_match` kept as a thin wrapper)
- services/discovery/tests/test_event_matching.py (new, 76 tests)
- services/discovery/tests/fixtures/event_pairs.json (new: the labelled set of 60 pairs, made-up venues and acts only)
- .handover/pex12-build.md

Wiring files touched: none

Tests run and result:
- `uv run pytest -q tests/test_event_matching.py`: pass. `event pairs: wrong merges 0 of 30; true merges 28 of 30` / `75 passed, 1 skipped in 0.13s`. The skip is the Postgres run of the store undo test: not run, needs the database (no `DISCOVERY_TEST_DATABASE_URL` here). It passed on SQLite.
- Tests touched by the dedupe change (every file that runs the pipeline or dedupe): `tests/test_clean_and_score.py test_review_regressions.py test_review_round1.py test_writer.py test_store_freshness_takedown.py test_merge_review.py test_adapters.py test_b26lite.py test_event_matching.py`: `218 passed, 72 skipped in 4.04s`. `tests/test_cheap.py test_extract_local.py test_night_batch.py test_plb26b_parsers.py test_seedapply.py test_seedprobe.py test_social_fbtt.py test_social_fix1.py test_social_ig.py`: `429 passed, 2 skipped in 8.26s`. The skips are the Postgres variants: not run, needs the database.
- Lint: the package has no lint or typecheck setup. `uvx ruff check` on the two changed Python files shows only 2 findings, both already on `main` (the `Iterable` import and a `sorted()[0]` in `_place_candidate_pairs`). `py_compile` passes because the tests import the module.

Self-check against the brief:
- "0 wrong merges": `test_done_when_no_wrong_merge_and_27_of_30_true_merges`. 0 of the 30 "different" pairs merge.
- "27 of 30 true merges": the same test. 28 of 30 merge. The other 2 (s29, s30) are sources that disagree, and they go to a person by design (`test_sources_that_disagree_go_to_a_person_with_the_reason`).
- "undo still works": `test_undo_of_an_event_merge_in_the_store_splits_and_stays_split` (new). A store merge of two event sightings is undone, the keep-apart rules are written, and a re-run keeps them apart. Also `test_a_person_keeping_a_pair_apart_wins_over_a_sure_key`, and the existing full-pipeline `test_undo_merge_splits_and_stays_split` still passes.
- "Sure keys": pairs s01 to s04, s11, s12, s17, s19 to s20, s24, s27 merge on a key. The same key a week apart (d01, d22) stays apart.
- "Matching against live events": five `match_live_event` tests cover attach, ticket link, disagree, two matches and new. See the writer note below.
- "Sources disagree goes to a person": s29, s30 and d02, d30 come back as review pairs. They become `possible_duplicates` on both records, so scoring's `always_human` queues them.
- "A labelled set of 60 pairs": `tests/fixtures/event_pairs.json`, 30 same and 30 different. Each pair also says whether it should merge, ask or stay apart, and `test_each_pair_does_what_the_set_expects` checks all 60.

Known limits:
- The bar to merge on a title rose from 0.7 to 0.85. Pairs at 0.6 to 0.85 now go to a person instead of merging. The same goes for one ticket link with starts 3 to 24 hours apart, which v1 merged. The queue will grow a little. Watch the first night.
- "Two links on one ticket site means two events" assumes a ticket site lists each event once. If one source keeps an old link after the site changed its slug, the pair stays apart (two listings, not a wrong merge).
- The person's view of an "ask" shows the generic "possible duplicate of X (score s)" line from `scoring.py`. The exact why ("sources disagree on the start ...") is in `DedupeResult.review_pairs` but not yet in the queue reason. `scoring.py` is outside this part. pex60 (the "Same event?" view) is the natural place for it.

What is left or risky:
- **The writer is not wired to `match_live_event` yet.** The brief's file list names `services/discovery/writer.py (new)`. The real writer is `services/discovery/src/discovery/writer.py`, which is outside the list, so I did not touch it. The exact change, for the row that may touch it:
  1. In `LiveWriter._publish_event`, replace `same = self._existing_event_by_ticket(item.ticket_url, item.start)` with a read of live events from 1 day before to 1 day after `item.start`. Select `id, title, starts_at, place_id, venue_text, st_y(venue_location::geometry) lat, st_x(venue_location::geometry) lng, ticket_url, performers` from `events` where `listing_status = 'live'` and `starts_at` is between `item.start - interval '1 day'` and `item.start + interval '1 day'`. Build a `dedupe.LiveEvent` per row and call `match_live_event(replace(item, venue_place_id=cols["place_id"]), rows)`. Use the place UUID so it compares with `events.place_id`.
  2. `SAME`: use `listing_ids[0]` exactly as `same` is used today (removed or takedown check, `_link(..., "attached")`, `_event_sources`, last_seen update).
  3. `ASK`: do not publish. Call `self.store.history(item.id, now, "same_event_question", {"listings": m.listing_ids, "why": m.why})` and queue the item, as `_held_without_new_source` does. pex60 shows it.
  4. `None`: publish as today.
  5. Keep `_event_with_ticket` for the "another date of the series holds the link" case.
  Test: a writer test on Postgres (needs the database).
- Postgres variants of the store tests were not run (no database in this cloud session).

## Founder said
nothing

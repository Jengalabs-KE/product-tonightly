Status: finished
Model and effort I ran as: sonnet, medium
What I did: Major 1: an event is searched only when its title is its known venue (the linked place) plus event, activity, filler and joining words; the venue name must pass the person check. Major 2: `ranking.youtube_item_blocked` event branch now also blocks on a removed place, a takedown hold on the place, and a venue opt-out matching `venue_text`; the place-removed trigger now also deletes the counts of events at that place. Test setup fixed (events always have a venue, only `pdytb_takedown_youtube` is disabled).
Files changed: services/ingest/tonightly_ingest/youtube.py, services/ingest/YOUTUBE.md, services/ingest/tests/test_youtube.py, services/ingest/tests/test_youtube_db.py, supabase/tests/pdytb_youtube_counts_test.sql, supabase/migrations/20261209114000_pdytb_youtube_counts.sql, .handover/pdytb-fix2.md
Wiring files touched: supabase/migrations/20261209114000_pdytb_youtube_counts.sql (edited in place; no second migration)
Tests run and result:
- `python3 -m pytest -q -p no:cacheprovider tests/test_youtube.py tests/test_youtube_db.py`: pass, `86 passed, 14 skipped` (14 database cases skip without DATABASE_URL).
- `ruff check tonightly_ingest tests`: pass, `All checks passed!`.
Self-check against the brief:
- Six titles not searched, no name in the log: `test_events_with_a_name_left_in_the_title_are_not_searched` (six review titles plus the three older ones; checks the run log for names).
- Venue-only title searched, no linked place not searched: `test_event_whose_title_is_only_its_venue_is_searched`, `test_event_with_no_known_or_person_like_venue_is_not_searched` (empty venue case).
- venue_text opt-out blocks and deletes counts: pytest `test_event_with_only_venue_text_follows_a_venue_optout` and `..._source_venue_optout`, pgTAP section after the organiser check. Owed (no database here).
- Removed place: pytest `test_event_at_a_removed_place_...`, pgTAP. Owed.
- Place under takedown hold: pytest `test_event_at_a_place_under_a_takedown_hold_...`, pgTAP. Owed.
- Test events: `add_event` falls back to a `venue_text`; the pgTAP events insert has a venue_text or place on every row; the only trigger disabled on `takedown_requests` is `pdytb_takedown_youtube`.
- Earlier tests pass. Fixtures changed: the `event()` helper in test_youtube.py now defaults to venue "Kifaru Lounge"; "Second Party at Kifaru Lounge" and "First Party at Kifaru Lounge" became "Party at Kifaru Lounge" and "Kifaru Lounge Party"; the old test asserting "Nviiri Live at Carnivore" is searched was replaced.
Known limits: An event with only `venue_text` and no linked place is never searched (by the brief's rule). A title word like "Sunday" or "Saturday" left beside the venue also causes a skip; this errs on the safe side.
What is left or risky: Findings 4 to 8 left as minors/lows (norm() matching, name opt-out over-blocking chains, merge families, pgTAP section 6 order, sweep cost). The SQL, the 14 skipped pytest database cases and the pgTAP file have never run: owed to the server gate. In the pgTAP file I did not reorder section 6 (finding 7).

## Founder said
nothing

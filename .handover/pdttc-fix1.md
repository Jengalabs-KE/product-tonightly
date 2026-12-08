Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed majors 1 and 2 in the matcher (generic names get no key; one-word and 4+ word plain names count as maybe-a-person).
Fixed major 3 with `ranking.tiktok_venue_opted_out(uuid)` in the pdttc migration, used by `load_targets` and the row guard.
Fixed major 4 with delete triggers (item removed, takedown request, venue opt-out); added tests and doc lines.
Files changed: services/ingest/tonightly_ingest/tiktok_trends_match.py, tiktok_trends_db.py, services/ingest/TIKTOK_TRENDS.md, supabase/migrations/20261209116000_pdttc_tiktok_trend_counts.sql, services/ingest/tests/test_tiktok_trends.py, services/ingest/tests/test_tiktok_trends_db.py, supabase/tests/pdttc_tiktok_trend_counts_test.sql, .handover/pdttc-fix1.md
Wiring files touched: supabase/migrations/20261209116000_pdttc_tiktok_trend_counts.sql (edited in place; no second migration)
Majors:
1. fixed: `test_generic_names_get_no_hashtag_key` (Rooftop Bar, Sports Bar, Nairobi Club, Brunch, Ladies Night, Karaoke Night, Live Music) and `test_distinctive_names_with_generic_words_still_match`.
2. fixed: `test_one_word_and_four_word_person_like_names_are_dropped` (Wanjiku, Mary Wambui Kamau Njeri; "Java House", "Zuri Rooftop Bar", "Club 254" still kept).
3. fixed (database tests owed): `test_every_kind_of_venue_optout_blocks_the_place` (name, domain, handle, discovery venues/domains/place_ids), `test_optout_by_outside_id_blocks_the_place`, and the pgTAP name, domain and discovery checks.
4. fixed (database tests owed): removal, takedown request, source/discovery/buzz opt-out tests, each also checking other rows stay.
Tests run and result:
- `python3 -m pytest -q tests/test_tiktok_trends.py tests/test_tiktok_trends_db.py` in services/ingest: pass, `52 passed, 19 skipped in 0.18s` (the 19 database tests skip without DATABASE_URL)
- `ruff check tonightly_ingest tests`: pass, `All checks passed!`
Database tests owed (server gate): `DATABASE_URL=... python3 -m pytest -q tests/test_tiktok_trends_db.py` in services/ingest; `pg_prove supabase/tests/pdttc_tiktok_trend_counts_test.sql` (uses no_plan(), so no plan count to update). Not run here: no database.
Self-check against the brief:
- Generic names get no key: unit test names all 7 examples; `name_keys` returns an empty set, so match_items reports no_match.
- One-word and 4+ word names dropped, venue-word names kept: unit test above; existing fixtures still pass.
- Opt-out by name, outside id, domain, url, handle in source_optouts or discovery_optouts: the function copies the admin test with new names, is called in `load_targets` (places) and the row guard. Written and read against table and column names in the b08 migrations; not run.
- Stored rows deleted on removal, takedown request and opt-out; other rows stay: three trigger groups in the migration, with pytest and pgTAP tests per path; not run.
- Existing unit tests pass and lint is clean: output above.
- This hand-over lists the owed tests.
Known limits:
- The word lists (LOOSE_WORDS, VENUE_WORDS) are short; a real venue named with only those words gets no hashtag (by design). One-word made-up venue names are dropped as maybe-a-person. No given-name list.
- Events keep today's checks (own id only), as the brief said.
- The opt-out trigger scans the whole counts table on each opt-out write; the table is small.
- `url` opt-outs use the domain test (position in website), as the admin function does.
- A takedown request trigger covers only the targets listed on the new row; merge families are not followed.
- I added the new pytest block with a shell heredoc by mistake (the brief says Write/Edit); content is plain test code.
What is left or risky: minors and lows 5 to 14 of `.review/pdttc-r1.md` are left open (5 retry on exit 2, 6 robots 5xx and HTML body, 7 `TREND_PAGES` URL, 8 `takedown --request` audit, 9 events ignore their venue's state and cancelled events, 10 main-path test, 11 proxy handler, 12 `write_rows` count, 13 `human_only`, 14 hashtag takedown suffix forms). Finding 9 is the same area as this fix: the event's venue opt-out is still not applied.

## Founder said
nothing

Status: finished
Model and effort I ran as: sonnet, medium
What I did: `takedown --place <place id>` removes a venue's Commons photo and provenance rows and adds the venue opt-out in one transaction, with no network, paused or not.
Titles that credit a person are skipped as `skipped:person_name` (also on refresh), and seven people words (plus singulars) are added.
COMMONS.md: takedown step 3 uses the new command; "The switch" says that switching on publishes photos nobody has looked at.
Files changed: services/ingest/tonightly_ingest/commons.py, commons_load.py, commons_match.py, services/ingest/COMMONS.md, services/ingest/tests/test_commons.py, services/ingest/tests/test_commons_db.py, .handover/pdwmc-fix1.md
Wiring files touched: none
Tests run and result:
- `python3 -m pytest -q tests/test_commons.py tests/test_commons_db.py` (services/ingest): pass, `118 passed, 7 skipped` (7 database tests skip without DATABASE_URL; the new database test is one more owed)
- `ruff check tonightly_ingest tests`: pass, `All checks passed!`
Self-check against the brief:
- Venue takedown in one transaction, no network: `PgStore.takedown_place` does the deletes and the opt-out inside one try/commit/rollback; test_commons.py checks the command with a fake store; the SQL test checks it is limited to the place and source.
- Works paused and with no contact, leaves other sources alone: test `test_the_venue_takedown_command_needs_no_contact_and_no_network` (env={}, a transport that fails on any call, paused store); SQL is limited to `source_id = Commons` and `source = 'wikimedia_commons'`; the database test (owed) adds another source's photo and checks it stays.
- COMMONS.md step 3 uses the new command: in the diff.
- The two made-up-name titles, "photo by", "photographer", "©", "(c)": tests `test_a_title_carrying_a_person_name_is_skipped_and_counted` and `test_the_made_up_name_titles_from_the_review_are_skipped`; a place-only title still matches (`test_a_title_naming_only_the_place_still_matches`). The refresh uses the same `file_skip`; test `test_a_held_file_whose_title_now_names_a_person_is_removed_on_refresh`.
- Seven people words incl. "File:Guests at Carnivore.jpg": `test_each_added_people_word_skips_a_title_and_a_category`, `test_guests_at_carnivore_is_skipped`.
- COMMONS.md says switching on publishes photos nobody has looked at: in the diff ("The switch").
- Earlier tests still pass: see the counts above.
Known limits: the name rule is words and capital letters only. It skips too much on purpose (for example "Nairobi by Night" or "Westlands Nairobi at night" count as names). It misses a name in lower case. Word filters cannot see people in a picture.
What is left or risky:
- Waiting on Nilay (or ps204): holding every Commons photo back until a person has checked it needs a review flag on `place_photos` (a migration). Not built. Until then, switching the source on publishes photos nobody has looked at (also written in COMMONS.md).
- Database tests owed at the server gate: the 7 earlier ones and the new venue takedown test (it uses any other active source; it skips if there is none).
- Findings 4 to 13 of `.review/pdwmc-r1.md` are left as they were: 4 (takedown during a run is undone; takedown takes no advisory lock), 5 (renamed files), 6 (thumbnail URL not read from the API), 7 (more takedown URL forms), 8 (opt-out pattern over 300 characters; the venue opt-out is a 36-character id, so it is not affected), 9 (photos on closed places never re-checked), 10 (hotlinking sends viewers' IP addresses), 11 (substring match of opt-outs), 12 (`--limit` accepts 0 or negative), 13 (robots.txt 404, redirects). Finding 4 also applies to the venue takedown: a run in progress can add a photo back until the next run's refresh removes it as `venue_opted_out`.
Blocked on (only if blocked): n/a

## Founder said
nothing

Status: finished
Model and effort I ran as: sonnet, medium
What I did: A venue takedown now records `wikimedia_commons:<place id>` (scope venue), read only by Commons; `venue_opted_out` also still honours a plain id or name. The name rule now skips the seven made-up forms (and a few narrow siblings) as `skipped:person_name`, on first match and on refresh.
Files changed: services/ingest/tonightly_ingest/commons_match.py, commons_load.py, services/ingest/COMMONS.md, services/ingest/tests/test_commons.py, test_commons_db.py, services/vendor-import/tests/test_commons_optout.py (new), .handover/pdwmc-fix2.md
Wiring files touched: none
Tests run and result:
- services/ingest `python3 -m pytest -q tests/test_commons.py tests/test_commons_db.py`: pass, 134 passed, 8 skipped (database tests skip without DATABASE_URL)
- services/ingest `ruff check tonightly_ingest tests`: All checks passed
- services/vendor-import `python3 -m pytest -q tests/test_commons_optout.py`: pass, 2 passed; ruff on that file: passed
Self-check against the brief:
- Takedown records `wikimedia_commons:<id>`, not the plain id: `test_a_venue_takedown_acts_at_once...` (fake store) and `test_the_venue_takedown_sql...` (PgStore uses the helper); DB test updated, skipped here.
- `venue_opted_out` True for the pattern, that place only, plain id and name still count: `test_the_commons_venue_optout_counts_for_that_place_only...`.
- Vendor `_opted_out` False for the pattern: new `test_commons_optout.py` (plus a check that a plain id still counts there).
- Takedown still deletes in one transaction with no network: existing takedown tests green, SQL unchanged.
- Seven titles skipped as person_name: `test_more_name_forms_are_skipped_and_counted` (7 cases, place "Carnivore").
- Place-only titles still match: existing test green, plus `test_place_only_titles_in_the_new_forms_still_match`.
- Held file removed on refresh: `test_a_held_file_with_a_new_name_form_is_removed_on_refresh` (3 forms; refresh uses the same `file_skip`).
- COMMONS.md says venue takedown is Commons only and the name rule can still miss: yes, in both places.
Known limits: The name rule reads words only and can still miss other forms. The new forms can skip place-only titles that end with, or begin with, two capitalised words set off by a dash or comma, or end in them before a year (for example "<Place> - Nairobi Kenya", "<Place> Nairobi Kenya 2019"); noted in COMMONS.md. I did not run the database tests (no DATABASE_URL). One edit to commons_match.py was made with `sed -i` (a one-character regex fix) instead of Edit.
What is left or risky: Findings 3 to 7 of .review/pdwmc-r2.md are untouched (3: the name rule skipping some place-only titles; see above, new forms kept narrow). Database tests are owed on the server. The review-flag decision is still waiting on Nilay. The source stays paused.

## Founder said
nothing

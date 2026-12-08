Status: finished
Model and effort I ran as: sonnet, medium
What I did: The migration now reads `raw_facts -> 'category_labels'` first (the ps201 key), with `categories` and `fsq_category_labels` as fallbacks.
The whole Foursquare label path now reaches `classify_kind`; " shop"/" store" means everyday only under "Retail" or "Business and Professional Services".
Nothing under "Dining and Drinking", "Nightlife Spot" or "Arts and Entertainment" is everyday; it maps to a kind or stays unclear. A bare " shop"/" store" label not in the table is unclear.
Files changed: supabase/migrations/20261209140300_ps203_place_kinds.sql; services/ingest/tonightly_ingest/categories.py; services/ingest/tonightly_ingest/categorise.py; services/ingest/tests/test_categories.py; services/ingest/tests/test_categorise.py; supabase/tests/ps203_place_kinds_test.sql; .handover/ps203-fix1.md
Wiring files touched: supabase/migrations/20261209140300_ps203_place_kinds.sql (edited in place)
Tests run and result:
- `python3 -m pytest -q tests/test_categories.py tests/test_categorise.py tests/test_categorise_db.py` (in services/ingest): pass. `117 passed, 2 skipped` (the skips are the database tests)
- `ruff check tonightly_ingest tests` (in services/ingest): pass. `All checks passed!`
Findings: 1 and 2: fixed. 3-6: left (minors)
Database tests owed: run `supabase/tests/ps203_place_kinds_test.sql` at the server gate. New section 7b has three cases:
- a ps201-shaped `fsq` row with `category_labels` gives whole paths
- the old `categories` key still works
- the old `fsq_category_labels` key still works
Self-check against the brief:
- A `fsq` row with `category_labels` gives its labels: the migration reads that key first. The test is owed because there is no database here.
- The six shop labels under "Dining and Drinking" are never everyday: cases in `test_categories.py` (all unclear) and `test_categorise.py` (`Pending.from_row` to `guess()` over the whole path), both passing.
- A "Nightlife Spot" or "Arts and Entertainment" label ending "shop" or "store" is never everyday: one case each, passing.
- "Retail > Clothing Store" is still everyday: cases in both test files, passing.
Known limits:
- The six shop labels are left unclear (the model decides), not mapped to a kind.
- Bare "Clothing Store" or "Shop" labels with no path are now unclear; before, they were everyday.
- The new database test inserts the `fsq` row into `sources` itself, because that row comes from the ps201 migration, which is not on this branch.
- The new test file section is untested here (no database).
What is left or risky: Nothing. The database test run is the one thing owed.

## Founder said
nothing

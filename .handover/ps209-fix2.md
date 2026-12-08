Status: finished
Model and effort I ran as: Sonnet, medium
What I did: Finding 2: the 3-per-voice cap moved from the parser to `buzz_rows`, applied after self and paid posts are taken off.
Finding 1: `own_takedown_event` now empties, rejects and closes the candidate and console item linked to each taken-down waiting item.
Added Python and pgTAP cases for both.

Files changed:
- services/own-import/tonightly_own/formats/own_trends_v1.py (parser keeps raw mentions)
- services/own-import/tonightly_own/importer.py (cap after net)
- services/own-import/tests/test_import.py (new cap test)
- supabase/migrations/20261209100005_ps209_06_own_takedown.sql (edited in place)
- supabase/tests/ps209_own_import_test.sql (queue row with candidate and open console item)
- .handover/ps209-fix2.md

Wiring files touched: supabase/migrations/20261209100005_ps209_06_own_takedown.sql

Tests run and result (in services/own-import):
- `python3 -m pytest -m "not db"`: pass, "29 passed, 2 skipped" (run before the hand-over; no code change since)
- `ruff check .`: pass, "All checks passed!"
- `ruff format --check .`: pass, "25 files already formatted"
- pgTAP: not run (no PostGIS, pgvector and pgTAP stand-in here).

Database tests owed (server gate): supabase/tests/ps209_own_import_test.sql (new cases in section B, after "its history is gone"). The new SQL has not been executed.

Self-check against the brief:
- Voices 5/mentions 30/self 10/paid 5 stores 15 and voices 2/mentions 20/self 10/paid 4 stores 6: Python test `test_own_trend_cap_applies_after_self_and_paid_are_off` (passes).
- Net above 3 x voices is capped: same test, voices 2, mentions 40, self 1 gives 6 (passes).
- All-self row skipped and counted, voices never above stored mentions: same test (voices 7, mentions 9, self 9 skipped, counted) and the older all-self test, both pass.
- Takedown of a waiting event: SQL empties `candidates.fields` and `evidence`, sets decision `rejected`, and sets `verification_queue` to decided/reject (this also closes the submission through the existing trigger). pgTAP asserts it; not run (owed).
- Other candidates untouched: pgTAP asserts a second candidate of the same source (not linked to the item) stays queued/open with its text; SQL also filters on `source_id = p_source`. Not run (owed).
- Shared events keep their text: unchanged, since only `gone` items (no other source left) are touched.

Known limits: the pgTAP case has no decoy candidate from another source (no easy source row in the test setup); that case is only covered by the `source_id` filter in the SQL. A candidate linked only through an already-resolved queue row of a gone item is also cleared (intended).
What is left or risky: the SQL and pgTAP need the server run before merge.

## Founder said
nothing

Status: finished
Model and effort I ran as: sonnet, medium
What I did: In the pgTAP file, event removal is now checked on a throwaway event (`...0d7e02`); the reset line is gone, so `...0d7e01` is never removed.
The Purge section now puts a row for the live event `...0d7e01`.
Files changed: supabase/tests/pdttc_tiktok_trend_counts_test.sql, .handover/pdttc-fix2.md
Wiring files touched: none
Majors: 1 fixed. New assertions: 'the throwaway event has a row before it is removed' (1), 'removing an event deletes its rows' (0, on hashtag testplacethrowawaynight), 'one row before the purge' (1), 'a purge deletes the source's rows' (0).
Tests run and result: `python3 -m pytest -q tests/test_tiktok_trends.py tests/test_tiktok_trends_db.py` in services/ingest: pass. `52 passed, 19 skipped in 0.22s` (database tests skip without DATABASE_URL).
Database tests owed (server gate): supabase/tests/pdttc_tiktok_trend_counts_test.sql (pgTAP, against the migrations). Not run here.
Self-check against the brief:
- `grep -n listing_status` on the pgTAP file: hits at lines 17, 26, 91, 119, 147 are column lists of inserts; line 134 sets a place to `removed` (stays removed, nothing expects it back); line 153 sets the throwaway event `...0d7e02` to `removed` (never reset). The `update ... 'live'` line is gone. Nothing relies on a removed row becoming live. In test_tiktok_trends_db.py, lines 271 and 273 set removed and nothing sets live again.
- Throwaway event: put gives 1 row (asserted), removal trigger deletes it, asserted 0.
- Purge trace: e01 row 'testplacejazznight' is deleted by the hashtag takedown and blocked after. a01 rows are deleted by the takedown and blocked after. a02/a04/a03/a05/a06/a07 never stored. a08/a09/a0a are deleted by their triggers. a0b is deleted by the explicit delete. e02 is deleted by removal. So the table is empty; the Purge put for live e01 ('testplacejazznightnairobi') gives exactly 1; the purge then deletes that real row, giving 0.
Known limits: SQL not run (no database here); read against the triggers only.
What is left or risky:
- Findings 2 to 8 of .review/pdttc-r2.md (minor and low) are left open, as the brief says.
- b25_001 point (by reading, not run): packages/ranking/sql-tests/b25_001_rights_test.sql asserts no role (including service_role) has select/insert/update/delete on any `ranking` table, and its set_eq lists exactly the functions service_role may execute. The pdttc migration (lines ~213 to 221) grants service_role all four rights on ranking.tiktok_trend_counts and ranking.tiktok_trend_optouts, and execute on ranking.tiktok_venue_opted_out and ranking.tiktok_trend_takedown. Neither is in that list, so the 'no role has any right' and 'exactly the functions' assertions will fail at the server gate. Fix (outside my files): either revoke table rights and run the job through functions, or add the two functions to the set_eq list and make the first check exclude these two tables, plus a decision on whether the job should keep direct table rights.

## Founder said
nothing

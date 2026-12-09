# pdttc check 2 (targeted, not a round)

Check: 2
Fixed: 1
Still open: 0
Tests: pass

Reviewer tier: sonnet, effort medium. Python run: `52 passed, 19 skipped in 0.31s` (the 19 are the database tests, skipped without DATABASE_URL). The pgTAP result is from reading; the pgTAP file needs a Supabase database and this session has none (owed to the server gate).

## The major: fixed

Fix: `supabase/tests/pdttc_tiktok_trend_counts_test.sql:146-156`. The removal check now uses a throwaway event (`...d7e02`), and the old `update ... set listing_status = 'live'` reset is gone. The live event `d7e01` is never removed, so the Purge put at line 159 is no longer dropped by `private.admin_keep_removed`.

Trace, row by row:
- Insert of `d7e02` (line 147-149) has the same shape as `d7e01` (line 26-28): live, place `d7a01` (live), Nairobi city, `starts_at` four days out. It differs only in id, title and time. No new constraint or trigger is hit.
- `put` for `d7e02` passes the source switch (unpaused at line 42), and `tiktok_trend_row_allowed` lets it through (no opt-out, no takedown hold, event is live). Count by hashtag = 1 (line 151).
- Setting `d7e02` to `removed` goes live to removed. `admin_keep_removed` returns `new` unchanged when `old.listing_status <> 'removed'`, so the update lands. `events_pdttc_removed` then deletes the rows. Count = 0 (line 154).
- Before Purge, the table holds nothing. Rooftop and jazznight rows went by takedown, the three `later*` rows by their removals, `stays` at line 156, and the throwaway by removal. The Purge put at line 159 uses hashtag `testplacejazznightnairobi`, which the hashtag opt-out on `testplacejazznight` does not match (exact match). Count = 1 (line 160). Purge, then count = 0 (line 162). `private.purge_source` inserts into `purge_runs` and the `pdttc_purge_tiktok_trends` trigger deletes by `source_id`.
- The file uses `no_plan()` (line 9), so there is no `plan(N)` count to drift.

Would it fail if the code did nothing? Yes. If the removal trigger did nothing, line 154 reads 1, not 0. If the purge trigger did nothing, line 162 reads 1, not 0. Both assertions are now preceded by a count of exactly 1, so neither passes by accident.

No other assertion was weakened or dropped. The event removal check is by hashtag instead of `kind = 'event'`, which is tighter.

## Seen outside the fix

`packages/ranking/sql-tests/b25_001_rights_test.sql` will fail on this branch. Confirmed by reading.

- Lines 10-15: asserts that no role, `service_role` included, has any table right on any table in `ranking`. The migration grants select, insert, update and delete on `ranking.tiktok_trend_counts` and `ranking.tiktok_trend_optouts` to `service_role`. The count would be 2, not 0.
- Lines 22-41: `set_eq` lists exactly the functions `service_role` may execute. The migration grants execute on `ranking.tiktok_venue_opted_out` and `ranking.tiktok_trend_takedown`, which are not in the list.
- Lines 46-50 (search_path pinned) and 18-20 (RLS on) are fine: the new security-definer functions pin `search_path = ''`, and both tables have RLS on.

Severity: minor. It is a failing test, not a wrong result in the product, and it is a doc-and-test mismatch with a deliberate design choice (the job reads and writes through the service key). But it will turn a gate red, so it needs fixing before merge.

Suggested fix, either route:
1. Update b25_001: add the two tables as an allowed exception at line 10-15 (e.g. exclude `tiktok_trend_%`), and add `tiktok_venue_opted_out` and `tiktok_trend_takedown` to the `set_eq` list with a comment "pdttc: service key only".
2. Or move the table access behind two security-definer functions so no table right is granted, as buzz does. That is a bigger change.

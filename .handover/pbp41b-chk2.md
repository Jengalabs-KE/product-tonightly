Status: finished
Model and effort I ran as: opus, high
What I did: targeted check 2 of pbp41b. Read only the fix2 diff (`5230d05f..61b0685a` on `oracle/pbp41b`) and
`.handover/pbp41b-fix2.md`. Probed `ranking.goodfor_url_key` and the new stored-link check on a bare local Postgres 16
(functions copied verbatim from the migration): 50 pattern-against-link cases and 23 link-check cases.
Result: both round 2 majors are fixed (probed). No new blocker or major. New: 1 minor (only utm_*, fbclid and gclid count
as tracking, so a page opt-out misses links that carry other tracking or share parameters, silently) and 3 lows.
Report: `.review/pbp41b-c2.md` (Check: 2, Fixed: 2, Still open: 0).
Files changed: .review/pbp41b-c2.md; .handover/pbp41b-chk2.md
Wiring files touched: none

Tests run and result:
- Function probes on a bare Postgres 16 cluster (port 5185, started and stopped by this session, data dir outside the
  repo): every case with an expected answer gave it.
- Not run: `supabase/tests/pbp_good_for_test.sql` and `supabase/tests/012_deletion_test.sql` (no PostGIS, pgvector or
  pgTAP here). The batched server database gate should run them.

Known limits: the hook and write-door paths with the new key are reasoned from the code, not probed end to end.

## Founder said
nothing

Round: 2
Findings: 1
Blockers: 0
Majors: 0
1. [low] supabase/migrations/20261209113000_pdgeo_area_names.sql:93 The caller check still lets `private.is_staff()` through, but execute is revoked from every app role, so that branch is dead and the error text says "only the service key". Harmless (no path for staff to reach it); drop `or is_staff()` or keep it as a second lock. The README ("app users, staff included, cannot call it") matches the grants, not the function body.
Tests: fail
Verdict: minors only

Tests line: NOT RUN here, so `fail` means "no pass to show", not a red result. `pytest tests/test_geonames.py tests/test_geonames_db.py` stops at collection in this container (duckdb and other deps missing; I tried one `pip install duckdb`, more errors followed, I stopped). This session has no database, so pgTAP `pdgeo_area_names_test.sql`, `001_coverage_test.sql` and `005_purge_drill_test.sql` are OWED on the server gate. fix1's hand-over has its own output: `40 passed, 9 skipped`, pgTAP 40/40, 72/72, 1595/1595 on the Mac, plus a red run of 001 on the old code (3 not ok), and a self-check. So the hand-over requirement is met.

## Round 1 majors

1. Schema check (001) would go red: FIXED.
   - `001_coverage_test.sql:20-23` adds `area_names` to `anon_readable`; `:103-105` adds `area_name_taken_down` to the allowed helper list.
   - Migration `:106-111`: execute on `area_name_taken_down`, `area_name_key` and `area_name_takedown` is revoked from public, anon, authenticated and service_role; `area_name_taken_down` is granted back to anon, authenticated and service_role (the RLS helper); `area_name_takedown` is granted to service_role only. The RLS helper is security definer, so `area_name_key` needs no app grant.
   - New 001 checks at `:252-262` test the takedown (service only) and the key and purge hooks (no app role). They would fail on the old grants. fix1 also recorded the red run on old code.
   - Caller check (migration `:91-93`): `caller_role()` is the JWT role claim, then `role`, then `session_user`. anon and authenticated cannot execute the function at all, so they never reach the check. No other function calls it (grep: the loader inserts into the takedown table directly on the service connection). Staff passing the in-function check is moot: no grant. No way through found.
   - The changed assertions in `pdgeo_area_names_test.sql:45-63` are not weakened. They now run the takedown as `service`, and add two new refusals (staff `mo` and `anon`, both 42501). Carol's refusal stays. The tests are stricter than before.

2. Purge left names and history: FIXED.
   - Migration `:134-175`: `after insert on public.purge_runs` trigger (`pdgeo_purge_started`), same pattern as pex20 and pbp41. It deletes `area_names` where `source_id = new.source_id`, then deletes history by `row_id = any(ids)` or `row_data->>'source_id'`, so the history rows the delete itself wrote also go. `area_names_history` is a plain table (not append-only), so the delete is allowed. Counts go to the purge report through a transaction-local setting and a `before update` trigger, merged top-level (`area_names`, `area_names_history`), which does not clash with pex20's nested `activities` key. Both functions are revoked from every role (checked in 001).
   - Takedowns are not touched (the delete is only on `area_names` and its history), so a taken-down name stays hidden after a reload.
   - Other sources: the delete is scoped by `source_id`. The test adds a second source with a name and its own history row, and checks both survive (`pdgeo_area_names_test.sql:~140-145`). Counts, no-leftovers and takedown-list-stays checks are at `:~128-139`; they would fail without the trigger.
   - Does not break other purges: the trigger returns null when the source has no `area_names`, sets no report value, and the report trigger does nothing without one. The purge drill 005 passed on the Mac (72/72) per fix1; re-run owed here.
   - Known limit (history match on row_id or `source_id`): the loader never changes `source_id`, and `on delete restrict` blocks changing it through a source delete. Not an issue.

Rules check: no secrets, personal data or hard-coded paths in the diff; no change to `main`; the 24-hour takedown rule now holds for a source purge.

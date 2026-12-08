Round: 1
Findings: 2
Blockers: 0
Majors: 2
1. [major] supabase/migrations/20261209113000_pdgeo_area_names.sql:105 The repo's schema check `supabase/tests/001_coverage_test.sql` will go red: `area_names` is granted to anon but is not in its `anon_readable` list (line 14), and `private.area_name_taken_down` and `private.area_name_takedown` are executable by `authenticated` but are not in its allowed function list (line 91). The takedown function also breaks the repo rule that takedown and purge functions are for the service key only (compare `private.activity_takedown`, checked at 001 line 241). Fix: add `area_names` to `anon_readable` and `area_name_taken_down` to the allowed helper list in 001 with a comment; revoke execute on `private.area_name_takedown` from authenticated (service key only, as activity_takedown), and add a check for it in 001.
2. [major] supabase/migrations/20261209113000_pdgeo_area_names.sql:21 A purge of the `geonames` source (`private.purge_source`) leaves every `public.area_names` row and its history in place, so the 24-hour "removed from every source and cache" rule (plan 19 item 2.13, DECISIONS #46) does not hold for this table; unpausing later serves the purged names again. The builder's reason (it would mean redefining the large function) does not stand: the repo already hooks purges with an `after insert on public.purge_runs` trigger (pex_01_activities.sql:586, pbp41b_01_good_for.sql:688, b27_01_vendor_import.sql:361). Fix: add such a trigger that deletes `area_names` rows for the purged source and their `area_names_history` rows, and add a purge-drill check.
Tests: fail
Verdict: fix needed

Draft: review in progress. Tests not run yet.

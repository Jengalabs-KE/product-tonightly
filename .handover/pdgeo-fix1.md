Status: finished
Model and effort I ran as: opus, medium (Mac seat mac-plansy-b)
What I did: Fixed both majors of .review/pdgeo-r1.md. The schema check now lists area_names and
area_name_taken_down, and the takedown function is for the service key only, with a new 001 check. A purge of the
geonames source now deletes its names and all their history in the same transaction (an after-insert hook on
purge_runs) and counts them in the purge report. Takedown records stay.
Files changed:
- supabase/migrations/20261209113000_pdgeo_area_names.sql (grants, takedown caller check, section 6 purge hooks)
- supabase/tests/001_coverage_test.sql (area_names in anon_readable, area_name_taken_down in the helper list, two new checks)
- supabase/tests/pdgeo_area_names_test.sql (takedown through the service key, app roles refused, 11 purge checks)
- services/ingest/README.md (the staff SQL line says service key; purge paragraph)
- .handover/pdgeo-fix1.md
Wiring files touched: supabase/migrations/20261209113000_pdgeo_area_names.sql (listed; edited in place, not on main).
private.purge_source is not redefined.

Tests run and result (Mac, every command under the heavy lock):
- In services/ingest, `python -m pytest -q tests/test_geonames.py tests/test_geonames_db.py` (Python 3.12): pass.
  `40 passed, 9 skipped in 0.53s` (the 9 skipped need a database; see below). No Python was changed, so no ruff run.
- pgTAP on the Mac's local Plansy database (supabase_db_tonightly, pgtap 1.3.3). Each file ran in one transaction:
  create extension pgtap, apply the 18 migrations from 20261205150000 to this branch's 20261209113000 that this
  database lacks, run the test file, then the file's own `rollback` discards all of it. The shared database was not
  changed (checked afterwards: no area_names table).
  - pdgeo_area_names_test.sql: `1..40`, 40 ok, 0 not ok
  - 005_purge_drill_test.sql: `1..72`, 72 ok, 0 not ok
  - 001_coverage_test.sql: `1..1595`, 1595 ok, 0 not ok
- The same run with the old migration and old tests: 001 had 3 not ok ("not ok 2 - signed-out visitors can read
  exactly the public tables", "not ok 13 - the app roles can call only the map reads and the yes/no policy helpers",
  "not ok 1317 - anon cannot read area_names"), which confirms finding 1.

Database tests owed (server gate): run the three pgTAP files on a database built from all migrations
(`supabase test db`, or the repo's usual way) and the 9 database variants:
`cd services/ingest && bash bin/run.sh --pytest tests/test_geonames_db.py`. The pgTAP files passed here on a database
built from migrations up to 20261205130000 plus this branch's newer ones, inside a rolled-back transaction.

Self-check against "Done when":
- area_names is in anon_readable and area_name_taken_down in the allowed helper list, each with a comment: 001 passes
  (checks 2 and 13).
- authenticated and anon cannot execute private.area_name_takedown, and service_role can: a new 001 check ("the
  area-name takedown is for the service key only"). In pdgeo_area_names_test, carol, mo (staff) and anon get 42501
  and the service key gets ok. A second new 001 check: area_name_key and the purge hooks are open to no app role.
- After private.purge_source on geonames, no area_names row and no area_names_history row of that source is left, and
  the report counts them: pdgeo_area_names_test ("a purge leaves no name of the source", "nor any old version of one",
  "the purge report counts the names removed", "and the old versions removed").
- The purge leaves other sources' rows and the takedown list untouched: "the takedown list stays...", "another
  source's names stay", "and so do their old versions".
- The README's staff SQL line says to run the takedown with the service key: services/ingest/README.md "Take a name
  down".
- The hand-over says Status: finished and is pushed: this file on mac/pdgeo-fix1-a1.

Changed existing assertions (required by finding 1, not weakened): pdgeo_area_names_test.sql had staff (mo) call
private.area_name_takedown as an app user and expect ok. Those calls now go through the service key, and a new
assertion checks that mo gets 42501.

Known limits:
- Inside the function, the caller check allows service_role, the owner role postgres (an operator in psql), or staff.
  With execute revoked from the app roles, staff can reach it only through a security-definer path or the service key.
- The history delete matches on row_id or row_data.source_id. A row whose source_id was changed by an update would
  match on its newer version only. The loader never changes source_id.

What is left or risky:
- Findings 3 to 9 are not fixed (out of scope this round): 3 Python and SQL name keys can differ (casefold vs lower);
  4 urllib follows redirects past the https check; 5 errors outside the try in cmd_geonames; 6 a load without
  --alternates marks alternates gone; 7 take_down accepts blank or non-numeric input; 8 created_by has no FK to users;
  9 historic alternate names are stored as current.

## Founder said
nothing

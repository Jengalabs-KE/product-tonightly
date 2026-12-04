Status: blocked
Model and effort I ran as: Sonnet 5.5, high
What I did: wrote the activity loader, tag map, `activities` command, sample and tests (commits 2e528107, aaf96a71).
Not done: the final test run. The code is written; the last fix has not been run.

Files changed:
- services/ingest/tonightly_ingest/activities.py (new)
- services/ingest/tonightly_ingest/categories.py (activity tag map)
- services/ingest/tonightly_ingest/cli.py (`activities` command; download step moved into a helper `osm_extract`, same behaviour)
- services/ingest/tests/test_activities.py (new), tests/fixtures/osm_activities_sample.json (new)
- services/ingest/tests/test_city.py (see "Outside my own work" below)
- .handover/pex21-build.md

Wiring files touched: cli.py (one command).

Tests run and result:
- `bash services/ingest/bin/run.sh --lint`: pass, "All checks passed!". The only change since is a one-line reorder in test_activities.py.
- `bash services/ingest/bin/run.sh --pytest -rs`: NOT PASSING YET. Last completed run: "1 failed, 180 passed, 2 skipped in 15.84s".
  The failure was test_an_activity_is_joined_to_its_place_and_kept_with_none_otherwise: my test built its place row with fields in the wrong order. Fixed in aaf96a71, never rerun.
  Run against a private database: `TEST_DB_NAME=tonightly_pex21 bash apps/api/scripts/test-db.sh`, then
  `INGEST_DATABASE_URL=postgresql://postgres:postgres@supabase_db_tonightly:5432/tonightly_pex21`.
- test_city.py with services/ and supabase/migrations mounted (runs the 2 skipped tests): queued, no result.

Blocked on (only if blocked): a slot in the heavy-test gate. `heavy --status` showed the same two holders over several checks:
- slot 1: pid 113820, since 14:20:54, ~/Work/state/wt/tosrc0-wrk-a1/wrk-wt, `npx vitest run`
- slot 2: pid 489836, since 15:11:28, ~/Work/state/wt/ctrmain-fix1-a1, `npx vitest run`
They may be hung (I have not checked). They are not my processes, so I did not touch them, and I did not run around the gate.
To unblock: free a slot, then reply here and I will run the tests and finish.

Outside my own work (please check):
- The pytest command could not run at all on this branch: test_city.py (from pex25, 599bc093) failed at collection in the container (`HERE.parents[2]`, IndexError), because run.sh mounts only services/ingest.
- I made a small fix in test_city.py: the path no longer crashes, and the 2 tests that read migrations are skipped when the migrations are not there. With a full checkout they should still run; not yet proven.

Self-check against the brief:
- Every reached kind, each with the OpenStreetMap credit: passed in the last run (test_sample_gives_every_kind_the_download_reaches_with_the_openstreetmap_credit).
  Reached (8): outdoors, wildlife, sights_and_culture, active_and_sport, games_and_fun, wellness, family_and_kids, shows_and_screens.
  Not reached (2): classes_and_making, views_and_sundowners.
- Second run changes nothing: passed (test_a_second_run_changes_nothing; compares every row and its xmin).
- Each tag maps to one kind and its day parts: passed (test_each_tag_maps_to_one_kind_and_its_day_parts).
- Matched to a place, else kept with none: NOT PROVEN. The test stopped before its checks.
- Lint and tests pass: lint yes, tests not yet.
- Hand-over says finished: no, blocked.

Known limits and judgement calls (for review):
- No nightlife kind exists, so nightclub, dance hall and karaoke are filed under games_and_fun.
- Left out as not a thing to do: lodging, resorts, camp sites, libraries, casinos, stadiums, halls for hire, conference and coworking venues, food and drink.
- A row is live if it has any day parts, including ones taken from its type. So most rows with no mapped hours are live. The spec says a row with "no hours and no day parts" stays hidden; if it means "no hours", change one line.
- The activities table has no hours column and no credit-text column. Credit is kept as the link to the "osm" source, the map page URL and licence class "open". Map hours shape day parts but the hours themselves are not stored on the activity.
- The credits page is outside my files; I did not check it.
- Day parts are set when the loader runs; the day-part migration I read covers places and events, not activities.
- Closed records are not added, and a live row is hidden as "not_found"; it stays hidden if the venue reopens. Records that vanish from the extract are left as they are. Private-access records are skipped.
- No duplicate check against hand-curated activities (pex05).
- A taken-down item redrawn under a new map ID is held by title and area, so a different venue with the same name in that area is held too.
- The full Nairobi extract has not been downloaded or loaded; only the sample has been used.
- The table from pex20 is in 20261207121100_pex_01_activities.sql (the brief names 20261206120000).

What is left or risky: rerun both test commands; optionally load the real Nairobi extract twice into a private database.

## Founder said
- 2026-12-04 15:04 EAT (may be an automated nudge; it arrived as a message in this chat): "No commit for 94 min: commit and push what you have now, then finish the brief or write a blocked hand-over (Status: finished or blocked)."
  What I did about it: committed at once. Did not push, as the brief says this session never pushes.

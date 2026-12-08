Status: finished
Model and effort I ran as: sonnet, medium
What I did: Majors 1-3 fixed in the job runner, places job and ingest scripts, each with fake-docker tests first (seen failing, then green).
Major 4: a new migration empties the discovery store's copy when a listing is removed (and for listings already removed); the drill asserts it.
Runbook updated (what places runs now, drift-stop steps, container stop rule).

Files changed:
- infra/jobs/run-job.sh, infra/jobs/job-places.sh, infra/jobs/test.sh, infra/jobs/drill/test_takedown_drill.py
- services/ingest/bin/run.sh, services/ingest/run-nairobi.sh
- docs/runbooks/scheduled-jobs.md
- supabase/migrations/20261209110000_ps212_fix1_discovery_takedown_empty.sql (new)
- .handover/ps212-fix1.md
Wiring files touched: supabase/migrations/20261209110000_ps212_fix1_discovery_takedown_empty.sql (new migration, nothing old edited)

Tests run and result:
- bash infra/jobs/test.sh: pass, "infra/jobs tests: 73 passed, 0 failed" (was 59; the new cases failed before the fixes)
- bash infra/monitoring/test.sh: pass, "Result: 63 passed, 0 failed"
- bash -n infra/jobs/*.sh services/ingest/bin/run.sh services/ingest/run-nairobi.sh: pass
- services/ingest: python3 -m pytest -rs tests/test_refresh.py: pass, "65 passed"; ruff check .: "All checks passed!"
- bash infra/jobs/takedown-drill.sh --dry-run: pass (guard output only)
- Takedown drill itself and supabase/tests: NOT RUN. No Docker daemon here, and the local Postgres 16 has no PostGIS, pgTAP or pgvector.
  Server commands: `bash infra/jobs/takedown-drill.sh` (expect all tests passing, now including test_discovery_store_copy_is_emptied), then `TEST_DB_NAME=<db> bash apps/api/scripts/test-db.sh` and the pgTAP files that cover admin_remove_listing, takedowns and discovery (005_purge_drill, 010_purge_guard, b21 admin tests, discovery tests).
  How I checked the SQL instead: py_compile of the drill file; on a scratch Postgres 16 with stub tables I applied sections 1, 2 and 4 of the migration (function bodies parse and run: the removed listing's item went taken_down, payload {}, title empty, sightings and history gone, merge winners {}; the other item was untouched; a plain delete on discovery_history still refused). Section 3 (admin_remove_listing) parses; its body is a byte-for-byte copy of the b21 body plus one `perform` line (checked with diff). The scratch database is deleted.

Findings:
1 (major) Fixed. run-job.sh exports PLANSY_JOB_CONTAINER=plansy-job-<name>-<pid>-<try>; bin/run.sh runs the container with --name and --init when it is set. After a failed or timed-out try the runner `docker rm -f`s it (up to 3 times) and starts the next try only when it is gone; if it will not stop, the job ends and alerts. Tests: fake docker whose container ignores TERM and outlives its client (no overlap; none left; a stuck container ends the job).
2 (major) Fixed. job-places.sh runs `bin/run.sh refresh --area nairobi --force` (never --accept-drift); exit 1 (drift) and 3 (source failed) reach the runner. bin/run.sh got the ps19 route line, same text and place (before `*)`). Dry-run output and runbook updated. Tests: argv, exit codes 1 and 3, runner records a failed run with one alert.
3 (major) Fixed. bin/run.sh and run-nairobi.sh `export DATABASE_URL` and pass `-e DATABASE_URL` with no value. Test: fake docker never sees the password or host in any argv, and sees the URL in its environment for all 3 runs.
4 (major) Fixed in the new migration: private.discovery_empty_for_listing (items taken_down, payload/score_parts/reasons/title/venue/location emptied, sightings deleted, merge winners emptied, history deleted); called from private.admin_remove_listing; a one-time statement empties items of listings removed earlier. Only the id and listing_table/listing_id stay, so private.discovery_listing_held and the writer guards still hold. The append-only guard gets a second branch for one item at a time (setting tonightly.takedown_item). Drill: seed asserts the item is live with payload and sightings before; new test_discovery_store_copy_is_emptied asserts after the takedown: not live, payload {}, no sightings, no history, no merge winners, hold still found.
5 to 15: left (minors, not in this part).

Self-check against the brief:
- Timed-out try leaves no container before the next: test "the old container is stopped before try 2 starts (no overlap)" and "none is left running" pass.
- Places job runs refresh --area nairobi --force through bin/run.sh without --accept-drift, non-zero exit fails the job: tests pass (exit 1 and 3).
- No docker argv holds the URL, container still gets it: tests pass.
- After a listing takedown linked items are emptied: drill assertion written, NOT RUN (no database here); SQL checked on scratch Postgres as above.
- Re-import revives nothing: existing drill assertions untouched; the link and hold are kept by design. NOT RUN.
- Runbook says what places runs and what to do on a drift stop: runbook check in test.sh passes.

Known limits:
- `docker inspect` still shows a container's environment (the URL) to anyone who can use Docker on the host.
- The history guard branch is checked by the scoped item id in a transaction-local setting; a role that can both set that setting and delete from discovery_history could use it (same level of trust as the existing purge branch). The writer role has no history delete grant to my reading, but I could not run the grants test.
- The new title='' and location=null on emptied items follow "keep only id and link". The writer tolerates empty payloads (writer.py _sync_one) but I could not run the discovery writer tests with the drill database.
- A drift stop is retried by the runner (3 tries, each pulls fresh); the runbook says not to just retry by hand.
- Runner cleanup only acts on named containers started through bin/run.sh; it needs `docker` on the cron PATH.

What is left or risky:
- Run the drill and pgTAP on the server first (commands above). The drill's new assertion has never run against a real database.
- Merge point with ps19: bin/run.sh `osm|hours|refresh)` line is identical to ps19's, expect a clean or trivial merge there. I did not replace the second `docker run` in run-nairobi.sh (ps19 does); I changed only its two DATABASE_URL lines, so expect a small conflict in run-nairobi.sh around `exec docker run`; take ps19's `exec bash bin/run.sh osm ...` and drop my export lines, as bin/run.sh already exports the URL.
- Finding 5, 13 and others need files outside this part's list (tick.sh, handlers.ts, healthcheck.sh): not touched.

## Founder said
nothing

Status: finished
Model and effort I ran as: opus, medium

What I did: One job runner (`infra/jobs/run-job.sh`: lock, 3 tries with doubling backoff, timeout, run record, one FAIL alert then one RECOVERED, 80% disk guard, pruning) runs places weekly, events every 15 min (the discovery night window inside) and an hourly trends watch. A crontab installer (`--print`, `--remove`, own block) and health check lines per job are in place.
A takedown drill (`infra/jobs/takedown-drill.sh`) runs the real importers on a throwaway database. It checks 16 sources and caches after the takedown and again after a re-import.
The drill found one leak: the worker never ran `ranking.refresh_dirty()`, so removed listings kept outside facts in their search docs. It is fixed with an every-minute schedule row plus a worker handler. The runbook is `docs/runbooks/scheduled-jobs.md`.

Files changed:
- infra/jobs/run-job.sh, job-places.sh, job-events.sh, job-trends.sh, install-cron.sh, takedown-drill.sh, test.sh, jobs.env.example, .gitignore (all new)
- infra/jobs/drill/test_takedown_drill.py (new)
- infra/monitoring/healthcheck.sh (checks places_job, events_job, trends), infra/monitoring/test.sh, infra/monitoring/crontab.example (pointer)
- infra/monitoring/fixtures/{healthy,broken}/{job-places.age_hours, job-events.age_hours, events-night.age_hours, trends.age_minutes} (new)
- services/discovery/deploy/tick.sh (exits with the tick's own code, so the runner can retry and alert; before, it always exited 0)
- docs/runbooks/scheduled-jobs.md (new), docs/runbooks/README.md (two rows)
- apps/api/test/worker/refresh-dirty-job.test.ts (new)
- supabase/tests/015_b09_api_test.sql (six → seven recurring jobs)

Wiring files touched:
- supabase/migrations/20261209100000_ps212_refresh_dirty_schedule.sql (new: job_schedules row `ranking_refresh_dirty`, every 1 minute)
- apps/api/src/worker/handlers.ts (new handler `ranking.refresh_dirty` and the exported `REFRESH_DIRTY_JOB` constant)

Tests run and result:
- `bash infra/jobs/test.sh`: pass. `infra/jobs tests: 59 passed, 0 failed`
- `bash infra/monitoring/test.sh`: pass. `Result: 50 passed, 0 failed` (parts 1 and 3; part 2 skips on the server as before)
- `heavy -- bash infra/jobs/takedown-drill.sh`: pass. `============================== 38 passed in 3.11s ==============================`
  Before the refresh_dirty fix, the same drill failed: `FAILED test_gone_after_takedown[search docs (outside facts)]`.
- `heavy -- env TEST_DB_NAME=tonightly_ps212 TEST_DATABASE_URL=.../tonightly_ps212 vitest run test/worker/` (apps/api): pass. `Test Files  3 passed (3)` / `Tests  26 passed (26)` (refresh-dirty-job, worker, trending-job)
- `supabase/tests/015_b09_api_test.sql` with psql on a fresh tonightly_ps212 (pgtap): pass, `1..35`, every line ok, including `ok 24 - seven recurring jobs are scheduled`
- `heavy -- turbo run lint typecheck --filter=@tonightly/api`: pass (`Tasks: 4 successful, 4 total`)
- `ruff check --line-length 130 infra/jobs/drill` (ingest image): `All checks passed!`; `bash -n infra/jobs/*.sh`: ok
- Both throwaway databases (tonightly_ps212, tonightly_ps212_drill) were dropped afterwards. No GitHub Actions run.

Self-check against the brief:
- A failing job is retried, then alerts once, and the next success says recovered: infra/jobs/test.sh "runner: retries, one alert, recovered" (3 tries, one `[FAIL]` dry-run alert, none on the second failing run, one `[RECOVERED]` on the good run, `ALERT_DRY_RUN=1`).
- A second start of a running job does nothing: test "runner: lock" (exit 0, "already running", the command did not run, one run recorded).
- The schedule holds places weekly, events every 15 min (nightly batch) and trends hourly. Installing twice changes nothing and other crontab lines are kept. Tests use a fake `crontab` on PATH. The drill asserts the `trending_hourly` row (enabled, every 1 hour, kind ranking.trending_hourly).
- At 80% disk a download job does not start, and it alerts: fake `df` at 80% → exit 1, command not run, one alert naming "disk at 80%", record `skipped_disk`. At 79% it runs and says recovered.
- A stale job turns its health line red: infra/monitoring/test.sh with the healthy and broken fixtures, plus one case per kind (places at 193h, events job at 3h, night report at 31h, trends at 131 min). "Installed but never ran" is FAIL.
- After the drill's takedown, no listed source or cache serves the item, and a re-import does not revive it. The drill has one assertion per source or cache: Overture row, OSM row, outside field values, no second live copy, vendor place and rating, vendor review excerpt, event listing, event sightings, discovery store, search docs, search, nearby feed, curated collection, trending, good-for, answer cache. Each is checked after the takedown and again after the re-import. The seed step first proves every one served the item.
- The runbook names the exact commands to switch on and off. infra/jobs/test.sh extracts every `bash infra/jobs/...` command from the runbook and runs it as `--print` or `--dry-run`.
- The hand-over says Status: finished and is committed: this file.

Known limits:
- The drill uses the curated collections served by the `collections` feed. Users' own lists (`collection_items`) have no read path in the API yet, so the drill does not check them. They keep pointing at the removed row, which every read hides.
- A removed listing keeps a bare search doc (name, category, area), as `admin_remove_listing` keeps the bare row. Every read filters it out by listing status. The drill checks that the outside facts are gone, not that the row is gone.
- Discovery's own store keeps the item as `live` with its facts. The writer refuses to publish or update it because `private.discovery_listing_held` says the listing is held. So it is never served again, but the text stays in `discovery_items.payload`.
- The drill runs the `refresh_dirty` statement itself instead of the TypeScript worker. The worker path is covered by apps/api/test/worker/refresh-dirty-job.test.ts.
- The events job runs every 15 minutes, not once a day. The tick reads sources only in its night window, once a night. The "daily" proof is the night-report freshness line (30 h).
- The trends watch reads `ranking.trending_runs` in STAGING_DB. If the worker writes trends to another database, set TRENDS_DB.
- The places job refreshes Overture and OSM weekly with a forced fresh pull. The ingest `refresh` command's own cadence (Overture monthly) is not used.

What is left or risky:
- Switch-on step for Nilay (his decision; nothing is installed). On jenga-cloud, in the staging checkout:
  1. Copy `infra/jobs/jobs.env.example` to `infra/jobs/jobs.env` and set `INGEST_DATABASE_URL` to staging.
  2. `bash services/discovery/deploy/install-cron.sh nairobi --remove`, if the old block is in.
  3. `bash infra/jobs/install-cron.sh --print`, then `bash infra/jobs/install-cron.sh`.
  4. Switch off with `bash infra/jobs/install-cron.sh --remove`.
- Foursquare slot: `foursquare_step()` in infra/jobs/job-places.sh prints "not added yet (plan/19 item 2.1)". When 2.1 lands, call its import there.
- The new every-minute schedule adds about 1,440 small done jobs a day to `public.jobs`. The daily queue_cleanup deletes them after 7 days.
- The ps19 task is changing services/ingest/run-nairobi.sh. The places job only calls it with `--refresh`, which the current script passes to both steps. If ps19 changes the flags, check `job-places.sh`.
- Staging needs the new migration deployed before the worker runs `ranking.refresh_dirty`. Until then, deferred search docs (takedowns, bulk loads) are not rebuilt there.

Blocked on (only if blocked): nothing

## Founder said
nothing

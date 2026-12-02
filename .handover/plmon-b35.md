Status: finished
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), effort high
What I did: Built `infra/monitoring/`: a read-only health check (12 checks: api, web, database, worker, queue, failed jobs, errors, takedown clocks, budget breaker, disk, backup age, drill age), an alert script (log, email, WhatsApp test number, ntfy; sends once, repeats hourly, says "recovered"), a cron example, a nightly checked backup and a restore drill (dump, restore into a scratch database, compare every table, time it, log PASS/FAIL).
Also wrote four runbooks in `docs/runbooks/` (outage, restore, rotate a key, full disk) with an index. Everything is dry-run first, zero cost, and switched on only by the Mac (steps in `infra/monitoring/README.md`).
Files changed: infra/monitoring/{README.md, healthcheck.sh, alert.sh, backup-drill.sh, nightly-backup.sh, monitoring.env.example, crontab.example, .gitignore, fixtures/healthy/*, fixtures/broken/*}; docs/runbooks/{README.md, outage.md, restore.md, rotate-a-key.md, full-disk.md}; .handover/plmon-b35.md
Fits staging: read `infra/` and `docs/ops/STAGING.md` from `oracle/p2stage` (not merged into this branch). Same front door (127.0.0.1:5188, `/_api/health`), same `tonightly_staging` database in `supabase_db_tonightly`, same `infra/staging/backups/` folder and dump name, same `deploy.sh rollback --restore-db`. Port stays in 5180-5189. `infra/staging/` does not exist on this branch, so the scripts only read it by path.

Tests run and result:
- `pnpm install --frozen-lockfile --ignore-scripts`: pass (1192 packages).
- `pnpm turbo run lint typecheck test --filter='...[origin/main]'`: pass, nothing to run. Last lines: `Packages in scope: //` / `WARNING No tasks were executed as part of this run.` / `Tasks: 0 successful, 0 total`. This part adds only shell and markdown under `infra/monitoring/` and `docs/runbooks/`, so no workspace package is affected (CLAUDE.md rule 11: test lean).
- `bash scripts/ci/secret-scan.sh`: pass, "No secret patterns found." `bash scripts/ci/commit-message-check.sh <base>..HEAD`: pass, "Commit messages are clean".
- `bash -n` on all four scripts: pass.
- Health check and drill in dry-run mode, pasted below.
- Not run: `--apply` against the real staging stack (no Docker, no staging in this cloud session). The `--apply` paths were run against a throwaway local Postgres 16 (socket only, no port, removed afterwards) built from the real `jobs`, `worker_heartbeats`, `takedown_requests` and `budget_days` table definitions: fresh drill PASS (5 tables identical, 18 KB dump, 1 s restore); `--from-latest` PASS with a live/backup row difference shown; scratch database already there: refused and kept; a garbage backup file: FAIL, scratch dropped, FAIL logged; nightly backup keeps 3 of 3, leaves no partial file; the health check's live SQL gave the right answers for stuck/late/failed jobs, overdue and due-soon takedowns, tripped breaker, fresh/old/failed drill.

Pasted: health check dry run, then the two fixture runs
```
$ bash infra/monitoring/healthcheck.sh --dry-run
Plansy staging health check: DRY RUN. Nothing is called: no network, no docker, no database.
Front door: http://127.0.0.1:5188   Database: tonightly_staging in supabase_db_tonightly
[1] api        reads: GET $BASE/_api/health through the front door
               rule: OK if HTTP 200 and ok=true
[2] web        reads: GET $BASE/ through the front door
               rule: OK if HTTP 200
[3] database   reads: select 1 on tonightly_staging (inside supabase_db_tonightly), and the API's own database field
               rule: OK if both say up
[4] worker     reads: public.worker_heartbeats: seconds since the newest heartbeat (read in the database, so it works with the API down)
               rule: FAIL if no heartbeat for 120s
[5] queue      reads: public.jobs: ready jobs waiting, stuck running jobs
               rule: WARN at 300s lag, FAIL at 900s or a job stuck over 10 min
[6] failed_jobs reads: public.jobs failed in the last hour, by kind
               rule: WARN at 1, FAIL at 10
[7] errors     reads: "level":"error" lines in the API and worker logs, last 10 min
               rule: WARN at 5, FAIL at 50
[8] takedowns  reads: public.takedown_requests open past due_at (the 24-hour promise)
               rule: FAIL if any is overdue, WARN if one is due within 6h
[9] budget     reads: public.budget_days breaker for today (Nairobi)
               rule: WARN at warn_70, FAIL if tripped
[10] disk       reads: df of the repo folder
               rule: WARN at 80%, FAIL at 90%
[11] backup     reads: age of the newest dump in infra/staging/backups
               rule: WARN if older than 48h or none
[12] drill      reads: infra/staging/backups/drill-log.tsv (written by backup-drill.sh)
               rule: FAIL if the latest drill failed, WARN if the last PASS is older than 30 days or none
Dry run finished: 12 checks listed, nothing changed.
exit=0

$ bash infra/monitoring/healthcheck.sh --fixture infra/monitoring/fixtures/healthy
Plansy staging health (fixture): OK   (http://127.0.0.1:5188, 2026-12-02T12:10:17Z)
  OK    api         HTTP 200, ok=true, v0.1.0 59b2c215
  OK    web         HTTP 200
  OK    database    tonightly_staging answers; the API reaches it
  OK    worker      last heartbeat 20s ago
  OK    queue       0 ready, oldest waiting 0s, 0 stuck
  OK    failed_jobs 0 in the last hour
  OK    errors      0 error lines in the last 10 min
  OK    takedowns   none overdue or due soon
  OK    budget      no breaker raised today
  OK    disk        41% used
  OK    backup      newest dump is 5h old
  OK    drill       last passing restore drill 12 days ago
exit=0

$ bash infra/monitoring/healthcheck.sh --fixture infra/monitoring/fixtures/broken
Plansy staging health (fixture): FAIL   (http://127.0.0.1:5188, 2026-12-02T12:10:17Z)
  FAIL  api         answered but ok=false
  FAIL  web         HTTP 502 from http://127.0.0.1:5188/
  FAIL  database    tonightly_staging answers, but the API says database=down
  FAIL  worker      last heartbeat 1200s ago (limit 120s)
  FAIL  queue       14 ready, oldest waiting 1260s, 1 stuck
  FAIL  failed_jobs 12 in the last hour (notify.send x9, plan.deadline x3)
  FAIL  errors      63 error lines in the last 10 min
  FAIL  takedowns   1 open past the 24-hour clock, 2 more due within 6h
  FAIL  budget      tripped: ai
  FAIL  disk        93% used
  WARN  backup      newest dump is 120h old (limit 48h)
  WARN  drill       no passing restore drill on record
exit=1
```

Pasted: drill dry run (`bash infra/monitoring/backup-drill.sh`). Lists 9 steps, touches nothing.
```
Plansy backup and restore drill   Mode: DRY RUN   Source: a fresh dump of tonightly_staging   Scratch database: tonightly_staging_drill
Staging is only read. The only database created and dropped is tonightly_staging_drill. Nothing runs without --apply.

[1] Check the Supabase container and the staging database are there (read-only)
    $ docker exec -i supabase_db_tonightly psql -U supabase_admin -d postgres -c "select 1 from pg_database where datname = 'tonightly_staging'"
    (dry run: not run)

[2] Refuse if the scratch database tonightly_staging_drill already exists (a drill never reuses or overwrites one)
    $ docker exec -i supabase_db_tonightly psql -U supabase_admin -d postgres -c "select 1 from pg_database where datname = 'tonightly_staging_drill'"
    (dry run: not run)

[3] Dump tonightly_staging to a drill file (custom format, same command deploy.sh uses; the dump file is deleted at the end)
    $ mkdir -p infra/staging/backups/drill
    $ docker exec -i supabase_db_tonightly pg_dump -U postgres -Fc -d tonightly_staging > infra/staging/backups/drill/drill-<UTC time>.dump
    (dry run: not run)

[4] Read the staging row counts before the restore (read-only)
    $ docker exec -i supabase_db_tonightly psql -U postgres -d tonightly_staging -c "<one exact count(*) per table in public, private, staging_ops>"
    (dry run: not run)

[5] Create the scratch database tonightly_staging_drill
    $ docker exec -i supabase_db_tonightly psql -U supabase_admin -d postgres -c "create database tonightly_staging_drill owner postgres"
    (dry run: not run)

[6] Restore the dump into tonightly_staging_drill (the timed step: this is how long a real restore takes)
    $ docker exec -i supabase_db_tonightly pg_restore -U postgres --no-owner -d tonightly_staging_drill < <dump>
    (dry run: not run)

[7] Read the restored row counts and compare table by table
    $ docker exec -i supabase_db_tonightly psql -U postgres -d tonightly_staging_drill -c "<the same count query>"
    $ diff <counts of tonightly_staging before> <counts of tonightly_staging_drill>
    (dry run: not run)

[8] Drop the scratch database and delete the drill dump
    $ docker exec -i supabase_db_tonightly psql -U supabase_admin -d postgres -c "drop database if exists tonightly_staging_drill with (force)"
    $ rm infra/staging/backups/drill/drill-<UTC time>.dump
    (dry run: not run)

[9] Write the result to infra/staging/backups/drill-log.tsv (time, PASS/FAIL, seconds, mode, dump size, note)
    $ printf '<UTC time>\tPASS|FAIL\t<seconds>\t<mode>\t<bytes>\t<note>\n' >> infra/staging/backups/drill-log.tsv
    (dry run: not run)

Dry run finished: 9 steps listed, nothing touched. Add --apply to run the drill.
```
Proof it touches nothing: I put stand-ins for `docker`, `psql`, `pg_dump`, `pg_restore` and `curl` first in PATH that log and fail if called, then ran `healthcheck.sh --dry-run --alert`, `backup-drill.sh`, `backup-drill.sh --from-latest` and `nightly-backup.sh`. All exit 0, the "called" log was never created, and no file appeared in the repo. Control: the same stand-ins did fire on `backup-drill.sh --apply`.

Self-check against the brief:
- "The health check reports each part (pasted)": true. The pasted fixture runs show a line each for api, web, database, worker (queue is the job queue: `queue` and `failed_jobs`), plus errors, takedowns, budget, disk, backup, drill. Healthy run: all OK, exit 0. Broken run: FAIL/WARN lines with reasons, exit 1. The live SQL was checked on a real Postgres as listed above. The HTTP and Docker-log checks were only tested through fixtures (limit below).
- "The drill's dry run lists every step and touches nothing (pasted)": true. Pasted: 9 steps (check, refuse-if-scratch-exists, dump, count, create, restore, compare, drop, log). The shim test above shows no tool is called and no file is written.
- "Zero cost and limits named (test: quote)": quote from `infra/monitoring/README.md`: "**Total: $0 a month. Every cost cap is zero.** No paid hosting, database, key, model host or vendor." Limits are in the table under it, one row per free piece: cron, log, email, WhatsApp test number (5 recipients, 24-hour free-text window, token expiry), ntfy (rate limit, third party), the optional dead-man's switch (account needed, Nilay decides), and why external uptime services are not used. Numbers for third-party free plans are from memory; the README says to check them on the day.
- "The hand-over says `Status: finished` and is pushed": true after the push below.
- Brief's other lines: health endpoints as a script (done); uptime check as cron config (`crontab.example`, not installed); alert routes by name (`ALERT_ROUTES`, names in `monitoring.env.example`); backup and restore drill script with dry run (done); four runbooks (done); no accounts, deploys or messages (none made: the alert script sends nothing unless a route is filled in and the Mac runs it; I never ran a real send); secrets by name only (secret scan passes; the scripts feed passwords to curl on stdin, not on the command line); files only under the allowed paths; no mention of the AI vendor in the files.

Known limits:
- The live HTTP checks (`/_api/health`, `/`), the Docker-log error count and the real Docker path were never run on a real staging stack. First real run is step 3 of the README. The drill and health SQL were run on a local Postgres, not the Supabase container (`PG_PREFIX=env` swaps the container for a local server).
- `healthcheck.sh` uses `/_api/health` and `/_api/version` through Caddy, as in `oracle/p2stage`. If that branch changes the front door, adjust `HC_BASE_URL`.
- No webhook-failure alert: there is no webhook table yet. Failed webhook jobs show under `failed_jobs`/`errors`. In-app error tracking (stack traces from web and phone) is not set up; the free trackers need an account, so it is Nilay's call.
- WhatsApp, email and ntfy sends were never run for real (no accounts, no sending allowed). Only their "not set" and dry-run paths were exercised. WhatsApp free text only reaches a number that wrote to the test number in the last 24 h, so it must not be the only route.
- Cron runs on the server it watches. Without the optional dead-man's switch a dead server alerts nobody.
- Takedown check counts requests in state `received` or `escalated` as open. If the team treats `hidden` as still open, change the one SQL line.
- The runbooks are marked "Walked once: not yet". The plan's B35 "done" (restore drill timed, each runbook walked on staging) needs the Mac and Nilay's yes on the real server. The pg_restore of a real Supabase-copied database may report harmless errors; the drill counts them, shows the first three, and judges by row counts.

What is left or risky:
- The Mac: merge, then follow README "Switch it on" (settings file, first backup and drill and write down the time, test each alert route, install cron, one real fault test, walk each runbook). Nothing is installed or running until then.
- `infra/staging/.gitignore` (on `oracle/p2stage`) already ignores `backups/`; once that branch is merged the drill's temp dump folder and `drill-log.tsv` are ignored. If this merges first, the folder does not exist yet and nothing is written until `--apply`.
- Alert routes need Nilay's decision on which free accounts to use (a team mailbox, the Meta test number, ntfy, Healthchecks.io). All are off by default.

## Founder said
nothing

# infra/monitoring/

How we know staging is up, and who hears when it is not. Zero cost. Nothing here runs by itself: **the Mac session switches it on, after Nilay says yes.** No agent installs the schedule, signs up for anything or sends a message.

It fits the staging set-up in `infra/staging/` (branch `oracle/p2stage`, runbook `docs/ops/STAGING.md`): same server, same front door on `127.0.0.1:5188`, same `tonightly_staging` database, same `backups/` folder.

## What is in the folder

| File | What it does | Changes anything? |
| --- | --- | --- |
| `healthcheck.sh` | Checks 12 things (below) and prints one line each. `--alert` also tells the team. `--dry-run` lists the checks and calls nothing. | No. Read-only. |
| `alert.sh` | Sends one alert over the routes in `ALERT_ROUTES`: `log`, `email`, `whatsapp`, `ntfy`. | Sends only to routes that are filled in. `ALERT_DRY_RUN=1` sends nothing. |
| `standin-receiver.py` | A stand-in for the alert's destination, on this machine only: writes what arrives to a file. Used by `infra/jobs/alert-drill.sh` and the tests. | No. Reaches nobody. |
| `backup-drill.sh` | Dumps staging, restores it into a scratch database, compares the row count of every table (all our schemas, counted in the same snapshot as the dump), drops the scratch database, times it, logs PASS, FAIL or NOTRUN (could not start). Works with accounts: it copies the account ids (id only) into the scratch `auth.users` before it restores the foreign keys. `--from-latest` restores the newest nightly backup with `restore.sh` (counts and rights against the backup's own, deletion list applied, photos left alone). Only when there is no nightly backup it takes the newest `deploy.sh` dump, and says so: then it fails on a pg_restore error not on the allow-list and on a restore with no tables; a table with rows in staging now but none in the dump is a `LOST` note. Dry run by default. | With `--apply`: creates and drops only `tonightly_staging_drill`. Staging is only read. |
| `nightly-backup.sh` | One encrypted, dated file: the database, every table's row count, the rights (default privileges, schema rights, row policies), the database's secrets and the photo store. Read back in full before it is kept. Keeps the newest 7, none older than 30 days except the newest. Dry run by default: the cron line must carry `--apply`. | With `--apply`: writes and prunes `infra/staging/backups/nightly/`, copies the deletion list, and removes `deploy.sh` dumps older than 7 days (`DUMP_KEEP_DAYS`). |
| `verify-backup.sh` | Says whether each backup is whole: checksum, decrypts, every part, the dump reads to the end. | No. |
| `restore.sh` | Restores a backup into an **empty** database only, compares every table's count and the rights, applies the deletion list, puts photos back. Builds `<name>_restoring` and renames it only when whole; a failure says `RESTORE FAILED` and exits non-zero. Dry run by default. | With `--apply`: creates and fills the database you name; fills an empty photo store. |
| `deletion-list.sh` | Keeps the list of deleted people outside the database (`backups/deletion-list.gpg`) and applies it after a restore. Accounts, and guests with only a plan link who deleted their data. IDs, dates and the "keep my Takes" choice only, 45 days. | `sync` writes the file and drops old entries; `apply` deletes accounts and guests in the database you name. |
| `photos.py`, `backup-lib.sh` | The photo store copy (Supabase Storage API) and what the backup scripts share. | — |
| `test-backup.sh` | Backup and restore end to end with made-up people, on the local database container. | Only its own `tonightly_pt3a_*` databases, which it drops. |
| `monitoring.env.example` | Setting names for the server's `monitoring.env` (git-ignored). Names only. | — |
| `crontab.example` | The cron lines for the server. Not installed by anything. | — |
| `fixtures/healthy`, `fixtures/broken` | Canned answers so the health check can be tested anywhere. Invented values, no real data. | — |

Runbooks for what to do when an alert arrives are in `docs/runbooks/`.

## What the health check looks at

| Check | Reads | Goes red when |
| --- | --- | --- |
| `api` | `GET /_api/health` through the front door | not HTTP 200 or `ok` is false |
| `web` | `GET /` through the front door | not HTTP 200 |
| `database` | `select 1` on `tonightly_staging`, plus the API's own `database` field | either says down |
| `worker` | newest row in `public.worker_heartbeats` | no heartbeat for 120 s |
| `queue` | `public.jobs`: oldest ready job, jobs stuck running | oldest waits 15 min (warn at 5), or a job is stuck over 10 min |
| `failed_jobs` | `public.jobs` failed in the last hour, by kind; and a plan's deadline job past its 5 tries, which stays in the queue and is shown until it works | 10 or more (warn at 1) |
| `errors` | `"level":"error"` lines in the API and worker logs (`docker logs` on `plansy-staging-api-1` and `-worker-1`, so no staging variables are needed), last 10 min | 50 or more (warn at 5) |
| `takedowns` | `public.takedown_requests` still open | any is past its 24-hour `due_at` (warn: due within 6 h) |
| `budget` | `public.budget_days` for today, Nairobi | breaker `tripped` (warn at `warn_70`) |
| `disk` | `df` of the repo folder and of Docker's data folder (when `docker info` answers) | 90 % (warn at 80 %) |
| `backup` | the newest nightly encrypted backup in `infra/staging/backups/nightly`: its age, and the file against its checksum. A `.dump` never counts | there is none, it is damaged or cut off, or it is older than 48 h |
| `deletions` | the age of the deletion list, `infra/staging/backups/deletion-list.gpg` | there is none, or it is over 60 min old |
| `deploy_dump` | the newest plain `.dump` in `infra/staging/backups` (from `deploy.sh`), read in full with `pg_restore` | it is damaged or cut off; skipped if `pg_restore` could not run or it is under 10 min old (`BACKUP_FRESH_MINUTES`) |
| `drill` | `infra/staging/backups/drill-log.tsv`: the latest PASS or FAIL line | red if that line is a FAIL; warn if a NOTRUN is newer than the last PASS, only NOTRUN lines exist, or no PASS in 30 days |

**A job the runner has already alerted.** `infra/jobs/run-job.sh` sends its own alert and leaves `<job>.failing`; `--alert` does not send that job again (the line stays red). The mark counts only while the runner keeps touching it, which it does on each run that still fails: `places` 192 h, `events` 7 h (both from the settings above), `trends` 3 h, a source its grace in `infra/jobs/sources.conf`. An older mark holds nothing back. When every other problem is over, the RECOVERED alert says so and names the jobs still failing; "All checks are OK now" is said only when nothing is red.

Exit code is 1 if any line is `FAIL`, so cron and scripts can use it. Warnings alert the team but do not change the exit code. Every threshold is a setting name in `monitoring.env.example`.

## Zero cost, and the limits of each free piece

**Total: $0 a month. Every cost cap is zero.** No paid hosting, database, key, model host or vendor. The core (checks, cron, log alerts, backups, drill) is open source on our own server and has no account and no limit that matters. The three optional alert routes and the optional outside watcher each use a free plan; check the numbers on the day you switch each one on, because free plans change.

| Piece | Cost | Account? | Limits to know | When the limit is hit |
| --- | --- | --- | --- | --- |
| Cron on jenga-cloud + `healthcheck.sh` (the uptime check) | $0 | No | Runs only while the server is up. Checks from inside the server, through the same front door a tunnel user reaches. Every 5 min. | If the server or cron is down, nothing alerts. That is what the dead-man's switch row is for. |
| `log` route | $0 | No | A file on the server. Nobody is paged. | Fine as the always-on record. Add a second route for paging. |
| `email` route (SMTP through a team mailbox) | $0 if the team already has a mailbox | No new one | The mailbox's own daily send cap and its app-password rules | Mail is refused: the route says `FAILED`, other routes still go. A mailbox that needs a paid plan to send is out of scope: use `ntfy` or `whatsapp`. |
| `whatsapp` route (WhatsApp Cloud API test number) | $0 for test messages | Needs the team's existing Meta developer account | Test number only. Up to 5 test recipients. Free text reaches a number only if that number wrote to the test number in the last 24 hours. Access tokens made in the console can expire in about a day: use a long-lived system-user token. | The alert may not arrive overnight. Treat WhatsApp as a nudge, never as the only route. Never use it to message real users from here. |
| `ntfy` route (ntfy.sh push to a phone) | $0 | No account | Public service with rate limits (about 250 messages a day per sender on the free server; check on the day; we send a few). The topic name is the only secret. Alert text goes to a third party (check names and counts only, never user data). | Send is refused: the route says `FAILED`. Self-hosting ntfy on the server removes the third party; it needs a free port in 5180–5189 and Nilay's yes. |
| Dead-man's switch (optional): Healthchecks.io free plan | $0 | Yes, Nilay decides | About 20 checks on the free plan. Check on the day. | Off by default (`HEARTBEAT_PING_URL` empty). Without it, a dead server is noticed by a person. |

Not used, because staging is on `127.0.0.1` and unreachable from outside: external uptime services (UptimeRobot, Better Stack and similar). Their free plans can be non-commercial only. Revisit when production has a public address (B34b) and the terms are checked. Not built yet: Uptime Kuma (open source, self-hosted status page). It needs a UI set-up by hand and one free port; add it only if Nilay wants a page to look at.

## Switch it on (the Mac session, after Nilay's yes)

Run these on the jenga-cloud server, from the repo folder. Every step that changes something is marked. Do them in this order.

0. **Tools needed on the server:** `bash`, `curl`, `jq`, `docker`, `awk`, `sha256sum`, `df`, `gpg`, `flock`, `openssl`, and `python3` when photos are on (all standard; install `jq` and `curl` with the system package manager if missing). Without `jq` the `api` check reports "not JSON" and FAILs.
   **For the backup, in this order:** (a) deploy so the migration `20261224020600_pt3a_01_deletion_list.sql` is applied to `tonightly_staging` (without it no backup is taken); (b) make the key and give Nilay a copy to keep off the server (`docs/runbooks/restore.md`, "The key"); (c) if photo uploads are on, set `BACKUP_STORAGE_URL` and `BACKUP_STORAGE_KEY` in `monitoring.env`; (d) `bash infra/monitoring/nightly-backup.sh --apply`, then `bash infra/monitoring/backup-drill.sh --apply --from-latest`; (e) after that passes, delete the old unencrypted `nightly/*.dump` files by hand; (f) install the cron lines.
1. **Look first (changes nothing).**
   ```bash
   bash infra/monitoring/healthcheck.sh --dry-run --alert
   bash infra/monitoring/backup-drill.sh
   bash infra/monitoring/nightly-backup.sh
   ```
2. **Make the settings file** *(creates a git-ignored file on the server)*:
   ```bash
   cp infra/monitoring/monitoring.env.example infra/monitoring/monitoring.env
   chmod 600 infra/monitoring/monitoring.env
   ```
   Leave `ALERT_ROUTES=log` for now.
3. **Run the check once by hand.** Staging should be up (`docs/ops/STAGING.md`). `takedowns` and `budget` need the migrations applied to `tonightly_staging`.
   ```bash
   bash infra/monitoring/healthcheck.sh
   ```
4. **Take a first backup and run the first drill** *(writes a dump, creates and drops `tonightly_staging_drill`)*. Write down the time it prints: that is how long a restore takes.
   ```bash
   bash infra/monitoring/nightly-backup.sh --apply
   bash infra/monitoring/backup-drill.sh --apply
   bash infra/monitoring/backup-drill.sh --apply --from-latest
   ```
5. **Send a test alert to the log** *(writes one line)*, then fill in each route you want, one at a time, and test it:
   ```bash
   echo "test" | bash infra/monitoring/alert.sh TEST "Plansy staging test alert"
   # after filling a route in monitoring.env and adding it to ALERT_ROUTES:
   echo "test" | ALERT_ROUTES=email bash infra/monitoring/alert.sh TEST "Plansy staging test alert"
   ```
   A route that is not fully set up says `skipped, not set: <names>`; it never pretends to have sent.
6. **Install the schedule** *(changes the server's crontab)*. Copy the lines from `crontab.example`, replace `/PATH/TO/REPO`, create the log folder first: `mkdir -p ~/.local/state/plansy-monitoring`. Then `crontab -e`.
7. **Prove the alert path with a real fault** *(stops staging for a minute; never during a walk-through)*: `bash infra/staging/deploy.sh down --apply`, wait for one cron tick, see the alert arrive and the `FAIL` lines in the log, then `bash infra/staging/deploy.sh deploy --apply` and see `RECOVERED`.
8. **Walk each runbook once on staging** (`docs/runbooks/`) and write the date and the time it took in `STATUS.md`. B35 is not "done" in the plan until the drill is timed and each runbook is walked.

To switch everything off: remove the cron lines (`crontab -e`). Nothing else is running.

## Tests (no server needed)

```bash
bash infra/monitoring/test.sh      # 30+ checks; part 2 starts a throwaway Postgres on a unix socket and skips itself if there is no server binary
bash infra/monitoring/test-backup.sh   # backup and restore end to end; needs the local database container
bash infra/monitoring/test-restore-shm.sh   # a database big enough to need more than 64 MB of shared memory; about 3 minutes, same container
```

A check that stays `SKIP` for 6 runs in a row (30 minutes) becomes a `WARN`, so a check that can not look is not silent. `--fixture` can not be combined with `--alert`. The `deploy_dump` line reads the newest dump in full (once per file) and shows FAIL if it is cut off (not when `pg_restore` could not run, and not for a dump written in the last `BACKUP_FRESH_MINUTES` minutes: those are SKIP). The disk line also reads Docker's data folder when it can.

The individual commands:

```bash
bash infra/monitoring/healthcheck.sh --dry-run                                 # lists the 12 checks, calls nothing
bash infra/monitoring/healthcheck.sh --fixture infra/monitoring/fixtures/healthy   # all OK, exit 0
bash infra/monitoring/healthcheck.sh --fixture infra/monitoring/fixtures/broken    # all red, exit 1
bash infra/monitoring/backup-drill.sh                                          # dry run: lists 9 steps, touches nothing
```

`PG_PREFIX=env` makes the scripts talk to any Postgres you point `PGHOST` at instead of the Supabase container. That is how the `--apply` paths were tested without Docker.

## Known limits

- **Webhook failures** have no table of their own yet (the WhatsApp and payment webhooks are later work). Until then they show up under `failed_jobs` and `errors` only. When those tables exist, add one check each.
- **Error tracking inside the apps** (the stack trace in a web page or phone app) is not set up: the free hosted trackers need an account. Server-side errors are covered by the log count. Decide with Nilay before the beta.
- **Staging only.** Production needs managed backups (plan/01) and an outside uptime check; these scripts are the pattern, not the production set-up.
- **Cron runs on the server it watches.** See the dead-man's-switch row.
- **The error count** reads Docker's logs, which Docker rotates. A very noisy minute can push older lines out before the check sees them.
- **No agent ran the live paths.** Built and tested from a cloud session with no Docker and no staging: the live checks were run against a throwaway local Postgres built from the real table definitions, and the HTTP checks against fixtures. First run on the real server is step 3 above.

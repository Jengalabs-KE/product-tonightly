# Plansy data jobs as systemd user units

Prepared, not installed. Install them after `main` is on staging, when Nilay says so.

| Timer | When (Africa/Nairobi) | Runs | Time limit |
| --- | --- | --- | --- |
| `plansy-places.timer` | Monday 02:40 | `run-job.sh places`: open-data refresh (Overture, OpenStreetMap, Wikidata; Foursquare only if switched on) | 13 h |
| `plansy-events.timer` | every 15 minutes | `run-job.sh events`: one discovery tick. Each source is read once a night, 00:00 to 06:00 | 7 h |
| `plansy-trends.timer` | hourly at :20 | `run-job.sh trends`: checks that the API worker's trend figures are fresh. Reads only | 25 min |

A unit that fails starts `plansy-job-alert@<job>.service`. It adds a line to `~/.local/state/plansy-jobs/unit-failures.tsv`
and sends one alert through `infra/monitoring/alert.sh`, unless one is already out for that job.

The runner (`infra/jobs/run-job.sh`) does the rest, as under cron: lock (no overlap), retries, disk guard, run record,
"recovered". A run cut off by the unit's time limit is only in `unit-failures.tsv`, not in `runs.tsv`. The events job is
not retried after a failed night or step (exit 3): the next tick tries again. `docs/runbooks/scheduled-jobs.md` explains the jobs and how to read a failure. It still describes cron:
use either these units or `install-cron.sh`, never both (the installer refuses when the cron block is there).

**Why the events timer is not once a day.** Events refresh once a day, but the tick is built to wake every 15 minutes:
it raises an alert after 60 minutes without a run, and the health check goes red after 7 hours without a good run.

Trends from Instagram and Google (`src-igtrends`, `src-searchtrends`) and the other sources in `sources.conf` are not in
these units. They stay off.

## Settings (names only; values stay on the server, files mode 600)

| File | Names |
| --- | --- |
| `infra/jobs/jobs.env` (copy `jobs.env.example`) | `INGEST_DATABASE_URL` (required for places), `INGEST_FSQ_PATH`, `EVENTS_CITY`, `DISCOVERY_ENV_FILE`, `TRENDS_DB`, `TRENDS_MAX_MINUTES`, `JOB_*`, `JOBS_STATE_DIR` |
| `~/.config/plansy/discovery-nairobi.env` | `DISCOVERY_DATABASE_URL` (required for events), `DISCOVERY_ALERT_WEBHOOK` |
| `infra/monitoring/monitoring.env` (optional) | `ALERT_ROUTES` (default `log`, which tells nobody), the route's own names, `JOBS_EXPECTED` |

## Install

Do this in the checkout the jobs should run from (the staging one), as the user that runs staging.

1. Build the discovery environment once: `uv sync` in `services/discovery`.
2. Fill in the two settings files above.
3. See what each job would do. Nothing runs:

       bash infra/jobs/run-job.sh places --dry-run
       bash infra/jobs/run-job.sh events --dry-run
       bash infra/jobs/run-job.sh trends --dry-run

4. Print the install plan, read it, then apply it:

       bash infra/jobs/systemd/install-systemd.sh
       bash infra/jobs/systemd/install-systemd.sh --apply

   `--apply` refuses while `ALERT_ROUTES` names no email, whatsapp or ntfy route, because nobody would be told.
   `--accept-log-only` installs anyway.

5. Set `JOBS_EXPECTED=1` in `infra/monitoring/monitoring.env`, so the health check turns red for a job that never ran.
6. User units need lingering to run while nobody is signed in: `loginctl show-user "$USER" -p Linger` says `yes`.
   The jobs use Docker without sudo. If the user was added to the `docker` group after the last restart, restart the
   server (or the user's systemd) first.

## Check

    systemctl --user list-timers 'plansy-*'
    systemctl --user status plansy-places.service
    journalctl --user -u plansy-events.service -n 50
    tail -5 ~/.local/state/plansy-jobs/runs.tsv
    bash infra/monitoring/healthcheck.sh

Try the alert without touching a real job (`drill` is a made-up name, so no real job's alert is muted). It sends one
real alert over the routes you set:

    bash infra/jobs/systemd/job-alert.sh drill 7 exit-code
    rm ~/.local/state/plansy-jobs/drill.failing

Run one job now (same lock as the timer; this does real work):

    systemctl --user start --no-block plansy-trends.service

## Remove

    bash infra/jobs/systemd/install-systemd.sh --remove
    bash infra/jobs/systemd/install-systemd.sh --remove --apply

## Test (installs nothing)

    bash infra/jobs/systemd/test-systemd.sh

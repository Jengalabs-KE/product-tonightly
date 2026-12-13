# Scheduled jobs: places weekly, events nightly, trends hourly

Places, events and trends refresh on the server without anyone starting them. Every job retries, alerts once when it
fails, and says "recovered" when it works again. A takedown drill proves a removed venue or event is gone everywhere
and stays gone after the next refresh.

| Job | When (server time) | What it runs | Red after |
| --- | --- | --- | --- |
| `places` | Monday 02:40, weekly | `services/ingest/bin/run.sh refresh --area nairobi --force --osm-fetch overpass` (Overture, loaded only when its release has changed; OpenStreetMap by one Overpass request, until the founder picks a route; Wikidata. See `services/ingest/README.md`. Writes a run record; flags places that left the extract as "may have closed"; loads nothing if a count is more than 5% off the last run). Foursquare open places: only from the file named by `INGEST_FSQ_PATH`, nothing is downloaded, and the source is paused until an admin turns it on | 8 days without a good run |
| `events` | every 15 minutes | one discovery tick (`services/discovery/deploy/tick.sh`). The tick reads sources only in its night window (00:00-06:00), once a night, under its robots and opt-out rules | 2 hours without a good run, or no night report for 30 hours |
| `trends` | 20 past every hour | a read-only watch. The API worker computes trends itself (`trending_hourly` schedule row); this job fails if that row is off, the newest hour is over 130 minutes old, or the last run failed | 130 minutes without a new hour |

Every job runs through `infra/jobs/run-job.sh`, which adds:

- **Lock**: a second start while the job runs does nothing.
- **Retries**: 3 tries, waiting 1, then 2 minutes. Each try has a time limit (places 4 h, events 6 h, trends 5 min).
  The places import runs in a named Docker container (`plansy-job-places-<pid>-<try>`). After a failed or timed-out try
  the runner removes that container and starts the next try only when it is gone. If it will not stop, the job ends
  and alerts; it never runs two imports at once.
- **Run record**: one line per run in `~/.local/state/plansy-jobs/runs.tsv` (started, job, result, tries, seconds, exit code). Logs in `~/.local/state/plansy-jobs/logs/`, kept 14 days.
- **One alert**: after the last failed try, one FAIL alert through `infra/monitoring/alert.sh`, not again while it keeps failing, then one RECOVERED alert on the next good run.
- **Disk guard**: places and events download data. At 80% disk use or more they do not start, and they alert. Places downloads older than 21 days (`services/ingest/data/`) are deleted after each run.

## Google place IDs stay off

The Google place-ID loader (`services/ingest/tonightly_ingest/google_ids.py`, command `google-ids`) is not one of these
jobs; nothing schedules it. It stays off unless `GOOGLE_PLACES_API_KEY` **and** `INGEST_GOOGLE_IDS=on` are both set:
with either one missing it makes no call to Google. Takedown removals of stored Google IDs still run. Turning it on is
Nilay's decision. Details: `services/ingest/README.md`, "Google place IDs".

## You are here because

- An alert says `Plansy job places: failed after 3 tries` (or events, or trends), or `not started, disk at 85%`.
- The health check shows `places_job`, `events_job` or `trends` in red.
- You want to switch the jobs on or off, or run the takedown drill.

## Switch the jobs on

Only Nilay decides when. Do these on the server, in the repo checkout that staging runs from.

1. Fill in the settings (names only in git): copy `infra/jobs/jobs.env.example` to `infra/jobs/jobs.env` and set
   `INGEST_DATABASE_URL` to the staging database. Without it the places job refuses to run (it would otherwise write to
   the shared development database). The events job reads the discovery settings file (`~/.config/plansy/discovery-nairobi.env`).
2. Look at what each job would do. Nothing runs:

    bash infra/jobs/run-job.sh places --dry-run
    bash infra/jobs/run-job.sh events --dry-run
    bash infra/jobs/run-job.sh trends --dry-run

3. If the old discovery-only schedule is installed, take it out first (the installer refuses otherwise, so the tick
   never runs twice):

    bash services/discovery/deploy/install-cron.sh nairobi --remove

4. See the lines, then install them. Installing twice changes nothing; other crontab lines are kept:

    bash infra/jobs/install-cron.sh --print
    bash infra/jobs/install-cron.sh

5. Set `JOBS_EXPECTED=1` in `infra/monitoring/monitoring.env` if the health check runs as another user. (It also sees the
   installed block in the crontab by itself.)

## Switch the jobs off

    bash infra/jobs/install-cron.sh --remove

This takes out only the `plansy-jobs` block. A job already running finishes its current try. Trends keep running in
the API worker; only the watch stops.

## Read a failure

1. The run record says what happened, newest last:

    tail -5 ~/.local/state/plansy-jobs/runs.tsv

   `failed 3 1` means three tries, last exit code 1. `timeout` means a try hit its time limit. `skipped_disk` means
   the disk guard held it back.
2. The log of the day has every try's output:

    less ~/.local/state/plansy-jobs/logs/places-$(date +%F).log

3. By job:
   - **places**: the log shows the refresh result per source. Exit 3: a source failed (network) or the
     database refused. A network fault usually clears by the next week's run; to run it now, start it by hand (below).
     Exit 1: **drift stop**. The new pull's place count was more than 5% off the last run, so nothing was loaded. Do not
     just retry. Look at the counts in the log and the run record in `services/ingest/data/`. If the pull is wrong (a half-empty download), leave
     it: the next weekly run pulls again. If the change is real, a person loads it by hand, one source at a time:
     `bash services/ingest/bin/run.sh refresh --area nairobi --source osm --force --accept-drift`. The job never passes
     `--accept-drift` itself.
     After a database rebuild, or after a source was purged and unpaused, the weekly run does not load an Overture
     release it has already loaded (`release ... unchanged`). A person loads it again by hand:
     `bash services/ingest/bin/run.sh refresh --area nairobi --source overture --reload`. The job never passes
     `--reload` itself.
   - **events**: see the discovery tick log in `services/discovery/var/log/tick-nairobi-<date>.log` and
     `discovery status --city nairobi` (services/discovery/README.md). A missing settings file fails at once.
   - **trends**: the worker is down (health check line `worker`), the `trending_hourly` row was switched off, or the
     trending job failed (`select last_error from public.jobs where kind = 'ranking.trending_hourly' order by id desc limit 1`).
   - **disk**: follow [full-disk.md](full-disk.md), then run the job by hand.
4. Run a job by hand, the same way cron does (it takes the same lock, so it never overlaps the scheduled run):

    bash infra/jobs/run-job.sh places

5. The next good run sends the RECOVERED alert and the health check line turns green.

## Run the takedown drill

The drill proves plan/03's 24-hour promise end to end. On a throwaway database (never staging) it loads a made-up venue
and event through the real importers (Overture, OpenStreetMap, vendor with a review excerpt, discovery and its live
writer), fills the caches (search docs, nearby feed, a curated collection, trending, good-for, the answer cache),
takes both down the way the admin console does, checks each source and cache, imports everything again on the same
fixtures, and checks again. It refuses any database whose name does not say `test` or `drill`.
This is the drill on the real importers; the monthly database drill is [takedown-drill.md](takedown-drill.md).

    bash infra/jobs/takedown-drill.sh --dry-run
    bash infra/jobs/takedown-drill.sh

A pass ends with `38 passed`. A failure names the source that still serves the item, for example
`test_still_gone_after_reimport[event listing]`. That is a leak: stop and tell Nilay.

## Check it worked

    bash infra/monitoring/healthcheck.sh

Good: `places_job`, `events_job` and `trends` are OK (before the jobs are switched on, the two job lines say
"not switched on yet").

## Tell people

A job alert goes to the same routes as the health check. If a job fails two runs in a row, add a line to `STATUS.md`.

## Walked once

Not yet on staging.

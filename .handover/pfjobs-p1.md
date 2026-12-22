# pfjobs-p1: scheduled data jobs, prepared and switched off

Status: finished
Run: pfjobs-p1-a1. Model: Sonnet 5.6. Effort: high.

## Founder said

Nothing typed in this session.

## Done

New folder `infra/jobs/systemd/`: a service and a timer for places, events and trends, the alert unit
(`plansy-job-alert@.service` with `job-alert.sh`), `stop-leftovers.sh`, `install-systemd.sh`, `test-systemd.sh` and a
README with install, check and remove steps. No existing file changed. **Nothing installed, enabled or started. No job
run for real, no `.env` value read, nothing sent.**

The repo already had a job runner (`infra/jobs/run-job.sh`, built for cron: lock, retries, disk guard, alert). The units
call it instead of repeating it. Use the units or `install-cron.sh`, never both; the installer refuses if the cron block
is there. No Plansy cron schedule is installed today.

## The three jobs

| Job | Command | Settings (names) | Source switched on? (git config; the server database was not read) | Timer, Nairobi |
| --- | --- | --- | --- | --- |
| places | `run-job.sh places` → `services/ingest/bin/run.sh refresh --area nairobi --force --osm-fetch overpass --require-load` | `infra/jobs/jobs.env`: `INGEST_DATABASE_URL` (required), `INGEST_FSQ_PATH` | Overture, OpenStreetMap, Wikidata: on (not paused by default). Foursquare: paused | Monday 02:40 |
| events | `run-job.sh events` → `services/discovery/deploy/tick.sh nairobi` | `jobs.env`: `EVENTS_CITY`, `DISCOVERY_ENV_FILE`; `~/.config/plansy/discovery-nairobi.env`: `DISCOVERY_DATABASE_URL` (required) | **Almost nothing.** Only `jsonld:seeds` is on, weekly, with one seed page (`kicc.co.ke/kicc-events/`). Luma, ticket sites, venue event pages, iCal, RSS and the rest are `enabled = false` | every 15 min; sources once a night |
| trends | `run-job.sh trends` → `job-trends.sh` | `jobs.env`: `TRENDS_DB`, `TRENDS_MAX_MINUTES`; `infra/monitoring/monitoring.env` (optional) | A read-only watch. The API worker computes trends; its `trending_hourly` row is enabled by migration | hourly at :20 |

All three have a working command. **Places and events cannot run on this server yet:**

- `infra/jobs/jobs.env` does not exist in the staging checkout, and `~/.config/plansy/` does not exist.
- `services/discovery/.venv` is not built in the staging checkout, and `uv` is not on the server's `PATH`.
- Disk is at 75%. Places and events do not start at 80%.

`install-systemd.sh --apply` refuses while a needed file is missing.

## The alert

`OnFailure=` starts `job-alert.sh`, which records time, job, result and exit status in
`~/.local/state/plansy-jobs/unit-failures.tsv`, and alerts through the existing `infra/monitoring/alert.sh`. The runner
already alerts for failures it sees, so the unit alert only sends when none is out (a time limit, a kill, a refused
settings file). The next good run says RECOVERED. The text holds no log lines or settings.

`ALERT_ROUTES` defaults to `log`, **which tells nobody**. PF17 ("alert arrives") needs a real route.

## Choices made that differ from the brief

- **Events timer wakes every 15 minutes, not once a day.** Sources are still read once a night. The tick raises an alert
  after 60 minutes without a run (`tick_gap_minutes`), and the health check goes red after 7 hours without a good run.
  A strictly daily timer would mean changing both, and would drop the daytime re-checks.
- **One extra script, `stop-leftovers.sh`:** if systemd cuts the places job off, its Docker import would keep running
  and the next run would start a second one.

## Questions

1. Which alert route should the jobs use: email, WhatsApp test number or ntfy (all free, already built)?
2. Is the 15-minute events timer acceptable for "daily"?
3. DECISIONS #52 and #53 say the sources are on, but `services/discovery/config/cities/nairobi.toml` still has them off
   (some also need a `permission` entry). Who switches them (PF41 onwards)? Until then PF16's "events for the next 14
   days" will not happen.
4. "Trends" here is the watch on the app's own trending. The Instagram and Google trend jobs (`src-igtrends`,
   `src-searchtrends`) are in no unit. Are they wanted as units later (PF41, PF45)?

## For whoever installs (after `main` is on staging)

Follow `infra/jobs/systemd/README.md`. Also set `JOBS_EXPECTED=1` in `monitoring.env` (the health check otherwise looks
for the cron block). `docs/runbooks/scheduled-jobs.md` still describes cron; it is outside this part's files.

## Test output (22 Dec, through the heavy gate)

`heavy -- bash infra/jobs/systemd/test-systemd.sh`: **36 passed, 0 failed.** It covers:

- `systemd-analyze --user verify` on the filled-in units (alert template as `@drill`): exit 0, no output about them.
- `systemd-analyze calendar` on each schedule:

      places  Mon *-*-* 02:40:00 Africa/Nairobi   next: Mon 2026-12-28 02:40 EAT, then 2027-01-04
      events  *-*-* *:00/15:00 Africa/Nairobi     next: Tue 2026-12-22 21:15 EAT, then 21:30
      trends  *-*-* *:20:00 Africa/Nairobi        next: Tue 2026-12-22 21:20 EAT, then 22:20

- the installer: print mode writes nothing and calls no `systemctl`; `--apply` and `--remove` tried only with a fake
  `systemctl` and a temporary folder.
- the alert, run directly after a made-up failing command (`bash -c 'exit 7'`), with the log route in a temporary file:

      FAIL Plansy job drill: unit failed | The drill job failed at 2026-12-22T21:12:42+03:00: result exit-code, exit status 7. ...

  Also: no second alert, RECOVERED on the next good run, the values systemd passes, nothing from `jobs.env` in the text.
- `stop-leftovers.sh` with a fake `docker`.

Also run by hand from this checkout, changing nothing: the installer's print mode (it lists the 7 units and the 3 files
missing here) and `run-job.sh <job> --dry-run` for all three. `systemctl --user list-unit-files 'plansy-*'`: 0 units.

The units were checked, not run by systemd: `OnFailure=`, the time limits and lingering behaviour are untried until
installed (`Linger=yes` is set; systemd 255 passes the exit status to the alert unit).

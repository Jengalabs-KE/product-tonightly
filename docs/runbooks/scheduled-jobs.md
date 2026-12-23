# Scheduled jobs: places weekly, events nightly, trends hourly

Places, events and trends refresh on the server without anyone starting them. Every job retries, alerts once when it
fails, and says "recovered" when it works again. A takedown drill proves a removed venue or event is gone everywhere
and stays gone after the next refresh.

| Job | When (server time) | What it runs | Red after |
| --- | --- | --- | --- |
| `places` | Monday 02:40, weekly | `services/ingest/bin/run.sh refresh --area nairobi --force --osm-fetch overpass` (Overture, loaded only when its release has changed; OpenStreetMap by one Overpass request, until the founder picks a route; Wikidata. See `services/ingest/README.md`. Writes a run record; flags places that left the extract as "may have closed"; loads nothing if a count is more than 5% off the last run). Foursquare open places: only from the file named by `INGEST_FSQ_PATH`, nothing is downloaded, and the source is paused until an admin turns it on | 8 days without a good run, or one source that loaded before not loaded or confirmed current for 8 days. A run in which no source loads (all paused, skipped or not due) exits 4 and alerts |
| `events` | every 15 minutes | one discovery tick (`services/discovery/deploy/tick.sh`). The tick reads sources only in its night window (00:00-06:00), once a night, under its robots and opt-out rules | 7 hours without a good run (the tick may hold the lock for 6 hours), or no night report for 30 hours |
| `trends` | 20 past every hour | a read-only watch. The API worker computes trends itself (`trending_hourly` schedule row); this job fails if that row is off, the newest hour is over 130 minutes old, or the last run failed | 130 minutes without a new hour |

Every job runs through `infra/jobs/run-job.sh`, which adds:

- **Lock**: a second start while the job runs does nothing.
- **Retries**: 3 tries, waiting 1, then 2 minutes. Each try has a time limit (places 4 h, events 6 h, trends 5 min).
  The places import runs in a named Docker container (`plansy-job-places-<pid>-<try>`, plus systemd's run id under the units). After a failed or timed-out try
  the runner removes that container and starts the next try only when it is gone. If it will not stop, the job ends
  and alerts; it never runs two imports at once.
- **Run record**: one line per run in `~/.local/state/plansy-jobs/runs.tsv` (started, job, result, tries, seconds, exit code). Logs in `~/.local/state/plansy-jobs/logs/`, kept 14 days.
- **One alert**: after the last failed try, one FAIL alert through `infra/monitoring/alert.sh`, not again while it keeps failing, then one RECOVERED alert on the next good run. The health check does not send that job again while the alert is open (its line stays red), but only while the runner keeps renewing its mark (`<job>.failing`, renewed by each run that still fails): after `places` 192 h, `events` 7 h, `trends` 3 h, or a source's "Red after" time without a renewal (schedule removed, cron dead), the health check sends that job itself. Its RECOVERED alert for other problems names the jobs that are still failing. When `ALERT_ROUTES` names email, whatsapp or ntfy, the events, reddit and searchtrends jobs also stop posting that same failure to `DISCOVERY_ALERT_WEBHOOK`; their other notices still go there.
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

## Data sources

Every other data source has a job line, a retry rule, an alert and a freshness check, in `infra/jobs/sources.conf`.
A source gets a cron line only when it is named in `JOBS_SOURCES_ON`, and `run-job.sh src-<name>` does nothing for a
source that is not. Which sources go on is the founder's decision (DECISIONS #52 and #53). Every other rule must be
met too.

### Which sources are on (22 Dec 2026)

`jobs.env.example` names one scheduled source, `searchtrends`. The Luma city feed is on too, inside the `events` job.
Robots files and terms, and every source one by one: `docs/research/SOURCE-SWITCHES-2026-12-22.md`. "Off" below
means leave it out.

| Source | Decision | State | What still blocks it |
| --- | --- | --- | --- |
| `searchtrends` (Google Trends) | #52, #53 | **On** | Nothing. Country level only (KE) |
| Luma feed (`events` job) | #53 | **On** | Nothing. Feed only, never pages |
| `venuecrawl` | #46, #52 | Off | No page is listed for a cleared site, so a run would read nothing |
| `venueevents` | #46, #52 | Off | No page has the verdict "allowed"; no scheduled command |
| `listings` | #52 | Off | Nairobi Now waits for Nilay's yes for that site; KenyaBuzz and Myjiji are never read |
| `igtrends` | #51, #52, #53 | Off | Nilay's own login on the server, then `enabled = true` in `config/trends/nairobi.toml` |
| `tiktok` | #46, #52 | Off | TikTok's terms forbid it, and the data is not on a public page |
| `youtube` | #52 | Off | YouTube's policies forbid this use; also needs a key from Nilay's own project |
| `wikiviews` | #52 | Off | Linking articles is barred by Wikipedia's robots.txt; needs a contact detail (D11) |
| `commons` | #52 | Off | Commons robots.txt bars the API path |
| `reddit` | #53 | Off | An account and Reddit's written approval; robots.txt bars the API host too |
| `meetup` | #53 | Off | An account (paid); terms not readable; no scheduled command |
| `allevents` | #53 | Off | Terms bar it; Nilay must confirm again before a reader is built |
| `ownimport` | #47 | Off | No scheduled command; run by hand when there is a delivery |
| Google Maps pages (not in `sources.conf`) | #46, #53 | Off | Its record says Google's terms forbid it, and it has no live reader |

### What the server needs before the first run

No secret goes in git. Nothing here is installed by any script, and nothing was run.

1. A checkout of `main` with no spaces or `%` in its path, plus `bash`, `cron`, `flock`, `timeout`, `curl` and `uv`
   (Python 3.12 or newer).
2. In `services/discovery`: `uv sync --frozen`. The `events` and `searchtrends` jobs run `.venv/bin/discovery` there.
3. `~/.config/plansy/discovery-nairobi.env`, owned by the job user, mode 600, with `DISCOVERY_DATABASE_URL` (required)
   and, if wanted, `DISCOVERY_ALERT_WEBHOOK`.
4. The database migrations on `main`, applied to the database named there. Trend counts need
   `20261212220000_pdgtr_01_search_trends.sql`.
5. `infra/jobs/jobs.env`, copied from `jobs.env.example`, mode 600, with `INGEST_DATABASE_URL` filled in.
6. Docker, for the `places` job.
7. `bash infra/jobs/install-cron.sh --print`, read the lines, then run it without `--print`.

A failed `searchtrends` run is a failed job: `run-job.sh` sends one alert and the next hourly run is the retry. A blocked run (exit 3: the
site pushed back, or sent a page that is not the feed) is treated the same way. A robots.txt that could not be read
(a timeout, a server error) is a failed run too. A missing `.venv`, a missing settings file
(`~/.config/plansy/discovery-nairobi.env`, mode 600), or one with no `DISCOVERY_DATABASE_URL`, fails the same way. Three failed runs in a row also raise
discovery's own alert. Status: `services/discovery/.venv/bin/discovery search-trends --city nairobi --print-status`
(same env file loaded).

Kill switches for the two that are on: set `enabled = false` in `config/cities/nairobi.toml`, or
`discovery purge-source --source gtrends:nairobi --reason "..."` (or `luma:nairobi`), which also deletes its data.

An organiser asks to be taken down: `discovery takedown --organiser "..." --reason "..."`. Stored Luma events hold no
organiser, so also run it with `--url` (the event's Luma link) or `--item` for each one that must go now. The next
nightly Luma run takes down the rest that are still in the feed.

| Source (`src-<name>`) | Schedule when on | Red after | Kill switch (`public.sources` key) |
| --- | --- | --- | --- |
| `igtrends` | hourly | 3 hours | `ig:trends` (and the discovery config) |
| `tiktok` | daily 03:30 | 50 hours | `tiktok_creative_center` |
| `youtube` | daily 03:45 | 50 hours | `youtube_data_api` |
| `wikiviews` | daily 04:15 | 50 hours | `wikipedia_pageviews` |
| `commons` | Tuesday 04:20 | 8 days | `wikimedia_commons` |
| `venuecrawl` | Wednesday 04:30 | 8 days | `venue_site` (per site) |
| `listings` | Thursday 05:00 | 8 days | per-site keys |
| `reddit`, `searchtrends` | hourly | 3 hours | per-site keys |
| `ownimport`, `meetup`, `venueevents`, `allevents` | none: no scheduled command exists | | |

Switch another on, with one line in `infra/jobs/jobs.env` (server only, mode 600; the runner refuses a file others can read):

    JOBS_SOURCES_ON="searchtrends venuecrawl"

The discovery and trends env files (`DISCOVERY_ENV_FILE`) follow the same rule: owned by the job user and mode 600, or `tick.sh` and `trends-tick.sh` exit 2 and do not start. The Instagram session file is checked the same way (`read_session` refuses a file not owned by the job user or with group or other bits). An Instagram challenge halt also sets `sources.paused` for `ig:trends`; only a person clears it, with `update sources set paused = false`.

then run `bash infra/jobs/install-cron.sh` again. Switch one off by taking its name out and installing again.
Run one by hand even when it is off: `JOB_FORCE=1 bash infra/jobs/run-job.sh src-tiktok`.
See what a source would do: `bash infra/jobs/run-job.sh src-tiktok --dry-run`.

Each source has a source tag in its rows and its own kill switch; a source that is on here but paused in
`public.sources` shows as WARN `src_<name>_switch`. Public pages only, no CAPTCHA solving, no paid proxies, and no
reviewer or poster names, handles or photos are stored.

**Instagram trends** (`igtrends`): the job passes its exit code on. 2 (no usable session) and 3 (halted by a
challenge) are deliberate stops: not retried, one alert. Nilay logs in himself with `instaloader --login <user>`;
no script handles a password. To stop Instagram completely, pause both Instaloader routes: `ig:trends` and the
discovery Instagram source, in `public.sources`.

**Reddit and search trends** (`reddit`, `searchtrends`): a failed run (exit 1) is not tried again at once, because
these sources never ask again after a refusal. The next hourly run is the retry. The first failed run alerts once.

**Alerts, not pauses**: when a job fails the runner alerts once and keeps the schedule. It does not pause the
source. A person decides whether to pause it in `public.sources`.

## Google Maps reader: not scheduled

The Google Maps public-page job (`services/gmaps`, source `google_maps_web`) has a reader but **no job
line here**: nothing schedules it, `install-cron.sh` does not know it, and the source is paused in
`public.sources`. It stays off until its review is clean and Nilay switches it on. On 23 Dec 2026 its
one trial met Google's "limited view" for signed-out visitors and stopped, so switched on today it
would stop at its first page each night. Details and commands: `services/gmaps/README.md`.

By hand, for a look (it asks nothing while the source is paused):

    DATABASE_URL=... GMAPS_DOCKER_NETWORK=... services/gmaps/bin/run.sh run --dry-run

When a job line is added, it must treat exit code 3 (the site pushed back) like the Instagram job's
deliberate stops: one alert, **no retry**. The job itself refuses to ask anything more on a day it has
met a wall, so a retry would exit 0 and hide the alert.

## Break a job on purpose

This shows that a broken job gives one alert, not one per run, and that the next good run says so. It runs a made-up
job, and the alert goes only to a log file and a stand-in receiver on the same machine. No settings are read, no
real job or source runs, and no person is told.

    bash infra/jobs/alert-drill.sh

A pass ends with `Drill passed`. To watch a real source job's alert the same way, start
`infra/monitoring/standin-receiver.py` and point the ntfy route at it (its first lines say how).

## Switch the jobs off

    bash infra/jobs/install-cron.sh --remove

This takes out only the `plansy-jobs` block. A job already running finishes its current try. Trends keep running in
the API worker; only the watch stops.

## Read a failure

1. The run record says what happened, newest last:

    tail -5 ~/.local/state/plansy-jobs/runs.tsv

   `failed 3 1` means three tries, last exit code 1. `timeout` means a try hit its time limit. `skipped_disk` means
   the disk guard held it back.

   Under the systemd units, a run cut off by the unit's time limit leaves no line here. It is in
   `~/.local/state/plansy-jobs/unit-failures.tsv`.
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
     `discovery alerts --city nairobi` (services/discovery/README.md). A missing settings file fails at once.
     Exit 3: a night or a step of the tick failed. The runner does not retry it (the tick tries the sources again
     itself), alerts once, and counts every tick as failed while that alert is open in `discovery alerts`. It closes,
     and RECOVERED is sent, when the step or a night runs cleanly. One source failing among many is not exit 3.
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

Not yet on staging. The alert drill passed on the server, from a work copy, on 23 Dec 2026.

# pfjobs-fix1: fixes after review round 1 of the data job units

Status: finished

Model: claude-sonnet-5-6, effort medium. Run id: pfjobs-fix1-a1.

A failed events night now raises one alert, and the next good run sends one RECOVERED. Nothing was installed,
enabled or started. No real job, source or settings file was touched.

## Finding 1 (major): fixed

**Before.** The review's input, a tick reporting `night_failed:nairobi` and `tick_step_failed:nairobi:night`, through
the real `cmd_tick` with a stand-in scheduler:

    "alerts": ["night_failed:nairobi", "tick_step_failed:nairobi:night"]
    E   AssertionError: assert 0 == 3          (4 of the 5 new tests failed; the 5th is the "not a failure" case)

**After.** The same input exits 3: `5 passed`.

**What changed.**

- `discovery tick` exits 3 while a failed night, step or unfinished night is open for the city, not only on the tick
  that raised it. Without that, the next tick (sources already tried three times, or the night report already closed)
  exits 0 and sends a false RECOVERED.
- `run-job.sh` does not retry exit 3 for `events`. A retry would find nothing left to do, exit 0 and hide the failure.
  The tick tries the sources again itself, 15 minutes later.
- `tick()` now lists `night_unfinished` in its alerts.
- `tick.sh` sends no "tick crashed" webhook for exit 3 (the tick already sent the alert).
- A source that failed among many does not count (`source_failed`, `source_blocked`).

**Callers of the tick.** `tick.sh` (under the runner, or from discovery's own `install-cron.sh`) is the only scheduled
one. `discovery night` (by hand) calls the same code and still exits 0.

**Tests.** `test_cli.py` (exit code, later tick, one failing source), `test_schedule.py` (unfinished night listed, good
night lists nothing), `test-systemd.sh` (runner and `tick.sh` with a fake discovery: two failed ticks, one alert; two
good ticks, one RECOVERED).

## The other findings

| # | Result | Check |
| --- | --- | --- |
| 2 | Fixed. `--remove` takes out whatever units are there; a timer whose file is gone is stopped | `test-systemd.sh` |
| 3 | Fixed. The run id is at the END of the container name (not the start, so the name check in `infra/jobs/test.sh` still matches); no run id, nothing removed | `test-systemd.sh` |
| 4 | Fixed. `JOBS_STATE_DIR` is read as the shell reads it | `test-systemd.sh` |
| 5 | Fixed. `AccuracySec=1s` | `test-systemd.sh` |
| 6 | Fixed. The unit names no city file; the installer checks the file for `EVENTS_CITY` | `test-systemd.sh` |
| 7 | Fixed. `--remove` runs `clean --what=state` and says what is kept | `test-systemd.sh` (fake `systemctl`; the real command was not run) |
| 8 | **Partly fixed.** `run-job.sh` and all six discovery deploy scripts that read a settings file now refuse a bad one and print no part of it. Still open below | `test-systemd.sh` (runner and `tick.sh`) |
| 9 | Fixed. Empty database settings are refused, by name | `test-systemd.sh` |
| 10 | Fixed. The plan says "log only, nobody is told"; `--apply` needs a paging route or `--accept-log-only` | `test-systemd.sh` |
| 11 | **Open.** `services/ingest/bin/run.sh` is outside the files of this part | none |
| 12 | Fixed. `install-cron.sh` refuses while a unit timer is installed | `test-systemd.sh` |
| 13 | Fixed. `--remove --apply` refuses while the places job runs | `test-systemd.sh` |
| 14 | Fixed. Runbook, units README and the unit alert name `unit-failures.tsv` | `test-systemd.sh` (alert text) |
| 15 | Fixed. `TimeoutStopSec=5min` | `test-systemd.sh` |

## Open

- **8, two places outside this part's files:** `infra/monitoring/alert.sh:24` (reads `monitoring.env`) and
  `infra/jobs/job-trends.sh:17` (the same file). A badly quoted value in `monitoring.env` can still reach the journal.
  Same three-line fix as in `run-job.sh`.
- **11:** make `services/ingest/bin/run.sh` exit 3 when `docker info` fails.

## Good to know before installing

- While an events alert is open, every tick counts as failed. After 7 hours the health check turns red for `events`
  too. An unfinished night stays open until a full night runs.
- `--apply` now refuses on a server with `ALERT_ROUTES` unset, unless `--accept-log-only` is given.
- Not tried under real systemd (no unit may be installed): `AccuracySec`, `clean`, `is-active`, the stop limit.

## Tests run (all through the heavy gate)

- `infra/jobs/systemd/test-systemd.sh`: 57 passed, 0 failed.
- `infra/jobs/test.sh`: 103 passed, 0 failed.
- Discovery tests, with Postgres on a private database (`tonightly_pfjobs_fix1`, dropped afterwards): all passed,
  1 skipped.
- No virtualenv or `uv` was on the server, so `uv` 0.9.5 and the environment went into the run folder.

## One blocked commit

The first commit was blocked by auto mode. Its message carried a session link line, which decision 146 and this
brief forbid. The commit was made without the line.

## Founder said

Nothing.

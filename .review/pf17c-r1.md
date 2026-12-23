Round: 1
Findings: 6
Blockers: 0
Majors: 2

Reviewed: `git diff c50e0578c5...oracle/pf17c` (5ae97cd68). Every case below was run on the old and the new code, with
made-up data, a local log and the local stand-in receiver only.

1. [major] infra/monitoring/healthcheck.sh:424-428: **a new outage of something else can go unsent for up to an hour.**
   Input: the places job is failing and already alerted. The API goes down (sent), comes back, and goes down again
   within `ALERT_REPEAT_MINUTES` (60). New code: the second outage sends nothing ("Alert already sent for this
   problem"), and nobody was told the API came back. Old code: the second outage is sent at once.
   Cause: with only a runner-alerted job red, `level` is OK but `worst` is FAIL, so neither branch runs and the old
   `last-alert` signature stays. One failed night can keep the events job red for many hours, so this is a real state.
   Smallest fix: line 424 test `"$level" = OK` instead of `"$worst" = OK`, and make line 428 a plain `else`. Tried on a
   scratch copy: the recovery and the second outage are both sent. The text "All checks are OK now" must then change
   when a job is still red. Add this case to `infra/monitoring/test.sh`.

2. [major] infra/monitoring/healthcheck.sh:408: **an old `<job>.failing` mark silences the health check for good.**
   Input: `trends.failing` is there, the schedule is taken out (`install-cron.sh --remove` leaves the mark), and the
   API worker's trends then stop (newest hour 5000 min old, repeat limit 0, 3 checks). New code: 0 alerts. Old: 3.
   The runbook says trends keep running after the switch-off, so the health check is then their only watch. The same
   happens to any job if cron dies while its mark is there: the runner cannot send, and the health check will not.
   Smallest fix: trust the mark only while the runner is alive. `run-job.sh:139` touches the mark on each run that
   still fails; `told_by_runner` accepts it only if it is newer than that job's own limit (places 192 h, events 7 h,
   trends 3 h, a source its grace in `sources.conf`). Tried on a scratch copy for trends with a 5-hour-old mark: sent.

3. [minor] infra/jobs/run-job.sh:120: a paging route that is named but not filled in mutes the working webhook.
   Input: `ALERT_ROUTES=log,ntfy`, no `NTFY_TOPIC`, `DISCOVERY_ALERT_WEBHOOK` works, a failed night (exit 3). New: nobody
   is told (ntfy "skipped", webhook held back). Old: the webhook gets it. It needs a settings mistake, so minor.
   Smallest fix: set `PLANSY_JOB_PAGES=1` only if the named route also has its settings.

4. [minor] services/discovery/deploy/tick.sh:23: a second, different critical failure of the events job is sent nowhere
   while the first is open. Input: `night_failed`, then `tick_step_failed` on the next tick, ntfy and webhook both working.
   New: one message in all. Old: the webhook got both. The hand-over names this limit. It fits "one alert per job", but
   the runbook should say it, so a person reads `discovery alerts` before calling the job fixed.

5. [minor] infra/jobs/sources.conf:21-22: a source that fails on and off sends a pair of messages each time.
   Input: search trends fail every other hour, 6 runs. New: 6 messages (3 FAIL, 3 RECOVERED). The job's own rule waited
   for 3 failures in a row. One HTTP 500 is enough, as exit 1 has no second try. Smallest fix: for these two hourly
   sources, alert at the second failed run in a row; or accept it and say so in the runbook.

6. [low] services/discovery/deploy/search-trends.sh:36: the script's own 10-minute limit gives exit 124. The runner reads
   that as its own limit, tries 3 times, and the alert says "timed out after 20m". Input: a fake command that exits 124.
   Smallest fix: `1,124` in the no-retry column for `searchtrends`. (`reddit` has a 30-minute limit, over the runner's 20.)

## The brief, point by point

- **One job broken on purpose raises one alert, not many: done.** The runner drill, `reddit`, and `searchtrends` with the
  real command each gave one FAIL over 3 or 4 broken runs. My own inputs (failed night, exit 124) also gave one each.
- **The next run recovers: done.** The first good run exits 0 and sends one RECOVERED; the run after it sends nothing.
- **Retry: done.** 3 tries for most jobs; for `reddit` and `searchtrends` the next hourly run is the retry, by choice.
- **Alert to a log and a stand-in receiver only: done.** The receiver listens on 127.0.0.1; the drill clears the settings.
- **Real fault found and fixed:** the two hourly scripts used to exit 0 after a failure, so the runner recorded "ok".
- **Changed beside the task:** the health check's alert rule (findings 1 and 2) and what goes to the webhook (3 and 4).
- **Hand-over claims:** true. Its test counts match mine. Findings 1, 2, 3, 5 and 6 are not in it.
- **Files, secrets, real data, AI credit:** only allowed files changed; none of the rest found.

## Tests run

- `infra/jobs/test.sh`: 116 passed, 0 failed. `infra/monitoring/test.sh`: 63 passed, 0 failed.
  `infra/jobs/systemd/test-systemd.sh`: 57 passed, 0 failed.
- discovery pytest, 8 files: 258 passed, 19 skipped (they need a Postgres database; no database code changed).
- New tests on the old code fail as they should: jobs 10, monitoring 3, discovery 2.
- Not run: real systemd units, real alert routes, real sources.
- Merge with `origin/main` (f4032ee60): clean, no conflict.

Tests: pass
Verdict: fix needed

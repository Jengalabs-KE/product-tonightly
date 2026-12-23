Round: 2
Findings: 8
Blockers: 0
Majors: 0

Reviewed: the fix `b1dd8ba39` and the whole change `git diff c50e0578c5...oracle/pf17c` (904b6162d). Each case ran on the
old code, the round 1 code and the fixed code, with made-up data, a local log and a fake `curl`. Both round 1 majors are
fixed. Findings 1 to 4 are new or left by the fix; 5 to 8 are round 1's findings 3 to 6, still open by choice.

1. [minor] infra/jobs/run-job.sh:140: a very old mark is brought back to life, so a new failure is told to nobody.
   Input: `trends.failing` 30 days old (schedule taken out while failing), trends fine since; schedule put back, trends
   stop, the first run fails. Sent: nothing; the renewed mark also silences the health check. Old code: sent. It needs a
   switch-off with an alert open and a failing first run, so minor. Smallest fix: trust the mark only if it is under 8
   days old: `if [ -n "$(find "$FAILING" -mmin -11520 2>/dev/null)" ]`. Tried on a copy: one FAIL is sent.
2. [minor] infra/jobs/systemd/job-alert.sh:51: the second writer of the mark does not renew it. Input: systemd units,
   `jobs.env` with mode 644, the events job exits 2 every 15 minutes. After 7 h the health check sends it as well, again
   every hour. Nothing is lost, but it is not "one alert", and the runbook says each failing run renews the mark.
   Smallest fix: `touch "$MARK"` inside that `if`. Tried on a copy: one message in all.
3. [minor] infra/monitoring/healthcheck.sh:411: a run longer than the mark's limit looks like a dead runner. Input:
   `igtrends` cut at 70 minutes three times (about 213 minutes, limit 180), alert already out. Sent: an extra FAIL, then
   "still failing". An events tick cut at 6 h three times does the same (limit 7 h). The fix's hand-over names this.
   Smallest fix: `run-job.sh` also renews the mark at the start of each try, if it is under 8 days old (see 1). Tried
   without that age test: the mark stays fresh through all three tries.
4. [low] infra/monitoring/healthcheck.sh:432: "other checks OK again, still failing: places_job" is sent under RECOVERED
   when places was the only problem. Input: the health check sends places first, then the runner alerts it too. True, but
   odd to read. Smallest fix: accept it, or say it in the runbook.
5. [minor] infra/jobs/run-job.sh:120: a paging route that is named but not filled in mutes the working webhook. Input:
   `ALERT_ROUTES=log,ntfy`, no `NTFY_TOPIC`, webhook set, a failed night. Smallest fix: set `PLANSY_JOB_PAGES=1` only if
   the named route has its settings.
6. [minor] services/discovery/deploy/tick.sh:23: a second, different critical failure of the events job is sent nowhere
   while the first is open. Input: `night_failed`, then `tick_step_failed`. Smallest fix: one line in the runbook.
7. [minor] infra/jobs/sources.conf:21-22: a source that fails every other hour sends a FAIL and a RECOVERED each time.
   Input: 6 runs, 6 messages. Smallest fix: alert at the second failed run in a row, or say it in the runbook.
8. [low] services/discovery/deploy/search-trends.sh:36: its own 10-minute limit (exit 124) is tried 3 times and reported as
   "timed out after 20m". Input: a command that exits 124. Smallest fix: `1,124` in the no-retry column.

## Round 1 majors: input and result

- **Major 1 (a second outage goes unsent): fixed.** Repeat, places red and alerted, API down, up, down inside 60 minutes:
  FAIL, RECOVERED, FAIL (round 1 code: one FAIL). Own inputs:
  - Two alerted jobs (places, tiktok), an overdue takedown comes, goes, comes: all three sent, both jobs named.
  - Only a warning (budget at 70%) comes, goes, comes: all three sent.
  - The recovery message fails to go out: it is kept and sent at the next check. The job recovers first and the API after:
    one RECOVERED that says all is OK.
- **Major 2 (an old mark silences the health check): fixed.** Repeat, trends mark 5 h old, trends 5000 minutes old, repeat 0,
  3 checks: 3 alerts (round 1 code: 0). Own inputs:
  - Cron dead, events mark 8 h old, repeat 60, 3 checks: one alert.
  - Places mark 200 h old, `places_job` and `places_osm` stale: one alert that names both.
  - `reddit` mark 4 h old: sent; a new failing run then renews the mark and the health check goes quiet again.

## Merge with `origin/main` (0730253ec): one conflict, in a document

`docs/runbooks/scheduled-jobs.md`: both sides added a section after "Alerts, not pauses". Keep both, in this order: main's
"Google Maps reader: not scheduled", a blank line, then this branch's "Break a job on purpose". Delete only the three marker
lines. No code file conflicts. Tested that way in a copy, see below.

## Tests run

- Branch: jobs 117 passed, monitoring 76 passed (with the database drill), systemd 57 passed; 0 failed.
- Merged copy: jobs 117 passed; monitoring 69 passed (database parts left out); discovery pytest, 8 files: 305 passed, 28
  skipped; 0 failed. (A first discovery run failed only because `instaloader` was missing from my test environment.)
- Not run: real systemd units, real alert routes, real sources. No secret, real data or AI credit found in the change.

Tests: pass
Verdict: minors only

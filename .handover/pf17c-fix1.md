Status: finished
Model and effort I ran as: sonnet, medium

What I did: fixed both majors of review round 1. The health check now says the other problems are over while a
runner-alerted job is still red, and it trusts `<job>.failing` only while the runner keeps renewing its time.

Files changed:
- infra/monitoring/healthcheck.sh
- infra/monitoring/test.sh
- infra/monitoring/README.md
- infra/jobs/run-job.sh
- infra/jobs/test.sh
- docs/runbooks/scheduled-jobs.md
- .handover/pf17c-fix1.md

Wiring files touched: none

Tests run and result (through the heavy gate):
- `bash infra/monitoring/test.sh`: pass, `Result: 76 passed, 0 failed`
- `bash infra/jobs/test.sh`: pass, `infra/jobs tests: 117 passed, 0 failed`
- `bash infra/jobs/alert-drill.sh`: pass, `Drill passed: one alert for the broken job, one RECOVERED after the repair.`
- `bash -n` on the four changed shell scripts: pass
- New tests on the old code, before the fix: monitoring `Result: 69 passed, 7 failed`; jobs `116 passed, 1 failed`

## Findings
- 1 (major): fixed. Test "with a runner-alerted job red, an outage, its end and a second outage are each sent once"
  and "that recovery does not claim all is OK and names the job still failing": both failed before, pass after.
- 2 (major): fixed. A stale and a fresh case for places_job, events_job, trends, src_tiktok and src_igtrends. The
  five stale cases failed before and pass after; the fresh ones pass before and after. "a run that still fails
  renews the mark's time" (infra/jobs/test.sh) failed before, passes after.
- 3, 4, 5 (minor) and 6 (low): open, not part of this round.

The age limit is 10 minutes either side in the tests: places 192 h, events 7 h (the two health check settings),
trends a fixed 3 h, a source its grace in `sources.conf`. For trends I did not use `TRENDS_MAX_MINUTES` (130): it is
the age of the data, and the brief gives 3 h for the mark.

## Mark age on each path in run-job.sh
- Failed after its tries, a deliberate stop code, or a container that will not stop: goes through `alert_fail`, which
  renews an existing mark. Right.
- Disk guard (disk full, or disk use unreadable): goes through `alert_fail`, renews. Right.
- Lock already held: exits without touching the mark. Right while the running job ends within the limit; see Known
  limits for the long ones.
- Failed send with no mark yet: no mark is written, so the health check sends. Right.
- Failed send of RECOVERED: the mark stays and is not renewed, so it ages out. Right. Until then a red line of that
  job is still held back.
- Source switched off, dry run, bad settings file: exit before any alert, mark not renewed, ages out.
- Run killed (time limit of a unit, kill, reboot): no `alert_fail`, mark not renewed, ages out and the health check sends.

## Self-check against the brief
- Outage, its end, second outage inside the repeat limit are sent: test in infra/monitoring/test.sh (limit 60). True.
- That recovery does not claim all is OK and names the job: same test group. True.
- All green: one RECOVERED says all is OK, nothing follows: test "with everything green". True.
- trends mark older than 3 h does not hold back, a fresh one does: the two trends cases. True.
- Same for places, events and a src- job: the stale and fresh cases (tiktok 50 h, igtrends 3 h). True.
- A still-failing run renews the time, sends nothing, keeps contents: test in infra/jobs/test.sh. True.
- Hand-over says finished and is committed (the kit pushes). True.

Known limits:
- A run longer than the limit leaves the mark unrenewed until it ends: an events tick that times out three times
  (up to 18 h against 7 h), or `igtrends` timing out three times (about 3 h 45 against 3 h). The health check may then
  send that job too. It errs towards one extra alert; when the mark is renewed, a "still failing" RECOVERED follows.
- After the schedule is removed, a left-behind mark still holds the alert back until the limit passes (places: 8 days).
- If the health check had itself sent a job before the runner alerted it, the next message says "other checks OK
  again, still failing: <job>", even if there were no other problems.

What is left or risky:
- `infra/jobs/systemd/job-alert.sh` (not in my file list) does not renew an existing mark. A job cut off by its unit
  time limit again and again is therefore also sent by the health check once the limit passes. If that is not wanted:
  add `touch "$MARK"` inside its `if [ -f "$MARK" ]` block (line 52).
- `infra/jobs/systemd/test-systemd.sh` was not run (not in the brief's test list).

## Founder said
nothing

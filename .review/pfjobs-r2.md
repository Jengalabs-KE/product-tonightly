Round: 2
Findings: 8
Blockers: 0
Majors: 1
1. [major] services/discovery/src/discovery/schedule.py:315 A failed night is never closed when nothing is due afterwards, so the events job fails for good. `night_failed` is cleared only by a successful run (line 522), and a run happens only when a source is due. Failing input: only `jsonld:seeds` is on (today's city file), its night fails, someone switches it off. Result: the tick exits 3 every time (simulated for 14 days), RECOVERED is never sent, and the `.failing` mark stays, so a later, different failure of the events job sends nothing (tried: settings file removed, no alert). While the source stays off and no other source comes due, only a database update clears it. Same after a killed tick and a switch-off. With a second weekly source that ran 2 days earlier, the job stays failed until that source is due again. Smallest fix, at the end of `_night`: `if not self.due_sources(night, now) and not self._gave_up(night, self.cfg.window_bounds(night, now)[0]): self.alerts.resolve(f"night_failed:{self.city.id}", set(), now)`, with a test on the real alert book. Tried by patching it in at run time only: one FAIL, one RECOVERED, and later failures alert again.
2. [minor] infra/jobs/install-cron.sh:77 The new guard works only when all three timer files are there. `ls` of a missing file exits 2, and `pipefail` turns that into "not installed". Failing input: `plansy-places.timer` deleted by hand, events and trends still installed; cron then adds its 3 lines, and events and trends run twice. Reproduced with a fake crontab. Smallest fix: `for t in places events trends; do [ ! -e "$UNIT_DIR/plansy-$t.timer" ] || found=1; done`.
3. [low] services/discovery/src/discovery/schedule.py:522 A run that starts no source (no time left) counts as a good run. Failing input: a try fails at 05:45 and a tick starts at 05:52: RECOVERED, then FAIL again at 06:00 (2 FAIL, 1 RECOVERED). The timer's ticks do not land there, so it takes a start by hand or a catch-up after a restart. Smallest fix: clear `night_failed` in that branch only `if run_ids:`.
4. [low] infra/jobs/test.sh:130 The container-name check fails when `INVOCATION_ID` is set, as it is under systemd: 102 passed, 1 failed. The fix run's hand-over says this check still matches. Smallest fix: `unset INVOCATION_ID` at the top of the test.
5. [low] infra/jobs/systemd/install-systemd.sh:113 "Somebody is told" is judged too kindly. (a) Routes named only in `jobs.env` are accepted, but `job-alert.sh` never reads that file, so a time-limit alert goes to the log only (read from the code). (b) `ALERT_ROUTES=ntfy` with an empty `NTFY_TOPIC` passes with no warning, and `alert.sh` then skips ntfy (reproduced). Smallest fix: take routes from `monitoring.env` only, and require `NTFY_TOPIC` for ntfy.
6. [low] services/discovery/deploy/model-server.sh:34 The new trial read runs in a fresh shell, so a settings line that uses the script's own `$HERE` or `$CITY` is now refused although it worked before. Failing input: `MODEL_FILE=$HERE/models/x.gguf` gives exit 2, "could not be read". No example file does this. The same applies to the other scripts with the trial read. Smallest fix: pass the names in, for example `HERE="$HERE" bash -eu -c ...`.
7. [minor] infra/monitoring/alert.sh:24 Open from round 1 (finding 8, the rest; also `infra/jobs/job-trends.sh:17`). Failing input: `NTFY_TOPIC=ab$s3cretpart` in `monitoring.env`: part of the value is printed to the journal, and `alert.sh` stops, so no alert is written at all, not even in the log (reproduced). The installer does not run the file, so it reports nothing wrong. Smallest fix: the same trial read; if it fails, say so in plain words and still write the log.
8. [minor] services/ingest/bin/run.sh:27 Open from round 1 (finding 11). Failing input: Docker does not answer when places starts: exit 1 (reproduced with a fake docker), read as a drift stop: one try, one alert, next run a week later. Smallest fix: `docker info >/dev/null 2>&1 || exit 3` before line 25.

## Step 1: a bad night, more ticks, then a good night

Run through the real runner, `job-events.sh`, `tick.sh`, scheduler and alert book, on a private database, with the fixture city, a made-up clock and made-up failures.

- **Bad night, a day of ticks, good night:** exactly one FAIL and one RECOVERED. RECOVERED comes at 06:00 after the good night, not at its first good tick.
- **Can an old failure keep the job failing for good?** Yes. See finding 1. This holds for a failed night (`night_failed`). An unfinished night (`night_unfinished`) does clear at the next full night.
- **Can one failing source among many trip it?** No. One adapter raising on two nights in a row gave no runner alert. Only a failure of the whole run does.

## Step 2: can the two meanings of exit 3 be mixed up?

No. The list of "do not retry" codes is set per job name. Tried: places exit 1 gives 1 try, places exit 3 gives 3 tries; events exit 3 gives 1 try, events exit 1 gives 3 tries.

One correction to the question: for places, the drift stop is exit **1**. Exit 3 there means a source failed (or no database address), and it is retried. The one real mix-up for places is finding 8: a Docker fault also exits 1.

`JOB_FINAL_CODES`, if someone sets it, replaces the list for both jobs at once. It is in no example file.

## Step 3: the findings marked fixed

| Round 1 | Holds? | Note |
| --- | --- | --- |
| 1 (major) | Partly | The exit code and the single alert work. The tests use a stand-in alert book and none follows an alert until it closes, which is how finding 1 above slipped through. |
| 2, 4, 9, 13 | Yes | The tests cover the input from round 1. |
| 3 | Yes | The test only records the filter. Checked here against real Docker: it matches the new name. |
| 5, 6, 14, 15 | Yes | The tests check the text of the files. Not tried under real systemd. |
| 7 | Yes, as far as tried | Fake `systemctl`; the real `clean` was not run. |
| 8 | Yes, for the runner and six discovery scripts | `tick.sh` and the runner are tested; the other five were tried here: refused, no part of the value shown. Side effect: finding 6. |
| 10 | Yes, for the input from round 1 | Gaps: finding 5. |
| 12 | Partly | Finding 2. |

**Do the open ones hold up landing?** No. Round 1's finding 11 loses a week of freshness but does alert. The rest of finding 8 needs a badly written settings file on the server, and `alert.sh` was not changed by this work. Fix both before installing.

## Step 4: did the fix break anything?

- Finding 1 above comes from the fix: the job's exit code now depends on an alert that could already stay open.
- The discovery deploy scripts: their tests pass. One side effect (finding 6).
- `discovery tick` has one scheduled caller, `tick.sh`. Under discovery's own cron, exit 3 sends no second webhook.

## Checks run here

All through the heavy gate unless noted.

- `infra/jobs/systemd/test-systemd.sh`: 57 passed, 0 failed.
- `infra/jobs/test.sh`: 103 passed, 0 failed (102 and 1 with `INVOCATION_ID` set, finding 4).
- Discovery tests, all of them, with Postgres: one skipped, one failed: `test_writer.py::test_pii_scan_is_clean_after_a_live_run_and_catches_a_leak`. The scan took an internal ID for a phone number. The writer, scan and test are unchanged by this fix. The writer, command and schedule tests then passed (rerun once).
- Night simulations and small probes on temporary copies, with a fake crontab and docker; two of them without the gate (a short probe script and a Docker name check). No unit installed, no real job, source or settings file touched. The private databases were dropped.

Tests: pass
Verdict: fix needed. The job units should not land yet: fix finding 1 (a few lines and a test). Findings 2 to 8 do not hold up landing.

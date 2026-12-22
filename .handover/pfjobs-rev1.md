# Hand-over: pfjobs-rev1

Status: finished
Model: Opus 5.6 (claude-opus-5-6), effort high
Run: pfjobs-rev1-a1, branch oracle/pfjobs-rev1-a1 (committed, not pushed)

First review of the scheduled data job units in `infra/jobs/systemd/`. Report only: no code was changed.

## Founder said

Nothing typed in this session.

## Result

**Fix needed: 0 blockers, 1 major, 9 minor, 5 low.** The full report is `.review/pfjobs-r1.md`.

- **The major:** when a night of event reading fails inside the tick, the tick still exits 0. The job counts as good and
  no job alert goes out. The fix is in `services/discovery/src/discovery/cli.py` (`cmd_tick`), outside the units' folder,
  so the fixing part needs that file in its list.
- **Runs twice:** no, within one state folder. The lock holds.
- **Clean-up script:** it can stop another places import, but no other kind of container.
- **Alerts:** one alert each for a job that exits badly, a time limit, and a missing settings file for places or events.
  Trends without its settings file runs read-only on its default database and says nothing.
- **Secrets:** none in alerts. A badly quoted password in a settings file can reach the server journal.
- **Installer:** changes nothing without `--apply`. `--remove` misses units when the places timer file is already gone,
  and leaves the timers' last-run records.
- **Databases:** no unit writes to a database other than the one in its settings, for Nairobi.
- **Events every 15 minutes:** right for "events daily". Keep it, and add `AccuracySec=1s`.

## Tests

`heavy -- bash infra/jobs/systemd/test-systemd.sh`: 36 passed, 0 failed. Also 14 made-up failures, run directly on
temporary copies with fake tools. Nothing was installed or started, no real job ran, and no settings value was read.
How the units behave under systemd itself (`OnFailure=`, time limits, `ExecStopPost=`) is still untried.

## Next

1. Fix finding 1 and, in the same pass, 2 to 10. Files outside `infra/jobs/systemd/`: `cli.py` and `schedule.py`
   (1), `infra/jobs/run-job.sh` (3, 8), `tick.sh`, `alert.sh` and `jobs.env.example` (8).
2. Review round 2.
3. Still open for Nilay, from the builder's hand-over: which alert route to use, and which event sources to switch on.
